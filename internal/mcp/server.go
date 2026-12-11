package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/senseikatana/eightbull/internal/config"
	"github.com/senseikatana/eightbull/internal/ethaddr"
	"github.com/senseikatana/eightbull/internal/ids"
	"github.com/senseikatana/eightbull/internal/prizes"
	"github.com/senseikatana/eightbull/internal/store"
)

const (
	serverName             = "eightbull-mcp"
	serverVersion          = "0.1.0"
	defaultProtocolVersion = "2025-06-18"
	estimatedGasUnits      = 65_000
	estimatedGasPriceGwei  = 0.01
)

type Server struct {
	store  store.Store
	config config.Config
	logger *slog.Logger
	tools  []Tool
	calls  map[string]func(context.Context, json.RawMessage) (any, error)
}

func New(cfg config.Config, st store.Store, logger *slog.Logger) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	server := &Server{
		store:  st,
		config: cfg,
		logger: logger,
		calls:  make(map[string]func(context.Context, json.RawMessage) (any, error)),
	}
	server.registerTools()
	return server
}

type Tool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

type Resource struct {
	URI         string `json:"uri"`
	Name        string `json:"name"`
	Description string `json:"description"`
	MimeType    string `json:"mimeType"`
}

type Request struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type Response struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *RPCError       `json:"error,omitempty"`
}

type RPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}

func (s *Server) Tools() []Tool {
	out := make([]Tool, len(s.tools))
	copy(out, s.tools)
	return out
}

func (s *Server) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 4<<20)
		var request Request
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			s.writeJSON(w, http.StatusBadRequest, errorResponse(nil, -32700, "parse error", err.Error()))
			return
		}
		response, respond := s.Handle(r.Context(), request)
		if !respond {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		s.writeJSON(w, http.StatusOK, response)
	})
}

func (s *Server) ServeStdio(ctx context.Context, in io.Reader, out io.Writer) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 0, 64*1024), 4<<20)
	writer := bufio.NewWriter(out)
	defer func() { _ = writer.Flush() }()

	for scanner.Scan() {
		line := bytes.TrimSpace(scanner.Bytes())
		if len(line) == 0 {
			continue
		}
		var request Request
		if err := json.Unmarshal(line, &request); err != nil {
			if err := writeResponse(writer, errorResponse(nil, -32700, "parse error", err.Error())); err != nil {
				return err
			}
			continue
		}
		response, respond := s.Handle(ctx, request)
		if !respond {
			continue
		}
		if err := writeResponse(writer, response); err != nil {
			return err
		}
	}
	return scanner.Err()
}

func writeResponse(writer *bufio.Writer, response Response) error {
	payload, err := json.Marshal(response)
	if err != nil {
		return err
	}
	if _, err := writer.Write(payload); err != nil {
		return err
	}
	if err := writer.WriteByte('\n'); err != nil {
		return err
	}
	return writer.Flush()
}

func (s *Server) Handle(ctx context.Context, request Request) (Response, bool) {
	notification := len(request.ID) == 0 || string(request.ID) == "null"
	if notification && strings.HasPrefix(request.Method, "notifications/") {
		return Response{}, false
	}

	response := Response{JSONRPC: "2.0", ID: request.ID}
	switch request.Method {
	case "initialize":
		response.Result = s.initializeResult(request.Params)
	case "ping":
		response.Result = map[string]any{}
	case "shutdown":
		response.Result = map[string]any{}
	case "tools/list":
		response.Result = map[string]any{"tools": s.tools}
	case "tools/call":
		result, rpcErr := s.handleToolCall(ctx, request.Params)
		if rpcErr != nil {
			response.Error = rpcErr
		} else {
			response.Result = result
		}
	case "resources/list":
		response.Result = map[string]any{"resources": resources()}
	case "resources/read":
		result, rpcErr := s.handleResourceRead(ctx, request.Params)
		if rpcErr != nil {
			response.Error = rpcErr
		} else {
			response.Result = result
		}
	default:
		response.Error = &RPCError{Code: -32601, Message: "method not found"}
	}

	if notification {
		return Response{}, false
	}
	return response, true
}

func (s *Server) initializeResult(params json.RawMessage) map[string]any {
	protocolVersion := defaultProtocolVersion
	if len(params) > 0 {
		var request struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		if err := json.Unmarshal(params, &request); err == nil && supportedProtocol(request.ProtocolVersion) {
			protocolVersion = request.ProtocolVersion
		}
	}
	return map[string]any{
		"protocolVersion": protocolVersion,
		"capabilities": map[string]any{
			"tools":     map[string]any{"listChanged": false},
			"resources": map[string]any{"subscribe": false, "listChanged": false},
		},
		"serverInfo": map[string]any{
			"name":    serverName,
			"version": serverVersion,
		},
	}
}

func supportedProtocol(version string) bool {
	switch version {
	case "2024-11-05", "2025-03-26", "2025-06-18":
		return true
	default:
		return false
	}
}

func (s *Server) handleToolCall(ctx context.Context, params json.RawMessage) (any, *RPCError) {
	var call struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if err := decodeStrict(params, &call); err != nil {
		return nil, &RPCError{Code: -32602, Message: "invalid tool call", Data: err.Error()}
	}
	handler, ok := s.calls[call.Name]
	if !ok {
		return nil, &RPCError{Code: -32602, Message: "unknown tool: " + call.Name}
	}
	value, err := handler(ctx, call.Arguments)
	if err != nil {
		return map[string]any{
			"content": []map[string]string{{
				"type": "text",
				"text": err.Error(),
			}},
			"isError": true,
		}, nil
	}
	payload, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return nil, &RPCError{Code: -32603, Message: "encode tool result", Data: err.Error()}
	}
	return map[string]any{
		"content": []map[string]string{{
			"type": "text",
			"text": string(payload),
		}},
		"structuredContent": value,
		"isError":           false,
	}, nil
}

func (s *Server) handleResourceRead(ctx context.Context, params json.RawMessage) (any, *RPCError) {
	var read struct {
		URI string `json:"uri"`
	}
	if err := decodeStrict(params, &read); err != nil {
		return nil, &RPCError{Code: -32602, Message: "invalid resource read", Data: err.Error()}
	}
	value, err := s.readResource(ctx, read.URI)
	if err != nil {
		return nil, &RPCError{Code: -32602, Message: err.Error()}
	}
	payload, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return nil, &RPCError{Code: -32603, Message: "encode resource", Data: err.Error()}
	}
	return map[string]any{
		"contents": []map[string]string{{
			"uri":      read.URI,
			"mimeType": "application/json",
			"text":     string(payload),
		}},
	}, nil
}

func (s *Server) readResource(ctx context.Context, uri string) (any, error) {
	switch uri {
	case "chain://base/escrow-balance":
		return s.store.Escrow(ctx)
	case "db://tournaments/active-brackets":
		tournaments, err := s.store.ListTournaments(ctx)
		if err != nil {
			return nil, err
		}
		return map[string]any{"tournaments": tournaments}, nil
	default:
		return nil, fmt.Errorf("unknown resource: %s", uri)
	}
}

func (s *Server) writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		s.logger.Error("write mcp response", "error", err)
	}
}

func errorResponse(id json.RawMessage, code int, message string, data any) Response {
	return Response{
		JSONRPC: "2.0",
		ID:      id,
		Error:   &RPCError{Code: code, Message: message, Data: data},
	}
}

func decodeStrict(raw json.RawMessage, target any) error {
	if len(raw) == 0 {
		raw = []byte("{}")
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if decoder.More() {
		return errors.New("expected a single JSON object")
	}
	return nil
}

func resources() []Resource {
	return []Resource{
		{
			URI:         "chain://base/escrow-balance",
			Name:        "Escrow balance",
			Description: "Saldo confirmado en la tesorería de eightbull (micro-USDC).",
			MimeType:    "application/json",
		},
		{
			URI:         "db://tournaments/active-brackets",
			Name:        "Active tournaments",
			Description: "Torneos y número de jugadores inscritos, en modo lectura.",
			MimeType:    "application/json",
		},
	}
}

func (s *Server) registerTools() {
	s.register(
		Tool{
			Name:        "verify_tx_idempotency",
			Description: "Verifica si un tx_hash ya fue indexado y si está confirmado. No escribe.",
			InputSchema: objectSchema(map[string]any{
				"txHash": map[string]any{"type": "string", "description": "Hash 0x... de la transacción."},
			}, []string{"txHash"}),
		},
		s.toolVerifyTx,
	)
	s.register(
		Tool{
			Name:        "get_tournament_bracket_status",
			Description: "Devuelve torneo e inscripciones confirmadas. No modifica el bracket.",
			InputSchema: objectSchema(map[string]any{
				"tournamentId": map[string]any{"type": "string", "description": "UUID del torneo."},
			}, []string{"tournamentId"}),
		},
		s.toolBracket,
	)
	s.register(
		Tool{
			Name:        "query_wallet_subscription_tier",
			Description: "Consulta el tier de suscripción de una wallet. Read-only.",
			InputSchema: objectSchema(map[string]any{
				"wallet": map[string]any{"type": "string", "description": "Dirección EVM 0x..."},
			}, []string{"wallet"}),
		},
		s.toolSubscription,
	)
	s.register(
		Tool{
			Name:        "estimate_l2_gas_and_payout",
			Description: "Estima el reparto 80/15/5 y el coste de gas de una transferencia USDC en Base. No envía nada.",
			InputSchema: objectSchema(map[string]any{
				"entryFeeMicroUsdc": map[string]any{"type": "integer", "minimum": 1},
				"players":           map[string]any{"type": "integer", "minimum": 2, "maximum": 1024},
			}, []string{"entryFeeMicroUsdc", "players"}),
		},
		s.toolEstimate,
	)
	s.register(
		Tool{
			Name:        "audit_reorg_confirmations",
			Description: "Audita las confirmaciones de un pago y si supera el umbral configurado.",
			InputSchema: objectSchema(map[string]any{
				"txHash": map[string]any{"type": "string", "description": "Hash 0x... de la transacción."},
			}, []string{"txHash"}),
		},
		s.toolAuditReorg,
	)
	s.register(
		Tool{
			Name:        "list_subscription_plans",
			Description: "Lista los planes de suscripción voluntaria activos. Read-only.",
			InputSchema: objectSchema(map[string]any{}, nil),
		},
		s.toolSubscriptionPlans,
	)
	s.register(
		Tool{
			Name:        "get_tournament_payouts",
			Description: "Consulta las propuestas/estados de pago de premios de un torneo. No firma ni envía.",
			InputSchema: objectSchema(map[string]any{
				"tournamentId": map[string]any{"type": "string", "description": "UUID del torneo."},
			}, []string{"tournamentId"}),
		},
		s.toolPayouts,
	)
}

func (s *Server) register(tool Tool, handler func(context.Context, json.RawMessage) (any, error)) {
	s.tools = append(s.tools, tool)
	s.calls[tool.Name] = handler
}

func objectSchema(properties map[string]any, required []string) map[string]any {
	if required == nil {
		required = []string{}
	}
	return map[string]any{
		"type":                 "object",
		"properties":           properties,
		"required":             required,
		"additionalProperties": false,
	}
}

func (s *Server) toolVerifyTx(ctx context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		TxHash string `json:"txHash"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	if strings.TrimSpace(args.TxHash) == "" {
		return nil, errors.New("txHash is required")
	}
	event, err := s.store.GetEvent(ctx, args.TxHash)
	if errors.Is(err, store.ErrNotFound) {
		return map[string]any{
			"exists":                false,
			"txHash":                args.TxHash,
			"idempotencyKey":        "tx_hash",
			"requiredConfirmations": s.config.RequiredConfirmations,
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"exists":                true,
		"idempotencyKey":        "tx_hash",
		"event":                 event,
		"requiredConfirmations": s.config.RequiredConfirmations,
		"safe":                  event.Confirmations >= s.config.RequiredConfirmations,
	}, nil
}

func (s *Server) toolBracket(ctx context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		TournamentID string `json:"tournamentId"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	tournamentID := strings.TrimSpace(args.TournamentID)
	if !ids.ValidUUID(tournamentID) {
		return nil, errors.New("tournamentId must be a UUID")
	}
	tournament, err := s.store.GetTournament(ctx, tournamentID)
	if err != nil {
		return nil, err
	}
	bracket, err := s.store.ListBracket(ctx, tournament.ID)
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"tournament":    tournament,
		"registrations": bracket,
		"count":         len(bracket),
	}, nil
}

func (s *Server) toolSubscription(ctx context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		Wallet string `json:"wallet"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	wallet, err := ethaddr.Normalize(args.Wallet)
	if err != nil {
		return nil, err
	}
	subscription, err := s.store.GetSubscription(ctx, wallet)
	if errors.Is(err, store.ErrNotFound) {
		return map[string]any{"wallet": wallet, "tier": "none", "active": false}, nil
	}
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"wallet":       subscription.Wallet,
		"tier":         subscription.Tier,
		"active":       subscription.ValidUntil.After(time.Now().UTC()),
		"validUntil":   subscription.ValidUntil,
		"subscription": subscription,
	}, nil
}

func (s *Server) toolEstimate(_ context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		EntryFeeMicroUSDC int64 `json:"entryFeeMicroUsdc"`
		Players           int   `json:"players"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	if args.EntryFeeMicroUSDC <= 0 {
		return nil, errors.New("entryFeeMicroUsdc must be positive")
	}
	if args.Players < 2 || args.Players > 1024 {
		return nil, errors.New("players must be between 2 and 1024")
	}
	if args.EntryFeeMicroUSDC > (1<<62)/int64(args.Players) {
		return nil, errors.New("pool is too large")
	}
	total := args.EntryFeeMicroUSDC * int64(args.Players)
	split, err := prizes.SplitPool(total)
	if err != nil {
		return nil, err
	}
	podium, err := prizes.SplitPodium(split.PrizesMicroUSDC)
	if err != nil {
		return nil, err
	}
	gasPriceWei := int64(estimatedGasPriceGwei * 1_000_000_000)
	gasCostWei := int64(estimatedGasUnits) * gasPriceWei

	return map[string]any{
		"entryFeeMicroUsdc": args.EntryFeeMicroUSDC,
		"players":           args.Players,
		"pool":              split,
		"podium":            podium,
		"gas": map[string]any{
			"chainId":            s.config.ChainID,
			"estimatedUnits":     estimatedGasUnits,
			"estimatedPriceGwei": estimatedGasPriceGwei,
			"estimatedCostWei":   strconv.FormatInt(gasCostWei, 10),
			"note":               "Estimación de gas L2 sin precio de ETH; no incluye el coste de fiat on-ramp.",
		},
		"operationsMicroUsdc": split.OperationsMicroUSDC,
	}, nil
}

func (s *Server) toolAuditReorg(ctx context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		TxHash string `json:"txHash"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	event, err := s.store.GetEvent(ctx, strings.TrimSpace(args.TxHash))
	if err != nil {
		return nil, err
	}
	safe := event.Confirmations >= s.config.RequiredConfirmations
	recommendation := "wait for more confirmations"
	if safe {
		recommendation = "safe to credit under the configured policy"
	}
	return map[string]any{
		"txHash":                event.TxHash,
		"blockNumber":           event.BlockNumber,
		"blockHash":             event.BlockHash,
		"confirmations":         event.Confirmations,
		"requiredConfirmations": s.config.RequiredConfirmations,
		"safe":                  safe,
		"recommendation":        recommendation,
	}, nil
}

func (s *Server) toolSubscriptionPlans(ctx context.Context, _ json.RawMessage) (any, error) {
	plans, err := s.store.ListSubscriptionPlans(ctx)
	if err != nil {
		return nil, err
	}
	return map[string]any{"plans": plans}, nil
}

func (s *Server) toolPayouts(ctx context.Context, raw json.RawMessage) (any, error) {
	var args struct {
		TournamentID string `json:"tournamentId"`
	}
	if err := decodeStrict(raw, &args); err != nil {
		return nil, err
	}
	tournamentID := strings.TrimSpace(args.TournamentID)
	if !ids.ValidUUID(tournamentID) {
		return nil, errors.New("tournamentId must be a UUID")
	}
	payouts, err := s.store.ListPayouts(ctx, tournamentID)
	if err != nil {
		return nil, err
	}
	return map[string]any{"tournamentId": tournamentID, "payouts": payouts}, nil
}
