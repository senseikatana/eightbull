package indexer

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/rpc"
	"github.com/senseikatana/eightbull/internal/store"
)

const (
	defaultMaxBlockRange  uint64 = 2_000
	initialLookbackBlocks uint64 = 900 // ~30 min en Base (2 s/bloque)
)

type Source interface {
	Head(ctx context.Context) (uint64, error)
	GetLogs(ctx context.Context, fromBlock, toBlock uint64, token, treasury string) ([]rpc.Transfer, error)
}

type HintSource interface {
	SubscribeHints(ctx context.Context, token, treasury string) (<-chan struct{}, <-chan error, error)
}

type Runner struct {
	Store                 store.Store
	Source                Source
	Hints                 HintSource
	Token                 string
	Treasury              string
	RequiredConfirmations uint64
	PollInterval          time.Duration
	StartBlock            uint64
	MaxBlockRange         uint64
	Logger                *slog.Logger
}

func (r *Runner) Run(ctx context.Context) error {
	if err := r.validate(); err != nil {
		return err
	}
	logger := r.logger()
	logger.Info("indexer started",
		"required_confirmations", r.RequiredConfirmations,
		"poll_interval", r.PollInterval,
		"start_block", r.StartBlock,
		"transport_hints", r.Hints != nil,
	)

	wake := make(chan struct{}, 1)
	var hintErrs <-chan error
	if r.Hints != nil {
		hints, errs, err := r.Hints.SubscribeHints(ctx, r.Token, r.Treasury)
		if err != nil {
			logger.Warn("websocket hints disabled", "error", err)
		} else {
			hintErrs = errs
			go func() {
				for range hints {
					signal(wake)
				}
			}()
		}
	}

	ticker := time.NewTicker(r.PollInterval)
	defer ticker.Stop()

	for {
		if err := r.Sync(ctx); err != nil && ctx.Err() == nil {
			logger.Error("indexer sync failed", "error", err)
		}

		select {
		case <-ctx.Done():
			logger.Info("indexer stopped")
			return nil
		case <-ticker.C:
		case <-wake:
		case err, ok := <-hintErrs:
			if !ok {
				hintErrs = nil
				continue
			}
			if err != nil && ctx.Err() == nil {
				logger.Warn("websocket hint error", "error", err)
			}
		}
	}
}

// Sync procesa un bloque seguro: head - confirmations + 1. Es seguro llamarlo en bucle:
// el cursor persistido y tx_hash UNIQUE evitan duplicados.
func (r *Runner) Sync(ctx context.Context) error {
	head, err := r.Source.Head(ctx)
	if err != nil {
		return fmt.Errorf("head: %w", err)
	}
	if head < r.RequiredConfirmations {
		return nil
	}
	safeBlock := head - r.RequiredConfirmations + 1

	cursor, err := r.Store.GetCursor(ctx)
	if err != nil {
		return fmt.Errorf("cursor: %w", err)
	}
	if safeBlock <= cursor {
		return nil
	}

	fromBlock := cursor + 1
	if cursor == 0 {
		if r.StartBlock > 0 {
			fromBlock = r.StartBlock
		} else {
			// Sin bloque inicial configurado no se escanea desde génesis: se cubren los
			// últimos ~30 minutos para no perder intents creados antes de arrancar.
			if safeBlock > initialLookbackBlocks {
				fromBlock = safeBlock - initialLookbackBlocks
			} else {
				fromBlock = 1
			}
			r.logger().Warn("INDEXER_START_BLOCK no configurado; empezando en bloques recientes",
				"from_block", fromBlock, "safe_block", safeBlock)
		}
	}
	if fromBlock < r.StartBlock {
		fromBlock = r.StartBlock
	}
	maxRange := r.MaxBlockRange
	if maxRange == 0 {
		maxRange = defaultMaxBlockRange
	}

	for fromBlock <= safeBlock {
		toBlock := fromBlock + maxRange - 1
		if toBlock > safeBlock {
			toBlock = safeBlock
		}

		transfers, err := r.Source.GetLogs(ctx, fromBlock, toBlock, r.Token, r.Treasury)
		if err != nil {
			return fmt.Errorf("get logs %d-%d: %w", fromBlock, toBlock, err)
		}
		for _, transfer := range transfers {
			if transfer.BlockNumber > head {
				r.logger().Warn("log block above head",
					"tx_hash", transfer.TxHash,
					"block", transfer.BlockNumber,
					"head", head,
				)
				continue
			}
			if !strings.EqualFold(transfer.Token, r.Token) ||
				!strings.EqualFold(transfer.To, r.Treasury) {
				r.logger().Warn("transfer outside payment policy",
					"tx_hash", transfer.TxHash,
					"token", transfer.Token,
					"to", transfer.To,
				)
				continue
			}
			event := domain.ChainEvent{
				TxHash:          transfer.TxHash,
				LogIndex:        transfer.LogIndex,
				From:            transfer.From,
				To:              transfer.To,
				Token:           transfer.Token,
				AmountMicroUSDC: transfer.AmountMicroUSDC,
				BlockNumber:     transfer.BlockNumber,
				BlockHash:       transfer.BlockHash,
				Confirmations:   head - transfer.BlockNumber + 1,
				Status:          domain.EventConfirmed,
			}
			confirmation, err := r.Store.ConfirmEvent(ctx, event)
			if err != nil {
				return fmt.Errorf("confirm event %s: %w", transfer.TxHash, err)
			}
			r.logger().Info("chain event processed",
				"tx_hash", transfer.TxHash,
				"block", transfer.BlockNumber,
				"amount_micro_usdc", transfer.AmountMicroUSDC,
				"inserted", confirmation.Inserted,
				"match_status", confirmation.Event.MatchStatus,
			)
		}

		if err := r.Store.SetCursor(ctx, toBlock); err != nil {
			return fmt.Errorf("set cursor %d: %w", toBlock, err)
		}
		r.logger().Debug("indexer cursor advanced", "block", toBlock)
		fromBlock = toBlock + 1
	}
	return nil
}

func (r *Runner) validate() error {
	if r.Store == nil {
		return errors.New("indexer: store is required")
	}
	if r.Source == nil {
		return errors.New("indexer: source is required")
	}
	if r.Token == "" || r.Treasury == "" {
		return errors.New("indexer: token and treasury are required")
	}
	if r.RequiredConfirmations == 0 {
		return errors.New("indexer: required confirmations must be greater than zero")
	}
	if r.PollInterval <= 0 {
		r.PollInterval = 12 * time.Second
	}
	return nil
}

func (r *Runner) logger() *slog.Logger {
	if r.Logger == nil {
		return slog.Default()
	}
	return r.Logger
}

func signal(ch chan<- struct{}) {
	select {
	case ch <- struct{}{}:
	default:
	}
}
