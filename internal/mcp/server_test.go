package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/config"
	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/prizes"
	"github.com/senseikatana/eightbull/internal/store"
)

const (
	testToken    = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
	testTreasury = "0x00000000000000000000000000000000000000aa"
	testWallet   = "0x00000000000000000000000000000000000000a1"
)

func newTestServer(t *testing.T) (*Server, *store.Memory) {
	t.Helper()
	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	m := store.NewMemory([]domain.Tournament{{
		ID:                "11111111-1111-4111-8111-111111111111",
		Slug:              "test-cup",
		Name:              "Test Cup",
		Game:              domain.GameEightBall,
		EntryFeeMicroUSDC: 10_000_000,
		MaxPlayers:        8,
		Status:            domain.TournamentOpen,
		StartsAt:          now.Add(24 * time.Hour),
	}})
	m.SetClock(func() time.Time { return now })
	_, err := m.ConfirmEvent(context.Background(), domain.ChainEvent{
		TxHash:          "0xaaa",
		From:            testWallet,
		To:              testTreasury,
		Token:           testToken,
		AmountMicroUSDC: 10_000_001,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
	})
	if err != nil {
		t.Fatal(err)
	}
	cfg := config.Config{
		ChainID:               config.BaseSepoliaChainID,
		USDCAddress:           testToken,
		TreasuryAddress:       testTreasury,
		RequiredConfirmations: 12,
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return New(cfg, m, logger), m
}

func call(t *testing.T, server *Server, method string, params any) Response {
	t.Helper()
	var raw json.RawMessage
	if params != nil {
		payload, err := json.Marshal(params)
		if err != nil {
			t.Fatal(err)
		}
		raw = payload
	}
	response, respond := server.Handle(context.Background(), Request{
		JSONRPC: "2.0",
		ID:      json.RawMessage("1"),
		Method:  method,
		Params:  raw,
	})
	if !respond {
		t.Fatal("la petición debía responder")
	}
	if response.Error != nil {
		t.Fatalf("rpc error: %+v", response.Error)
	}
	return response
}

func TestInitialize(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	response := call(t, server, "initialize", map[string]any{"protocolVersion": "2025-06-18"})
	result, ok := response.Result.(map[string]any)
	if !ok {
		t.Fatalf("result = %T", response.Result)
	}
	if result["protocolVersion"] != "2025-06-18" {
		t.Fatalf("protocol = %v", result["protocolVersion"])
	}
	info := result["serverInfo"].(map[string]any)
	if info["name"] != serverName {
		t.Fatalf("server name = %v", info["name"])
	}
}

func TestToolsList(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	response := call(t, server, "tools/list", nil)
	result := response.Result.(map[string]any)
	tools := result["tools"].([]Tool)
	if len(tools) != 7 {
		t.Fatalf("tools = %d", len(tools))
	}
	names := make(map[string]bool)
	for _, tool := range tools {
		names[tool.Name] = true
		if tool.InputSchema["type"] != "object" {
			t.Fatalf("schema de %s inválido", tool.Name)
		}
	}
	for _, expected := range []string{
		"verify_tx_idempotency",
		"get_tournament_bracket_status",
		"query_wallet_subscription_tier",
		"estimate_l2_gas_and_payout",
		"audit_reorg_confirmations",
		"list_subscription_plans",
		"get_tournament_payouts",
	} {
		if !names[expected] {
			t.Fatalf("falta la tool %s", expected)
		}
	}
}

func TestVerifyTxIdempotency(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	response := call(t, server, "tools/call", map[string]any{
		"name": "verify_tx_idempotency",
		"arguments": map[string]any{
			"txHash": "0xaaa",
		},
	})
	result := response.Result.(map[string]any)
	if result["isError"] != false {
		t.Fatalf("isError = %v", result["isError"])
	}
	structured := result["structuredContent"].(map[string]any)
	if structured["exists"] != true {
		t.Fatalf("structured = %+v", structured)
	}
	if structured["safe"] != true {
		t.Fatalf("safe = %v", structured["safe"])
	}
}

func TestEstimatePayout(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	response := call(t, server, "tools/call", map[string]any{
		"name": "estimate_l2_gas_and_payout",
		"arguments": map[string]any{
			"entryFeeMicroUsdc": 10_000_000,
			"players":           64,
		},
	})
	result := response.Result.(map[string]any)
	structured := result["structuredContent"].(map[string]any)
	pool := structured["pool"].(prizes.Split)
	if pool.PrizesMicroUSDC != 512_000_000 {
		t.Fatalf("pool = %+v", pool)
	}
}

func TestResourcesRead(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	response := call(t, server, "resources/read", map[string]any{
		"uri": "chain://base/escrow-balance",
	})
	result := response.Result.(map[string]any)
	contents := result["contents"].([]map[string]string)
	if len(contents) != 1 || contents[0]["uri"] != "chain://base/escrow-balance" {
		t.Fatalf("contents = %+v", contents)
	}
}

func TestHTTPHandler(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	body := `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}`
	request := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/mcp", strings.NewReader(body))
	recorder := httptest.NewRecorder()
	server.Handler().ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	var response Response
	if err := json.NewDecoder(recorder.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if response.Error != nil {
		t.Fatalf("error = %+v", response.Error)
	}
}

func TestStdio(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t)
	input := strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/list"}` + "\n" +
		`{"jsonrpc":"2.0","method":"notifications/initialized"}` + "\n")
	var output bytes.Buffer
	if err := server.ServeStdio(context.Background(), input, &output); err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(strings.TrimSpace(output.String()), "\n")
	if len(lines) != 1 {
		t.Fatalf("lines = %d: %q", len(lines), output.String())
	}
	var response Response
	if err := json.Unmarshal([]byte(lines[0]), &response); err != nil {
		t.Fatal(err)
	}
	if response.Error != nil {
		t.Fatalf("error = %+v", response.Error)
	}
}
