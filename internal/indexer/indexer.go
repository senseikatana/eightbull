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
	VerifyTransfer(ctx context.Context, txHash, token, treasury string) (rpc.Transfer, error)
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

// Sync procesa bloques seguros: head - confirmations + 1. Antes de tocar el RPC persiste la
// intención del rango (WAL); el cursor avanza y la intención se completa solo después de aplicar
// los eventos. Si el proceso cae en medio, la intención pending se reejecuta al arrancar.
func (r *Runner) Sync(ctx context.Context) error {
	head, err := r.Source.Head(ctx)
	if err != nil {
		return fmt.Errorf("head: %w", err)
	}
	if head < r.RequiredConfirmations {
		return nil
	}
	safeBlock := head - r.RequiredConfirmations + 1

	waiting, err := r.recoverPending(ctx, head, safeBlock)
	if err != nil {
		return err
	}
	if waiting {
		return nil
	}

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
	maxRange := r.maxRange()

	for fromBlock <= safeBlock {
		toBlock := fromBlock + maxRange - 1
		if toBlock > safeBlock {
			toBlock = safeBlock
		}

		id, err := r.Store.BeginScan(ctx, fromBlock, toBlock)
		if err != nil {
			return fmt.Errorf("wal begin %d-%d: %w", fromBlock, toBlock, err)
		}
		if err := r.scanRange(ctx, head, fromBlock, toBlock); err != nil {
			return err
		}
		if err := r.finishScan(ctx, id, toBlock); err != nil {
			return err
		}
		fromBlock = toBlock + 1
	}
	return nil
}

// recoverPending reejecuta los rangos que quedaron en el WAL sin completar. Un rango todavía no
// seguro se deja para más tarde y frena el avance del indexer; el orden por id mantiene el cursor
// contiguo.
func (r *Runner) recoverPending(ctx context.Context, head, safeBlock uint64) (bool, error) {
	pending, err := r.Store.PendingScans(ctx)
	if err != nil {
		return false, fmt.Errorf("wal pending: %w", err)
	}
	for _, scan := range pending {
		if scan.ToBlock > safeBlock {
			r.logger().Info("wal scan waiting for confirmations",
				"wal_id", scan.ID, "to_block", scan.ToBlock, "safe_block", safeBlock)
			return true, nil
		}
		r.logger().Info("wal recovering scan", "wal_id", scan.ID,
			"from_block", scan.FromBlock, "to_block", scan.ToBlock)
		if err := r.scanRange(ctx, head, scan.FromBlock, scan.ToBlock); err != nil {
			return false, err
		}
		if err := r.finishScan(ctx, scan.ID, scan.ToBlock); err != nil {
			return false, err
		}
	}
	return false, nil
}

// scanRange aplica los pagos del rango. Cada transferencia se verifica contra el receipt y el bloque
// canónico antes de confirmarse. Un rechazo definitivo descarta el evento; un error transitorio
// aborta el rango, que queda pending en el WAL y se reintenta.
func (r *Runner) scanRange(ctx context.Context, head, fromBlock, toBlock uint64) error {
	step := r.maxRange()
	for start := fromBlock; start <= toBlock; {
		end := start + step - 1
		if end < start || end > toBlock {
			end = toBlock
		}
		if err := r.scanChunk(ctx, head, start, end); err != nil {
			return err
		}
		start = end + 1
	}
	return nil
}

func (r *Runner) scanChunk(ctx context.Context, head, fromBlock, toBlock uint64) error {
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

		verified, err := r.Source.VerifyTransfer(ctx, transfer.TxHash, r.Token, r.Treasury)
		if errors.Is(err, rpc.ErrRejected) {
			r.logger().Warn("transfer rejected by chain verification",
				"tx_hash", transfer.TxHash, "error", err)
			continue
		}
		if err != nil {
			return fmt.Errorf("verify %s: %w", transfer.TxHash, err)
		}
		if !sameTransfer(transfer, verified) {
			r.logger().Warn("log and receipt disagree; transfer skipped", "tx_hash", transfer.TxHash)
			continue
		}

		confirmations := head - verified.BlockNumber + 1
		if confirmations < r.RequiredConfirmations {
			r.logger().Warn("transfer below required confirmations; skipped",
				"tx_hash", transfer.TxHash, "confirmations", confirmations)
			continue
		}

		event := domain.ChainEvent{
			TxHash:          verified.TxHash,
			LogIndex:        verified.LogIndex,
			From:            verified.From,
			To:              verified.To,
			Token:           verified.Token,
			AmountMicroUSDC: verified.AmountMicroUSDC,
			BlockNumber:     verified.BlockNumber,
			BlockHash:       verified.BlockHash,
			Confirmations:   confirmations,
			Status:          domain.EventConfirmed,
		}
		confirmation, err := r.Store.ConfirmEvent(ctx, event)
		if err != nil {
			return fmt.Errorf("confirm event %s: %w", verified.TxHash, err)
		}
		r.logger().Info("chain event processed",
			"tx_hash", verified.TxHash,
			"block", verified.BlockNumber,
			"amount_micro_usdc", verified.AmountMicroUSDC,
			"inserted", confirmation.Inserted,
			"match_status", confirmation.Event.MatchStatus,
		)
	}
	return nil
}

func (r *Runner) finishScan(ctx context.Context, id uint64, toBlock uint64) error {
	if err := r.Store.SetCursor(ctx, toBlock); err != nil {
		return fmt.Errorf("set cursor %d: %w", toBlock, err)
	}
	if err := r.Store.CompleteScan(ctx, id); err != nil {
		return fmt.Errorf("wal complete %d: %w", id, err)
	}
	r.logger().Debug("indexer cursor advanced", "block", toBlock, "wal_id", id)
	return nil
}

func sameTransfer(logged, verified rpc.Transfer) bool {
	return strings.EqualFold(logged.TxHash, verified.TxHash) &&
		logged.LogIndex == verified.LogIndex &&
		strings.EqualFold(logged.From, verified.From) &&
		strings.EqualFold(logged.To, verified.To) &&
		strings.EqualFold(logged.Token, verified.Token) &&
		logged.AmountMicroUSDC == verified.AmountMicroUSDC &&
		logged.BlockNumber == verified.BlockNumber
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

func (r *Runner) maxRange() uint64 {
	if r.MaxBlockRange == 0 {
		return defaultMaxBlockRange
	}
	return r.MaxBlockRange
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
