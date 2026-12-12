package rpc

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

const (
	engineChainHex   = "0x14a34" // Base Sepolia
	engineTestToken  = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
	engineTreasury   = "0x00000000000000000000000000000000000000aa"
	engineWallet     = "0x00000000000000000000000000000000000000a1"
	engineBlockHex   = "0x59"
	engineAmountHex  = "0x989680" // 10 USDC
	engineChainCheck = "eth_chainId"
	engineStatusOK   = "0x1"
)

var (
	engineTxHash    = "0x" + strings.Repeat("ab", 32)
	engineBlockHash = "0x" + strings.Repeat("cd", 32)
	engineOtherHash = "0x" + strings.Repeat("ef", 32)
)

type node struct {
	mu     sync.Mutex
	calls  []string
	server *httptest.Server
}

// newNode levanta un endpoint JSON-RPC de prueba. handle devuelve el código HTTP y el resultado JSON.
func newNode(t *testing.T, handle func(method string, params []byte) (int, string)) *node {
	t.Helper()
	n := &node{}
	n.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		n.mu.Lock()
		n.calls = append(n.calls, req.Method)
		n.mu.Unlock()

		status, result := handle(req.Method, req.Params)
		if status != http.StatusOK {
			w.WriteHeader(status)
			_, _ = w.Write([]byte("boom"))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"jsonrpc":"2.0","id":1,"result":%s}`, result)
	}))
	t.Cleanup(n.server.Close)
	return n
}

func (n *node) count(method string) int {
	n.mu.Lock()
	defer n.mu.Unlock()
	total := 0
	for _, call := range n.calls {
		if call == method {
			total++
		}
	}
	return total
}

func (n *node) total() int {
	n.mu.Lock()
	defer n.mu.Unlock()
	return len(n.calls)
}

func testEngine(t *testing.T, urls ...string) *Engine {
	t.Helper()
	e, err := NewEngine(EngineConfig{ChainID: 84532, HTTPURLs: urls, Backoff: time.Millisecond})
	if err != nil {
		t.Fatal(err)
	}
	return e
}

func transferLogJSON(from, to string, amountHex string) string {
	return fmt.Sprintf(`{
		"address":%q,
		"topics":[%q,%q,%q],
		"data":%q,
		"blockNumber":%q,
		"blockHash":%q,
		"transactionHash":%q,
		"logIndex":"0x0",
		"removed":false
	}`, engineTestToken, transferTopic, addressTopic(from), addressTopic(to),
		amountHex, engineBlockHex, engineBlockHash, engineTxHash)
}

func receiptJSON(status, blockHash string, logs ...string) string {
	return fmt.Sprintf(`{"status":%q,"blockHash":%q,"blockNumber":%q,"logs":[%s]}`,
		status, blockHash, engineBlockHex, strings.Join(logs, ","))
}

func verifyNode(t *testing.T, receipt string, canonicalHash string) *node {
	t.Helper()
	return newNode(t, func(method string, _ []byte) (int, string) {
		switch method {
		case engineChainCheck:
			return http.StatusOK, `"` + engineChainHex + `"`
		case "eth_getTransactionReceipt":
			return http.StatusOK, receipt
		case "eth_getBlockByNumber":
			return http.StatusOK, fmt.Sprintf(`{"hash":%q}`, canonicalHash)
		}
		return http.StatusInternalServerError, ""
	})
}

func TestEngineFailsOverToHealthyEndpoint(t *testing.T) {
	t.Parallel()

	primary := newNode(t, func(string, []byte) (int, string) {
		return http.StatusInternalServerError, ""
	})
	secondary := newNode(t, func(method string, _ []byte) (int, string) {
		switch method {
		case engineChainCheck:
			return http.StatusOK, `"` + engineChainHex + `"`
		case "eth_blockNumber":
			return http.StatusOK, `"0x64"`
		}
		return http.StatusInternalServerError, ""
	})
	engine := testEngine(t, primary.server.URL, secondary.server.URL)

	head, err := engine.Head(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if head != 100 {
		t.Fatalf("head = %d, want 100", head)
	}
	if secondary.count("eth_blockNumber") != 1 {
		t.Fatal("el endpoint sano debe responder la lectura")
	}
}

func TestEngineRejectsEndpointOnAnotherChain(t *testing.T) {
	t.Parallel()

	mainnet := newNode(t, func(method string, _ []byte) (int, string) {
		if method == engineChainCheck {
			return http.StatusOK, `"0x2105"` // Base mainnet
		}
		return http.StatusOK, `"0x64"`
	})
	sepolia := newNode(t, func(method string, _ []byte) (int, string) {
		switch method {
		case engineChainCheck:
			return http.StatusOK, `"` + engineChainHex + `"`
		case "eth_blockNumber":
			return http.StatusOK, `"0x64"`
		}
		return http.StatusInternalServerError, ""
	})
	engine := testEngine(t, mainnet.server.URL, sepolia.server.URL)

	for i := 0; i < 2; i++ {
		if _, err := engine.Head(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	if mainnet.count("eth_blockNumber") != 0 {
		t.Fatal("un endpoint de otra cadena nunca debe usarse para leer")
	}
	if mainnet.count(engineChainCheck) != 1 {
		t.Fatalf("chainId consultado %d veces, want 1: el endpoint queda deshabilitado", mainnet.count(engineChainCheck))
	}
}

func TestEngineAllowlistBlocksSigningMethods(t *testing.T) {
	t.Parallel()

	server := newNode(t, func(string, []byte) (int, string) {
		return http.StatusOK, `"0x1"`
	})
	engine := testEngine(t, server.server.URL)

	for _, method := range []string{"eth_sendRawTransaction", "eth_sendTransaction", "eth_sign", "eth_signTypedData_v4"} {
		err := engine.call(context.Background(), method, []any{}, new(string))
		if !errors.Is(err, ErrMethodNotAllowed) {
			t.Fatalf("%s: err = %v, want ErrMethodNotAllowed", method, err)
		}
	}
	if server.total() != 0 {
		t.Fatalf("métodos bloqueados no deben salir a la red: %d llamadas", server.total())
	}

	client := New(server.server.URL, "")
	if err := client.call(context.Background(), "eth_sendRawTransaction", []any{}, new(string)); !errors.Is(err, ErrMethodNotAllowed) {
		t.Fatalf("client: err = %v, want ErrMethodNotAllowed", err)
	}
}

func TestEngineCooldownSkipsFailedEndpoint(t *testing.T) {
	t.Parallel()

	primary := newNode(t, func(method string, _ []byte) (int, string) {
		if method == engineChainCheck {
			return http.StatusOK, `"` + engineChainHex + `"`
		}
		return http.StatusInternalServerError, ""
	})
	secondary := newNode(t, func(method string, _ []byte) (int, string) {
		if method == engineChainCheck {
			return http.StatusOK, `"` + engineChainHex + `"`
		}
		return http.StatusOK, `"0x64"`
	})
	engine := testEngine(t, primary.server.URL, secondary.server.URL)
	clock := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	engine.now = func() time.Time { return clock }

	if _, err := engine.Head(context.Background()); err != nil {
		t.Fatal(err)
	}
	clock = clock.Add(time.Second)
	if _, err := engine.Head(context.Background()); err != nil {
		t.Fatal(err)
	}
	if primary.count("eth_blockNumber") != 1 {
		t.Fatalf("primary consultado %d veces, want 1 durante el cooldown", primary.count("eth_blockNumber"))
	}
}

func TestEngineVerifyTransferAcceptsValidPayment(t *testing.T) {
	t.Parallel()

	receipt := receiptJSON(engineStatusOK, engineBlockHash, transferLogJSON(engineWallet, engineTreasury, engineAmountHex))
	server := verifyNode(t, receipt, engineBlockHash)
	engine := testEngine(t, server.server.URL)

	transfer, err := engine.VerifyTransfer(context.Background(), engineTxHash, engineTestToken, engineTreasury)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.EqualFold(transfer.From, engineWallet) || !strings.EqualFold(transfer.To, engineTreasury) {
		t.Fatalf("transfer = %+v", transfer)
	}
	if transfer.AmountMicroUSDC != 10_000_000 {
		t.Fatalf("amount = %d, want 10000000", transfer.AmountMicroUSDC)
	}
	if transfer.BlockNumber != 89 {
		t.Fatalf("block = %d, want 89", transfer.BlockNumber)
	}
}

func TestEngineVerifyTransferRejections(t *testing.T) {
	t.Parallel()

	valid := transferLogJSON(engineWallet, engineTreasury, engineAmountHex)
	other := transferLogJSON(engineWallet, "0x00000000000000000000000000000000000000bb", engineAmountHex)

	cases := []struct {
		name          string
		receipt       string
		canonicalHash string
		wantRejected  bool
	}{
		{
			name:          "transacción revertida",
			receipt:       receiptJSON("0x0", engineBlockHash, valid),
			canonicalHash: engineBlockHash,
			wantRejected:  true,
		},
		{
			name:          "dos transferencias USDC en la misma transacción",
			receipt:       receiptJSON(engineStatusOK, engineBlockHash, valid, valid),
			canonicalHash: engineBlockHash,
			wantRejected:  true,
		},
		{
			name:          "transferencia a otro destino",
			receipt:       receiptJSON(engineStatusOK, engineBlockHash, other),
			canonicalHash: engineBlockHash,
			wantRejected:  true,
		},
		{
			name:          "bloque reorganizado",
			receipt:       receiptJSON(engineStatusOK, engineBlockHash, valid),
			canonicalHash: engineOtherHash,
			wantRejected:  true,
		},
		{
			name:          "receipt aún no disponible es transitorio",
			receipt:       "null",
			canonicalHash: engineBlockHash,
			wantRejected:  false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			server := verifyNode(t, tc.receipt, tc.canonicalHash)
			engine := testEngine(t, server.server.URL)

			_, err := engine.VerifyTransfer(context.Background(), engineTxHash, engineTestToken, engineTreasury)
			if err == nil {
				t.Fatal("se esperaba error")
			}
			if errors.Is(err, ErrRejected) != tc.wantRejected {
				t.Fatalf("ErrRejected = %v, want %v (err: %v)", errors.Is(err, ErrRejected), tc.wantRejected, err)
			}
		})
	}
}
