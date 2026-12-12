package rpc

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/senseikatana/eightbull/internal/ethaddr"
)

var (
	ErrMethodNotAllowed = errors.New("rpc: method not allowed")
	ErrNoEndpoints      = errors.New("rpc: no endpoints configured")
	ErrNoHealthy        = errors.New("rpc: no healthy endpoints")
	ErrChainMismatch    = errors.New("rpc: endpoint chain mismatch")
	// ErrRejected marca una transferencia que la cadena no acepta como pago. Es definitivo: el
	// indexer la descarta. Los errores de red o de disponibilidad no lo usan y se reintentan.
	ErrRejected = errors.New("rpc: transfer rejected")
)

// allowedMethods es la única superficie de lectura permitida hacia la cadena. Cualquier método
// de escritura o de firma queda fuera por construcción (invariante 16).
var allowedMethods = map[string]struct{}{
	"eth_chainId":               {},
	"eth_blockNumber":           {},
	"eth_getLogs":               {},
	"eth_getTransactionReceipt": {},
	"eth_getBlockByNumber":      {},
}

func allowedMethod(method string) bool {
	_, ok := allowedMethods[method]
	return ok
}

const (
	defaultEngineTimeout  = 15 * time.Second
	defaultEngineAttempts = 3
	defaultEngineBackoff  = 500 * time.Millisecond
	defaultEngineCooldown = 30 * time.Second
	receiptStatusSuccess  = 1
)

type EngineConfig struct {
	ChainID     int64
	HTTPURLs    []string
	WSURL       string
	Timeout     time.Duration
	MaxAttempts int
	Backoff     time.Duration
	Cooldown    time.Duration
}

// Engine reparte las lecturas entre endpoints HTTP. Antes de usar un endpoint confirma que
// responde con el CHAIN_ID configurado; un endpoint de otra cadena queda deshabilitado.
type Engine struct {
	chainID     int64
	timeout     time.Duration
	maxAttempts int
	backoff     time.Duration
	cooldown    time.Duration
	now         func() time.Time
	ws          *Client

	mu        sync.Mutex
	endpoints []*endpoint
}

type endpoint struct {
	client        *Client
	url           string
	chainOK       bool
	disabled      bool
	failures      int
	cooldownUntil time.Time
}

func NewEngine(cfg EngineConfig) (*Engine, error) {
	if cfg.ChainID <= 0 {
		return nil, errors.New("rpc: chain id is required")
	}
	seen := make(map[string]struct{}, len(cfg.HTTPURLs))
	e := &Engine{
		chainID:     cfg.ChainID,
		timeout:     orDefault(cfg.Timeout, defaultEngineTimeout),
		maxAttempts: orDefaultInt(cfg.MaxAttempts, defaultEngineAttempts),
		backoff:     orDefault(cfg.Backoff, defaultEngineBackoff),
		cooldown:    orDefault(cfg.Cooldown, defaultEngineCooldown),
		now:         time.Now,
	}
	for _, raw := range cfg.HTTPURLs {
		url := strings.TrimSpace(raw)
		if url == "" {
			continue
		}
		if _, dup := seen[url]; dup {
			continue
		}
		seen[url] = struct{}{}
		e.endpoints = append(e.endpoints, &endpoint{client: New(url, ""), url: url})
	}
	if len(e.endpoints) == 0 {
		return nil, ErrNoEndpoints
	}
	if strings.TrimSpace(cfg.WSURL) != "" {
		e.ws = New("", cfg.WSURL)
	}
	return e, nil
}

func (e *Engine) Head(ctx context.Context) (uint64, error) {
	return head(ctx, e.call)
}

func (e *Engine) GetLogs(ctx context.Context, fromBlock, toBlock uint64, token, treasury string) ([]Transfer, error) {
	return getLogs(ctx, e.call, fromBlock, toBlock, token, treasury)
}

// SubscribeHints usa el WebSocket solo como señal de despertar. Sus mensajes no se confían: cualquier
// dato real se vuelve a leer por HTTP a través del engine, que sí valida la cadena.
func (e *Engine) SubscribeHints(ctx context.Context, token, treasury string) (<-chan struct{}, <-chan error, error) {
	if e.ws == nil {
		return nil, nil, errors.New("rpc: websocket url is empty")
	}
	return e.ws.SubscribeHints(ctx, token, treasury)
}

type receipt struct {
	Status      string     `json:"status"`
	BlockHash   string     `json:"blockHash"`
	BlockNumber string     `json:"blockNumber"`
	Logs        []logEntry `json:"logs"`
}

type block struct {
	Hash string `json:"hash"`
}

// VerifyTransfer confirma en la cadena que la transacción es un pago válido de USDC hacia la
// tesorería: receipt exitoso, una única transferencia de token en la transacción, destino igual a la
// tesorería, bloque del receipt igual al canónico. Devuelve ErrRejected (definitivo) o un error
// transitorio que el indexer reintenta.
func (e *Engine) VerifyTransfer(ctx context.Context, txHash, token, treasury string) (Transfer, error) {
	hash := strings.ToLower(strings.TrimSpace(txHash))
	if len(hash) != 66 || !strings.HasPrefix(hash, "0x") {
		return Transfer{}, fmt.Errorf("%w: tx hash inválido", ErrRejected)
	}
	normToken, err := ethaddr.Normalize(token)
	if err != nil {
		return Transfer{}, fmt.Errorf("rpc: token: %w", err)
	}
	normTreasury, err := ethaddr.Normalize(treasury)
	if err != nil {
		return Transfer{}, fmt.Errorf("rpc: treasury: %w", err)
	}

	var rc receipt
	if err := e.call(ctx, "eth_getTransactionReceipt", []any{hash}, &rc); err != nil {
		return Transfer{}, fmt.Errorf("verify %s: receipt: %w", hash, err)
	}
	status, err := parseHexUint64(rc.Status)
	if err != nil {
		return Transfer{}, fmt.Errorf("%w: estado del receipt ilegible", ErrRejected)
	}
	if status != receiptStatusSuccess {
		return Transfer{}, fmt.Errorf("%w: transacción revertida", ErrRejected)
	}
	receiptBlock, err := parseHexUint64(rc.BlockNumber)
	if err != nil {
		return Transfer{}, fmt.Errorf("verify %s: block number: %w", hash, err)
	}
	receiptBlockHash := strings.ToLower(strings.TrimSpace(rc.BlockHash))

	var transfers []Transfer
	for _, entry := range rc.Logs {
		if !strings.EqualFold(entry.Address, normToken) {
			continue
		}
		transfer, ok, err := decodeTransferLog(entry)
		if err != nil {
			return Transfer{}, fmt.Errorf("%w: log de transferencia inválido", ErrRejected)
		}
		if ok {
			transfers = append(transfers, transfer)
		}
	}
	if len(transfers) != 1 {
		return Transfer{}, fmt.Errorf("%w: %d transferencias de token en la transacción", ErrRejected, len(transfers))
	}
	transfer := transfers[0]
	if !strings.EqualFold(transfer.TxHash, hash) {
		return Transfer{}, fmt.Errorf("%w: hash del log distinto", ErrRejected)
	}
	if !strings.EqualFold(transfer.To, normTreasury) {
		return Transfer{}, fmt.Errorf("%w: destino distinto de la tesorería", ErrRejected)
	}
	if transfer.BlockNumber != receiptBlock || !strings.EqualFold(transfer.BlockHash, receiptBlockHash) {
		return Transfer{}, fmt.Errorf("%w: receipt y log no coinciden", ErrRejected)
	}

	var canonical block
	lookup := fmt.Sprintf("0x%x", receiptBlock)
	if err := e.call(ctx, "eth_getBlockByNumber", []any{lookup, false}, &canonical); err != nil {
		return Transfer{}, fmt.Errorf("verify %s: canonical block: %w", hash, err)
	}
	if !strings.EqualFold(canonical.Hash, receiptBlockHash) {
		return Transfer{}, fmt.Errorf("%w: bloque no canónico (reorg)", ErrRejected)
	}
	return transfer, nil
}

// call es el único camino hacia la red para el engine: aplica la allowlist, reparte entre endpoints
// saludables y reintenta con backoff. Un fallo deja el endpoint en cooldown.
func (e *Engine) call(ctx context.Context, method string, params any, result any) error {
	if !allowedMethod(method) {
		return fmt.Errorf("%w: %s", ErrMethodNotAllowed, method)
	}
	ctx, cancel := context.WithTimeout(ctx, e.timeout)
	defer cancel()

	var lastErr error
	for attempt := 0; attempt < e.maxAttempts; attempt++ {
		candidates := e.order()
		if len(candidates) == 0 {
			return fmt.Errorf("rpc %s: %w", method, ErrNoHealthy)
		}
		ep := candidates[0]

		err := e.attempt(ctx, ep, method, params, result)
		if err == nil {
			e.markSuccess(ep)
			return nil
		}
		if ctx.Err() != nil {
			return fmt.Errorf("rpc %s: %w", method, ctx.Err())
		}
		e.markFailure(ep, err)
		lastErr = err
		if attempt+1 < e.maxAttempts && !sleep(ctx, e.backoff) {
			return fmt.Errorf("rpc %s: %w", method, ctx.Err())
		}
	}
	return fmt.Errorf("rpc %s: all attempts failed: %w", method, lastErr)
}

func (e *Engine) attempt(ctx context.Context, ep *endpoint, method string, params any, result any) error {
	if err := e.ensureChain(ctx, ep); err != nil {
		return err
	}
	return ep.client.call(ctx, method, params, result)
}

func (e *Engine) ensureChain(ctx context.Context, ep *endpoint) error {
	e.mu.Lock()
	ok := ep.chainOK
	e.mu.Unlock()
	if ok {
		return nil
	}

	var raw string
	if err := ep.client.call(ctx, "eth_chainId", []any{}, &raw); err != nil {
		return fmt.Errorf("chain check %s: %w", ep.url, err)
	}
	chainID, err := parseHexUint64(raw)
	if err != nil {
		return fmt.Errorf("chain check %s: %w", ep.url, err)
	}
	if int64(chainID) != e.chainID {
		return fmt.Errorf("%w: %s responde chain %d, esperado %d", ErrChainMismatch, ep.url, chainID, e.chainID)
	}

	e.mu.Lock()
	ep.chainOK = true
	e.mu.Unlock()
	return nil
}

// order devuelve los endpoints listos en orden de configuración y, detrás, los que están en
// cooldown ordenados por cuándo vuelven a estar disponibles. Los deshabilitados no aparecen.
func (e *Engine) order() []*endpoint {
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	ready := make([]*endpoint, 0, len(e.endpoints))
	cooling := make([]*endpoint, 0)
	for _, ep := range e.endpoints {
		if ep.disabled {
			continue
		}
		if now.Before(ep.cooldownUntil) {
			cooling = append(cooling, ep)
			continue
		}
		ready = append(ready, ep)
	}
	sort.SliceStable(cooling, func(i, j int) bool {
		return cooling[i].cooldownUntil.Before(cooling[j].cooldownUntil)
	})
	return append(ready, cooling...)
}

func (e *Engine) markSuccess(ep *endpoint) {
	e.mu.Lock()
	defer e.mu.Unlock()
	ep.failures = 0
	ep.cooldownUntil = time.Time{}
}

func (e *Engine) markFailure(ep *endpoint, err error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if errors.Is(err, ErrChainMismatch) {
		ep.disabled = true
		return
	}
	ep.failures++
	ep.cooldownUntil = e.now().Add(e.cooldown)
}

func orDefault(value, fallback time.Duration) time.Duration {
	if value <= 0 {
		return fallback
	}
	return value
}

func orDefaultInt(value, fallback int) int {
	if value <= 0 {
		return fallback
	}
	return value
}
