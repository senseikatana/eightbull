package api

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/senseikatana/eightbull/internal/config"
	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/ethaddr"
	"github.com/senseikatana/eightbull/internal/ids"
	"github.com/senseikatana/eightbull/internal/prizes"
	"github.com/senseikatana/eightbull/internal/store"
	"github.com/senseikatana/eightbull/internal/stripe"
)

type Server struct {
	store          store.Store
	config         config.Config
	logger         *slog.Logger
	mux            *http.ServeMux
	paymentLimiter *rateLimiter
	stripe         *stripe.Client
}

func New(cfg config.Config, st store.Store, logger *slog.Logger, mcpHandler http.Handler) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	server := &Server{
		store:          st,
		config:         cfg,
		logger:         logger,
		mux:            http.NewServeMux(),
		paymentLimiter: newRateLimiter(paymentIntentRateLimit, paymentIntentRateWindow),
		stripe:         stripe.New(cfg.StripeSecretKey, cfg.StripeWebhookSecret),
	}

	server.mux.HandleFunc("GET /", server.handleRoot)
	server.mux.HandleFunc("GET /healthz", server.handleHealth)
	server.mux.HandleFunc("GET /v1/config", server.handleConfig)
	server.mux.HandleFunc("GET /v1/tournaments", server.handleListTournaments)
	server.mux.HandleFunc("GET /v1/tournaments/{id}", server.handleGetTournament)
	server.mux.HandleFunc("GET /v1/tournaments/{id}/bracket", server.handleBracket)
	server.mux.HandleFunc("GET /v1/subscription-plans", server.handleSubscriptionPlans)
	server.mux.HandleFunc("GET /v1/events/{txHash}", server.handleEvent)
	server.mux.HandleFunc("GET /v1/wallets/{wallet}/subscription", server.handleSubscription)
	server.mux.HandleFunc("GET /v1/escrow", server.handleEscrow)
	server.mux.HandleFunc("GET /v1/policy/economics", server.handleEconomics)
	server.mux.Handle("POST /v1/payment-intents",
		server.withPaymentRateLimit(http.HandlerFunc(server.handleCreatePaymentIntent)))
	server.mux.HandleFunc("GET /v1/payment-intents/{id}", server.handleGetPaymentIntent)
	server.mux.Handle("POST /v1/subscription-intents",
		server.withPaymentRateLimit(http.HandlerFunc(server.handleCreateSubscriptionIntent)))
	server.mux.Handle("POST /v1/fiat/tournament-checkout",
		server.withPaymentRateLimit(http.HandlerFunc(server.handleFiatTournamentCheckout)))
	server.mux.Handle("POST /v1/fiat/subscription-checkout",
		server.withPaymentRateLimit(http.HandlerFunc(server.handleFiatSubscriptionCheckout)))
	server.mux.HandleFunc("GET /v1/fiat/payments/{id}", server.handleGetFiatPayment)
	server.mux.HandleFunc("POST /v1/stripe/webhook", server.handleStripeWebhook)
	server.mux.Handle("POST /v1/admin/tournaments/{id}/settle",
		server.withAdminAuth(http.HandlerFunc(server.handleAdminSettleTournament)))
	server.mux.Handle("GET /v1/admin/tournaments/{id}/payouts",
		server.withAdminAuth(http.HandlerFunc(server.handleAdminPayouts)))
	server.mux.Handle("POST /v1/admin/payouts/{id}/sent",
		server.withAdminAuth(http.HandlerFunc(server.handleAdminMarkPayoutSent)))

	if cfg.MCPHTTPEnabled && mcpHandler != nil {
		server.mux.Handle("POST /mcp", mcpHandler)
	}

	return server
}

func (s *Server) Handler() http.Handler {
	var handler http.Handler = s.mux
	handler = s.withCORS(handler)
	handler = s.withRecover(handler)
	handler = s.withLogging(handler)
	return handler
}

func (s *Server) handleRoot(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"service": "eightbull-core",
		"version": "0.1.0",
		"docs":    "/v1/config",
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	if err := s.store.Ping(ctx); err != nil {
		writeError(w, http.StatusServiceUnavailable, "unavailable", "database unavailable")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

type configResponse struct {
	ChainID               int64         `json:"chainId"`
	USDCAddress           string        `json:"usdcAddress"`
	TreasuryAddress       string        `json:"treasuryAddress"`
	RequiredConfirmations uint64        `json:"requiredConfirmations"`
	PaymentsEnabled       bool          `json:"paymentsEnabled"`
	CardPaymentsEnabled   bool          `json:"cardPaymentsEnabled"`
	FiatCurrency          string        `json:"fiatCurrency"`
	Economics             prizes.Policy `json:"economics"`
	IntentTTLSeconds      int           `json:"intentTtlSeconds"`
}

func (s *Server) handleConfig(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, configResponse{
		ChainID:               s.config.ChainID,
		USDCAddress:           s.config.USDCAddress,
		TreasuryAddress:       s.config.TreasuryAddress,
		RequiredConfirmations: s.config.RequiredConfirmations,
		PaymentsEnabled:       s.config.ValidatePayments() == nil,
		CardPaymentsEnabled:   s.config.CardPaymentsEnabled(),
		FiatCurrency:          s.config.StripeCurrency,
		Economics:             prizes.CurrentPolicy(),
		IntentTTLSeconds:      int(store.DefaultIntentTTL.Seconds()),
	})
}

func (s *Server) handleListTournaments(w http.ResponseWriter, r *http.Request) {
	tournaments, err := s.store.ListTournaments(r.Context())
	if err != nil {
		s.internalError(w, "list tournaments", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tournaments": tournaments})
}

func (s *Server) handleGetTournament(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(id) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournament id must be a UUID")
		return
	}
	tournament, err := s.store.GetTournament(r.Context(), id)
	if err != nil {
		s.storeError(w, err, "get tournament")
		return
	}
	writeJSON(w, http.StatusOK, tournament)
}

func (s *Server) handleBracket(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(id) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournament id must be a UUID")
		return
	}
	registrations, err := s.store.ListBracket(r.Context(), id)
	if err != nil {
		s.storeError(w, err, "list bracket")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"tournamentId":  id,
		"registrations": registrations,
	})
}

func (s *Server) handleSubscriptionPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := s.store.ListSubscriptionPlans(r.Context())
	if err != nil {
		s.internalError(w, "list subscription plans", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plans": plans})
}

func (s *Server) handleEvent(w http.ResponseWriter, r *http.Request) {
	txHash := strings.TrimSpace(r.PathValue("txHash"))
	event, err := s.store.GetEvent(r.Context(), txHash)
	if err != nil {
		s.storeError(w, err, "get event")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"event":                 event,
		"requiredConfirmations": s.config.RequiredConfirmations,
		"safe":                  event.Confirmations >= s.config.RequiredConfirmations,
	})
}

func (s *Server) handleSubscription(w http.ResponseWriter, r *http.Request) {
	wallet := strings.TrimSpace(r.PathValue("wallet"))
	subscription, err := s.store.GetSubscription(r.Context(), wallet)
	if err != nil {
		s.storeError(w, err, "get subscription")
		return
	}
	writeJSON(w, http.StatusOK, subscription)
}

func (s *Server) handleEscrow(w http.ResponseWriter, r *http.Request) {
	escrow, err := s.store.Escrow(r.Context())
	if err != nil {
		s.internalError(w, "get escrow", err)
		return
	}
	writeJSON(w, http.StatusOK, escrow)
}

func (s *Server) handleEconomics(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, prizes.CurrentPolicy())
}

type createIntentRequest struct {
	TournamentID string `json:"tournamentId"`
	Wallet       string `json:"wallet"`
}

type paymentIntentResponse struct {
	domain.PaymentIntent
	TournamentName  string `json:"tournamentName,omitempty"`
	PlanName        string `json:"planName,omitempty"`
	ChainID         int64  `json:"chainId"`
	TokenAddress    string `json:"tokenAddress"`
	TreasuryAddress string `json:"treasuryAddress"`
}

func (s *Server) handleCreatePaymentIntent(w http.ResponseWriter, r *http.Request) {
	if err := s.config.ValidatePayments(); err != nil {
		writeError(w, http.StatusServiceUnavailable, "payments_disabled", err.Error())
		return
	}

	var request createIntentRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	request.TournamentID = strings.TrimSpace(request.TournamentID)
	if !ids.ValidUUID(request.TournamentID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournamentId must be a UUID")
		return
	}
	wallet, err := ethaddr.Normalize(request.Wallet)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet", "wallet must be a 0x-prefixed EVM address")
		return
	}

	intent, err := s.store.CreatePaymentIntent(r.Context(), store.CreatePaymentIntentParams{
		Kind:         domain.PaymentIntentTournament,
		TournamentID: request.TournamentID,
		Wallet:       wallet,
		TTL:          store.DefaultIntentTTL,
	})
	if err != nil {
		s.storeError(w, err, "create payment intent")
		return
	}

	writeJSON(w, http.StatusCreated, s.paymentIntentResponse(r.Context(), intent))
}

type createSubscriptionIntentRequest struct {
	PlanCode string `json:"planCode"`
	Wallet   string `json:"wallet"`
}

func (s *Server) handleCreateSubscriptionIntent(w http.ResponseWriter, r *http.Request) {
	if err := s.config.ValidatePayments(); err != nil {
		writeError(w, http.StatusServiceUnavailable, "payments_disabled", err.Error())
		return
	}

	var request createSubscriptionIntentRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	request.PlanCode = strings.TrimSpace(request.PlanCode)
	if request.PlanCode == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "planCode is required")
		return
	}
	wallet, err := ethaddr.Normalize(request.Wallet)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet", "wallet must be a 0x-prefixed EVM address")
		return
	}

	intent, err := s.store.CreatePaymentIntent(r.Context(), store.CreatePaymentIntentParams{
		Kind:     domain.PaymentIntentSubscription,
		PlanCode: request.PlanCode,
		Wallet:   wallet,
		TTL:      store.DefaultIntentTTL,
	})
	if err != nil {
		s.storeError(w, err, "create subscription intent")
		return
	}
	writeJSON(w, http.StatusCreated, s.paymentIntentResponse(r.Context(), intent))
}

type fiatCheckoutResponse struct {
	PaymentID   string `json:"paymentId"`
	CheckoutURL string `json:"checkoutUrl"`
	AmountCents int64  `json:"amountCents"`
	Currency    string `json:"currency"`
}

type fiatCheckoutRequest struct {
	TournamentID string `json:"tournamentId,omitempty"`
	PlanCode     string `json:"planCode,omitempty"`
	Wallet       string `json:"wallet"`
}

func (s *Server) handleFiatTournamentCheckout(w http.ResponseWriter, r *http.Request) {
	if !s.config.CardPaymentsEnabled() {
		writeError(w, http.StatusServiceUnavailable, "card_payments_disabled",
			"Stripe no está configurado")
		return
	}
	var request fiatCheckoutRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	request.TournamentID = strings.TrimSpace(request.TournamentID)
	if !ids.ValidUUID(request.TournamentID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournamentId must be a UUID")
		return
	}
	wallet, err := ethaddr.Normalize(request.Wallet)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet", "wallet must be a 0x-prefixed EVM address")
		return
	}

	payment, err := s.store.CreateFiatPayment(r.Context(), store.CreateFiatPaymentParams{
		Kind:         domain.FiatTournament,
		TournamentID: request.TournamentID,
		Wallet:       wallet,
		Currency:     s.config.StripeCurrency,
	})
	if err != nil {
		s.storeError(w, err, "create fiat tournament payment")
		return
	}
	if payment.CheckoutURL != "" {
		s.writeFiatCheckout(w, payment)
		return
	}

	tournament, err := s.store.GetTournament(r.Context(), payment.TournamentID)
	if err != nil {
		s.storeError(w, err, "get fiat tournament")
		return
	}
	s.createStripeCheckout(w, r, payment, tournament.Name)
}

func (s *Server) handleFiatSubscriptionCheckout(w http.ResponseWriter, r *http.Request) {
	if !s.config.CardPaymentsEnabled() {
		writeError(w, http.StatusServiceUnavailable, "card_payments_disabled",
			"Stripe no está configurado")
		return
	}
	var request fiatCheckoutRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	request.PlanCode = strings.TrimSpace(request.PlanCode)
	if request.PlanCode == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "planCode is required")
		return
	}
	wallet, err := ethaddr.Normalize(request.Wallet)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet", "wallet must be a 0x-prefixed EVM address")
		return
	}

	payment, err := s.store.CreateFiatPayment(r.Context(), store.CreateFiatPaymentParams{
		Kind:     domain.FiatSubscription,
		PlanCode: request.PlanCode,
		Wallet:   wallet,
		Currency: s.config.StripeCurrency,
	})
	if err != nil {
		s.storeError(w, err, "create fiat subscription payment")
		return
	}
	if payment.CheckoutURL != "" {
		s.writeFiatCheckout(w, payment)
		return
	}

	plans, err := s.store.ListSubscriptionPlans(r.Context())
	if err != nil {
		s.storeError(w, err, "list subscription plans")
		return
	}
	planName := payment.PlanCode
	for _, plan := range plans {
		if plan.Code == payment.PlanCode {
			planName = plan.Name
			break
		}
	}
	s.createStripeCheckout(w, r, payment, planName)
}

func (s *Server) createStripeCheckout(
	w http.ResponseWriter,
	r *http.Request,
	payment domain.FiatPayment,
	productName string,
) {
	successURL := fmt.Sprintf("%s/pago/exito?fiat=%s", s.config.PublicWebURL, payment.ID)
	cancelURL := fmt.Sprintf("%s/pago/cancelado?fiat=%s", s.config.PublicWebURL, payment.ID)

	checkout, err := s.stripe.CreateCheckout(r.Context(), stripe.CheckoutInput{
		PaymentID:    payment.ID,
		Kind:         string(payment.Kind),
		TournamentID: payment.TournamentID,
		PlanCode:     payment.PlanCode,
		Wallet:       payment.Wallet,
		AmountCents:  payment.AmountCents,
		Currency:     payment.Currency,
		ProductName:  productName,
		SuccessURL:   successURL,
		CancelURL:    cancelURL,
	})
	if err != nil {
		s.logger.Error("stripe checkout", "error", err, "payment_id", payment.ID)
		writeError(w, http.StatusBadGateway, "stripe_error", "no se pudo crear el checkout")
		return
	}

	updated, err := s.store.UpdateFiatCheckout(r.Context(), store.UpdateFiatCheckoutParams{
		ID:        payment.ID,
		SessionID: checkout.ID,
		URL:       checkout.URL,
	})
	if err != nil {
		s.storeError(w, err, "update fiat checkout")
		return
	}
	s.writeFiatCheckout(w, updated)
}

func (s *Server) writeFiatCheckout(w http.ResponseWriter, payment domain.FiatPayment) {
	writeJSON(w, http.StatusCreated, fiatCheckoutResponse{
		PaymentID:   payment.ID,
		CheckoutURL: payment.CheckoutURL,
		AmountCents: payment.AmountCents,
		Currency:    payment.Currency,
	})
}

func (s *Server) handleGetFiatPayment(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(id) {
		writeError(w, http.StatusBadRequest, "invalid_request", "payment id must be a UUID")
		return
	}
	payment, err := s.store.GetFiatPayment(r.Context(), id)
	if err != nil {
		s.storeError(w, err, "get fiat payment")
		return
	}
	writeJSON(w, http.StatusOK, payment)
}

func (s *Server) handleStripeWebhook(w http.ResponseWriter, r *http.Request) {
	if !s.stripe.Enabled() {
		writeError(w, http.StatusServiceUnavailable, "stripe_disabled", "Stripe no está configurado")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 2<<20))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_body", "cannot read webhook body")
		return
	}
	event, err := s.stripe.VerifyWebhook(body, r.Header.Get("Stripe-Signature"))
	if err != nil {
		s.logger.Warn("stripe webhook rejected", "error", err)
		writeError(w, http.StatusBadRequest, "invalid_signature", "invalid Stripe signature")
		return
	}

	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Object, &session); err != nil {
			s.logger.Error("stripe session decode", "error", err, "event_id", event.ID)
			writeError(w, http.StatusBadRequest, "invalid_event", "invalid checkout session")
			return
		}
		if session.PaymentStatus != "paid" && session.PaymentStatus != "no_payment_required" {
			s.logger.Info("stripe session not paid", "event_id", event.ID, "status", session.PaymentStatus)
			writeJSON(w, http.StatusOK, map[string]bool{"received": true})
			return
		}
		if _, err := s.store.ConfirmFiatPayment(r.Context(), session.ID, session.PaymentIntent); err != nil {
			if errors.Is(err, store.ErrNotFound) || errors.Is(err, store.ErrFiatNotPending) {
				s.logger.Warn("stripe session ignored", "event_id", event.ID, "error", err)
				writeJSON(w, http.StatusOK, map[string]bool{"received": true})
				return
			}
			s.logger.Error("stripe confirm", "error", err, "event_id", event.ID)
			writeError(w, http.StatusInternalServerError, "stripe_confirm", "cannot confirm payment")
			return
		}
		s.logger.Info("stripe payment confirmed", "event_id", event.ID, "session_id", session.ID)
	case "checkout.session.expired":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Object, &session); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_event", "invalid checkout session")
			return
		}
		if _, err := s.store.FailFiatPayment(r.Context(), session.ID, domain.FiatExpired, ""); err != nil &&
			!errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusInternalServerError, "stripe_expire", "cannot expire payment")
			return
		}
	case "payment_intent.payment_failed":
		var intent stripe.PaymentIntent
		if err := json.Unmarshal(event.Data.Object, &intent); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_event", "invalid payment intent")
			return
		}
		if _, err := s.store.UpdateFiatStatusByPaymentIntent(
			r.Context(), intent.ID, domain.FiatFailed,
		); err != nil && !errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusInternalServerError, "stripe_failed", "cannot mark payment failed")
			return
		}
	case "charge.refunded", "charge.dispute.created":
		var charge stripe.Charge
		if err := json.Unmarshal(event.Data.Object, &charge); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_event", "invalid charge")
			return
		}
		status := domain.FiatRefunded
		if event.Type == "charge.dispute.created" {
			status = domain.FiatDisputed
		}
		if _, err := s.store.UpdateFiatStatusByPaymentIntent(
			r.Context(), charge.PaymentIntent, status,
		); err != nil && !errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusInternalServerError, "stripe_status", "cannot update payment status")
			return
		}
	default:
		s.logger.Info("stripe webhook ignored", "event_id", event.ID, "type", event.Type)
	}

	writeJSON(w, http.StatusOK, map[string]bool{"received": true})
}

func (s *Server) paymentIntentResponse(ctx context.Context, intent domain.PaymentIntent) paymentIntentResponse {
	response := paymentIntentResponse{
		PaymentIntent:   intent,
		ChainID:         s.config.ChainID,
		TokenAddress:    s.config.USDCAddress,
		TreasuryAddress: s.config.TreasuryAddress,
	}
	if intent.TournamentID != "" {
		if tournament, err := s.store.GetTournament(ctx, intent.TournamentID); err == nil {
			response.TournamentName = tournament.Name
		}
	}
	if intent.PlanCode != "" {
		if plans, err := s.store.ListSubscriptionPlans(ctx); err == nil {
			for _, plan := range plans {
				if plan.Code == intent.PlanCode {
					response.PlanName = plan.Name
					break
				}
			}
		}
	}
	return response
}

func (s *Server) handleGetPaymentIntent(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(id) {
		writeError(w, http.StatusBadRequest, "invalid_request", "payment intent id must be a UUID")
		return
	}
	intent, err := s.store.GetPaymentIntent(r.Context(), id)
	if err != nil {
		s.storeError(w, err, "get payment intent")
		return
	}
	writeJSON(w, http.StatusOK, s.paymentIntentResponse(r.Context(), intent))
}

type settleTournamentRequest struct {
	Winners []domain.SettlementWinner `json:"winners"`
}

func (s *Server) handleAdminSettleTournament(w http.ResponseWriter, r *http.Request) {
	tournamentID := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(tournamentID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournament id must be a UUID")
		return
	}
	var request settleTournamentRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	payouts, err := s.store.SettleTournament(r.Context(), tournamentID, request.Winners)
	if err != nil {
		s.storeError(w, err, "settle tournament")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"payouts": payouts})
}

func (s *Server) handleAdminPayouts(w http.ResponseWriter, r *http.Request) {
	tournamentID := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(tournamentID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "tournament id must be a UUID")
		return
	}
	payouts, err := s.store.ListPayouts(r.Context(), tournamentID)
	if err != nil {
		s.storeError(w, err, "list payouts")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"payouts": payouts})
}

type markPayoutSentRequest struct {
	TxHash string `json:"txHash"`
}

func (s *Server) handleAdminMarkPayoutSent(w http.ResponseWriter, r *http.Request) {
	payoutID := strings.TrimSpace(r.PathValue("id"))
	if !ids.ValidUUID(payoutID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "payout id must be a UUID")
		return
	}
	var request markPayoutSentRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	payout, err := s.store.MarkPayoutSent(r.Context(), payoutID, request.TxHash)
	if err != nil {
		s.storeError(w, err, "mark payout sent")
		return
	}
	writeJSON(w, http.StatusOK, payout)
}

func (s *Server) withAdminAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.config.AdminToken == "" {
			writeError(w, http.StatusServiceUnavailable, "admin_disabled",
				"ADMIN_TOKEN no configurado")
			return
		}
		authorization := strings.TrimSpace(r.Header.Get("Authorization"))
		const prefix = "Bearer "
		if !strings.HasPrefix(authorization, prefix) {
			w.Header().Set("WWW-Authenticate", "Bearer")
			writeError(w, http.StatusUnauthorized, "unauthorized", "missing bearer token")
			return
		}
		provided := strings.TrimSpace(strings.TrimPrefix(authorization, prefix))
		if subtle.ConstantTimeCompare([]byte(provided), []byte(s.config.AdminToken)) != 1 {
			w.Header().Set("WWW-Authenticate", "Bearer")
			writeError(w, http.StatusUnauthorized, "unauthorized", "invalid bearer token")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) storeError(w http.ResponseWriter, err error, operation string) {
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "resource not found")
	case errors.Is(err, store.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", err.Error())
	case errors.Is(err, store.ErrTournamentNotOpen):
		writeError(w, http.StatusConflict, "tournament_not_open", "tournament is not open")
	case errors.Is(err, store.ErrTournamentFull):
		writeError(w, http.StatusConflict, "tournament_full", "tournament is full")
	case errors.Is(err, store.ErrAlreadyRegistered):
		writeError(w, http.StatusConflict, "already_registered", "wallet is already registered")
	case errors.Is(err, store.ErrTooManyOpenIntents):
		writeError(w, http.StatusTooManyRequests, "too_many_open_intents",
			"too many open payment intents for this wallet")
	case errors.Is(err, store.ErrPlanNotFound):
		writeError(w, http.StatusNotFound, "plan_not_found", "subscription plan not found")
	case errors.Is(err, store.ErrPayoutLocked):
		writeError(w, http.StatusConflict, "payout_locked", "payout is already approved or sent")
	case errors.Is(err, store.ErrWinnerNotRegistered):
		writeError(w, http.StatusConflict, "winner_not_registered",
			"winner is not registered in the tournament")
	case errors.Is(err, store.ErrCardPriceUnavailable):
		writeError(w, http.StatusConflict, "card_price_unavailable",
			"card price is not configured for this item")
	case errors.Is(err, store.ErrFiatNotPending):
		writeError(w, http.StatusConflict, "fiat_not_pending", "fiat payment is not pending")
	case errors.Is(err, store.ErrConflict):
		writeError(w, http.StatusConflict, "conflict", "the operation conflicts with current state")
	default:
		s.internalError(w, operation, err)
	}
}

func (s *Server) internalError(w http.ResponseWriter, operation string, err error) {
	s.logger.Error(operation, "error", err)
	writeError(w, http.StatusInternalServerError, "internal_error", "internal server error")
}

func (s *Server) withCORS(next http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(s.config.CORSAllowedOrigins))
	for _, origin := range s.config.CORSAllowedOrigins {
		allowed[origin] = struct{}{}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

		origin := r.Header.Get("Origin")
		if _, ok := allowed[origin]; ok {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Add("Vary", "Origin")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				s.logger.Error("panic", "error", fmt.Sprint(recovered), "path", r.URL.Path)
				writeError(w, http.StatusInternalServerError, "internal_error", "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (s *Server) withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		recorder := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(recorder, r)
		s.logger.Info("http request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", recorder.status,
			"duration_ms", time.Since(start).Milliseconds(),
		)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		slog.Default().Error("encode response", "error", err)
	}
}

type errorResponse struct {
	Error apiError `json:"error"`
}

type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorResponse{Error: apiError{Code: code, Message: message}})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return fmt.Errorf("invalid JSON body: %w", err)
	}
	if decoder.More() {
		return errors.New("request body must contain a single JSON object")
	}
	return nil
}
