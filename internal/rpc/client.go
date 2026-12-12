package rpc

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"github.com/senseikatana/eightbull/internal/ethaddr"
)

const (
	transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
	maxResponse   = 8 << 20
)

type Transfer struct {
	TxHash          string
	LogIndex        int
	From            string
	To              string
	Token           string
	AmountMicroUSDC int64
	BlockNumber     uint64
	BlockHash       string
}

type Client struct {
	httpURL string
	wsURL   string
	http    *http.Client
	nextID  atomic.Uint64
}

func New(httpURL, wsURL string) *Client {
	return &Client{
		httpURL: strings.TrimSpace(httpURL),
		wsURL:   strings.TrimSpace(wsURL),
		http:    &http.Client{Timeout: 20 * time.Second},
	}
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *rpcError) Error() string {
	return fmt.Sprintf("rpc error %d: %s", e.Code, e.Message)
}

type rpcRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      uint64 `json:"id"`
	Method  string `json:"method"`
	Params  any    `json:"params"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  json.RawMessage `json:"result"`
	Error   *rpcError       `json:"error"`
}

func (c *Client) call(ctx context.Context, method string, params any, result any) error {
	if c.httpURL == "" {
		return errors.New("rpc: http url is empty")
	}
	if !allowedMethod(method) {
		return fmt.Errorf("%w: %s", ErrMethodNotAllowed, method)
	}
	payload, err := json.Marshal(rpcRequest{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  method,
		Params:  params,
	})
	if err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.httpURL, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("rpc %s: %w", method, err)
	}
	defer func() { _ = resp.Body.Close() }()

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxResponse))
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("rpc %s: http %d: %s", method, resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var envelope rpcResponse
	if err := json.Unmarshal(body, &envelope); err != nil {
		return fmt.Errorf("rpc %s: decode: %w", method, err)
	}
	if envelope.Error != nil {
		return envelope.Error
	}
	if len(envelope.Result) == 0 || string(envelope.Result) == "null" {
		return fmt.Errorf("rpc %s: empty result", method)
	}
	if err := json.Unmarshal(envelope.Result, result); err != nil {
		return fmt.Errorf("rpc %s: result: %w", method, err)
	}
	return nil
}

type callFunc func(ctx context.Context, method string, params any, result any) error

func (c *Client) Head(ctx context.Context) (uint64, error) {
	return head(ctx, c.call)
}

func head(ctx context.Context, call callFunc) (uint64, error) {
	var raw string
	if err := call(ctx, "eth_blockNumber", []any{}, &raw); err != nil {
		return 0, err
	}
	return parseHexUint64(raw)
}

func (c *Client) GetLogs(ctx context.Context, fromBlock, toBlock uint64, token, treasury string) ([]Transfer, error) {
	return getLogs(ctx, c.call, fromBlock, toBlock, token, treasury)
}

func getLogs(ctx context.Context, call callFunc, fromBlock, toBlock uint64, token, treasury string) ([]Transfer, error) {
	normalizedToken, err := ethaddr.Normalize(token)
	if err != nil {
		return nil, fmt.Errorf("rpc: token: %w", err)
	}
	normalizedTreasury, err := ethaddr.Normalize(treasury)
	if err != nil {
		return nil, fmt.Errorf("rpc: treasury: %w", err)
	}
	if toBlock < fromBlock {
		return nil, errors.New("rpc: invalid block range")
	}

	filter := map[string]any{
		"address":   normalizedToken,
		"fromBlock": fmt.Sprintf("0x%x", fromBlock),
		"toBlock":   fmt.Sprintf("0x%x", toBlock),
		"topics":    []any{transferTopic, nil, addressTopic(normalizedTreasury)},
	}

	var logs []logEntry
	if err := call(ctx, "eth_getLogs", []any{filter}, &logs); err != nil {
		return nil, err
	}

	transfers := make([]Transfer, 0, len(logs))
	for _, log := range logs {
		transfer, ok, err := decodeTransferLog(log)
		if err != nil {
			return nil, err
		}
		if ok {
			transfers = append(transfers, transfer)
		}
	}
	sort.Slice(transfers, func(i, j int) bool {
		if transfers[i].BlockNumber == transfers[j].BlockNumber {
			return transfers[i].LogIndex < transfers[j].LogIndex
		}
		return transfers[i].BlockNumber < transfers[j].BlockNumber
	})
	return transfers, nil
}

type logEntry struct {
	Address         string   `json:"address"`
	Topics          []string `json:"topics"`
	Data            string   `json:"data"`
	BlockNumber     string   `json:"blockNumber"`
	BlockHash       string   `json:"blockHash"`
	TransactionHash string   `json:"transactionHash"`
	LogIndex        string   `json:"logIndex"`
	Removed         bool     `json:"removed"`
}

func decodeTransferLog(log logEntry) (Transfer, bool, error) {
	if log.Removed {
		return Transfer{}, false, nil
	}
	if len(log.Topics) < 3 || !strings.EqualFold(log.Topics[0], transferTopic) {
		return Transfer{}, false, nil
	}
	from, ok := addressFromTopic(log.Topics[1])
	if !ok {
		return Transfer{}, false, nil
	}
	to, ok := addressFromTopic(log.Topics[2])
	if !ok {
		return Transfer{}, false, nil
	}
	token, err := ethaddr.Normalize(log.Address)
	if err != nil {
		return Transfer{}, false, fmt.Errorf("log token: %w", err)
	}
	amount, err := parseHexAmount(log.Data)
	if err != nil {
		return Transfer{}, false, err
	}
	blockNumber, err := parseHexUint64(log.BlockNumber)
	if err != nil {
		return Transfer{}, false, err
	}
	logIndex, err := parseHexUint64(log.LogIndex)
	if err != nil {
		return Transfer{}, false, err
	}
	txHash := strings.ToLower(strings.TrimSpace(log.TransactionHash))
	if len(txHash) != 66 || !strings.HasPrefix(txHash, "0x") {
		return Transfer{}, false, errors.New("invalid transaction hash")
	}

	return Transfer{
		TxHash:          txHash,
		LogIndex:        int(logIndex),
		From:            from,
		To:              to,
		Token:           token,
		AmountMicroUSDC: amount,
		BlockNumber:     blockNumber,
		BlockHash:       strings.ToLower(strings.TrimSpace(log.BlockHash)),
	}, true, nil
}

func addressFromTopic(topic string) (string, bool) {
	raw := strings.TrimPrefix(strings.TrimSpace(topic), "0x")
	if len(raw) != 64 {
		return "", false
	}
	address := "0x" + strings.ToLower(raw[24:])
	if !ethaddr.Valid(address) {
		return "", false
	}
	return address, true
}

func addressTopic(address string) string {
	return "0x000000000000000000000000" + strings.TrimPrefix(address, "0x")
}

func parseHexAmount(data string) (int64, error) {
	raw := strings.TrimPrefix(strings.TrimSpace(data), "0x")
	if raw == "" || len(raw) > 64 {
		return 0, errors.New("invalid transfer data")
	}
	amount := new(big.Int)
	if _, ok := amount.SetString(raw, 16); !ok {
		return 0, errors.New("invalid transfer amount")
	}
	if !amount.IsInt64() || amount.Sign() <= 0 {
		return 0, errors.New("transfer amount out of range")
	}
	return amount.Int64(), nil
}

func parseHexUint64(value string) (uint64, error) {
	raw := strings.TrimPrefix(strings.TrimSpace(value), "0x")
	if raw == "" {
		return 0, errors.New("empty hex value")
	}
	parsed, err := strconv.ParseUint(raw, 16, 64)
	if err != nil {
		return 0, fmt.Errorf("invalid hex value %q: %w", value, err)
	}
	return parsed, nil
}

// SubscribeHints mantiene una suscripción WebSocket a logs Transfer y emite una señal por log.
// El indexer usa la señal para despertar el polling HTTP; la fuente de verdad sigue siendo
// eth_getLogs, lo que evita perder eventos si el socket se corta.
func (c *Client) SubscribeHints(ctx context.Context, token, treasury string) (<-chan struct{}, <-chan error, error) {
	if c.wsURL == "" {
		return nil, nil, errors.New("rpc: websocket url is empty")
	}
	normalizedToken, err := ethaddr.Normalize(token)
	if err != nil {
		return nil, nil, err
	}
	normalizedTreasury, err := ethaddr.Normalize(treasury)
	if err != nil {
		return nil, nil, err
	}

	hints := make(chan struct{}, 1)
	errs := make(chan error, 1)
	go func() {
		defer close(hints)
		defer close(errs)
		c.subscribeLoop(ctx, normalizedToken, normalizedTreasury, hints, errs)
	}()
	return hints, errs, nil
}

func (c *Client) subscribeLoop(
	ctx context.Context,
	token string,
	treasury string,
	hints chan<- struct{},
	errs chan<- error,
) {
	backoff := time.Second
	for {
		if ctx.Err() != nil {
			return
		}
		conn, _, err := websocket.Dial(ctx, c.wsURL, &websocket.DialOptions{
			HTTPClient: c.http,
		})
		if err != nil {
			reportError(errs, err)
			if !sleep(ctx, backoff) {
				return
			}
			backoff = nextBackoff(backoff)
			continue
		}

		conn.SetReadLimit(maxResponse)
		subscribe := rpcRequest{
			JSONRPC: "2.0",
			ID:      c.nextID.Add(1),
			Method:  "eth_subscribe",
			Params: []any{"logs", map[string]any{
				"address": token,
				"topics":  []any{transferTopic, nil, addressTopic(treasury)},
			}},
		}
		payload, err := json.Marshal(subscribe)
		if err != nil {
			_ = conn.Close(websocket.StatusInternalError, "marshal subscribe")
			reportError(errs, err)
			return
		}
		if err := conn.Write(ctx, websocket.MessageText, payload); err != nil {
			_ = conn.Close(websocket.StatusGoingAway, "write subscribe")
			reportError(errs, err)
			if !sleep(ctx, backoff) {
				return
			}
			backoff = nextBackoff(backoff)
			continue
		}

		backoff = time.Second
		for {
			_, message, err := conn.Read(ctx)
			if err != nil {
				_ = conn.Close(websocket.StatusGoingAway, "read")
				if ctx.Err() == nil {
					reportError(errs, err)
				}
				break
			}
			var notification struct {
				Method string `json:"method"`
			}
			if err := json.Unmarshal(message, &notification); err != nil {
				continue
			}
			if notification.Method != "eth_subscription" {
				continue
			}
			select {
			case hints <- struct{}{}:
			default:
			}
		}
		if !sleep(ctx, backoff) {
			return
		}
		backoff = nextBackoff(backoff)
	}
}

func reportError(errs chan<- error, err error) {
	select {
	case errs <- err:
	default:
	}
}

func sleep(ctx context.Context, duration time.Duration) bool {
	timer := time.NewTimer(duration)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

func nextBackoff(current time.Duration) time.Duration {
	next := current * 2
	if next > 30*time.Second {
		return 30 * time.Second
	}
	return next
}
