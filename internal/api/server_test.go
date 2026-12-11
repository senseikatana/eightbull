package api

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/config"
	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/store"
	"github.com/senseikatana/eightbull/internal/stripe"
)

const (
	testToken    = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
	testTreasury = "0x00000000000000000000000000000000000000aa"
	testWallet   = "0x00000000000000000000000000000000000000a1"
)

func testConfig(t *testing.T) config.Config {
	t.Helper()
	return config.Config{
		Environment:           "test",
		HTTPAddr:              ":0",
		ChainID:               config.BaseSepoliaChainID,
		BaseHTTPURL:           "https://sepolia.base.org",
		BaseWSURL:             "wss://sepolia.base.org",
		USDCAddress:           testToken,
		TreasuryAddress:       testTreasury,
		RequiredConfirmations: 12,
		PollInterval:          time.Second,
		RPCTransport:          "poll",
		MCPHTTPEnabled:        false,
		AdminToken:            "test-admin",
		CORSAllowedOrigins:    []string{"http://localhost:5173"},
	}
}

func newTestServer(t *testing.T, cfg config.Config) (*Server, *store.Memory) {
	t.Helper()
	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	m := store.NewMemory([]domain.Tournament{{
		ID:                "11111111-1111-4111-8111-111111111111",
		Slug:              "test-cup",
		Name:              "Test Cup",
		Game:              domain.GameEightBall,
		EntryFeeMicroUSDC: 10_000_000,
		CardPriceCents:    1000,
		MaxPlayers:        8,
		Status:            domain.TournamentOpen,
		StartsAt:          now.Add(24 * time.Hour),
		CreatedAt:         now.Add(-24 * time.Hour),
	}})
	m.SetClock(func() time.Time { return now })
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return New(cfg, m, logger, nil), m
}

func request(t *testing.T, handler http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reader io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		reader = bytes.NewReader(payload)
	}
	req := httptest.NewRequestWithContext(context.Background(), method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, req)
	return recorder
}

func requestWithAuth(t *testing.T, handler http.Handler, method, path string, body any, token string) *httptest.ResponseRecorder {
	t.Helper()
	var reader io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		reader = bytes.NewReader(payload)
	}
	req := httptest.NewRequestWithContext(context.Background(), method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Authorization", "Bearer "+token)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, req)
	return recorder
}

func TestConfigEndpoint(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet, "/v1/config", nil)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	var response configResponse
	if err := json.NewDecoder(recorder.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if response.Economics.PrizeBasisPoints != 8000 ||
		response.Economics.OperationsBasisPoints != 1500 ||
		response.Economics.CommunityBasisPoints != 500 {
		t.Fatalf("economics = %+v", response.Economics)
	}
	if !response.PaymentsEnabled {
		t.Fatal("payments deberían estar habilitados")
	}
	if response.CardPaymentsEnabled {
		t.Fatal("Stripe no está configurado en el test")
	}
}

func TestFiatCheckoutDisabledWithoutStripe(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodPost, "/v1/fiat/tournament-checkout", map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       testWallet,
	})
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestFiatCheckoutConfirmsRegistrationViaWebhook(t *testing.T) {
	t.Parallel()

	stripeServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/checkout/sessions" {
			t.Fatalf("stripe path = %s", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"cs_test_api","url":"https://checkout.stripe.com/c/pay/cs_test_api"}`))
	}))
	defer stripeServer.Close()

	cfg := testConfig(t)
	cfg.StripeSecretKey = "sk_test_api"
	cfg.StripeWebhookSecret = "whsec_test_api"
	cfg.StripeCurrency = "eur"
	cfg.PublicWebURL = "http://localhost:5173"
	server, _ := newTestServer(t, cfg)
	server.stripe = stripe.NewWithBaseURL(cfg.StripeSecretKey, cfg.StripeWebhookSecret, stripeServer.URL)
	handler := server.Handler()

	created := request(t, handler, http.MethodPost, "/v1/fiat/tournament-checkout", map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       testWallet,
	})
	if created.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", created.Code, created.Body.String())
	}
	var checkout fiatCheckoutResponse
	if err := json.NewDecoder(created.Body).Decode(&checkout); err != nil {
		t.Fatal(err)
	}
	if checkout.CheckoutURL == "" || checkout.AmountCents != 1000 || checkout.Currency != "eur" {
		t.Fatalf("checkout = %+v", checkout)
	}

	payload := []byte(`{"id":"evt_api","type":"checkout.session.completed","data":{"object":` +
		`{"id":"cs_test_api","payment_status":"paid","payment_intent":"pi_test_api"}}}`)
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	mac := hmac.New(sha256.New, []byte(cfg.StripeWebhookSecret))
	_, _ = mac.Write([]byte(timestamp + "." + string(payload)))
	signature := hex.EncodeToString(mac.Sum(nil))

	webhook := httptest.NewRequest(http.MethodPost, "/v1/stripe/webhook", bytes.NewReader(payload))
	webhook.Header.Set("Stripe-Signature", "t="+timestamp+",v1="+signature)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, webhook)
	if recorder.Code != http.StatusOK {
		t.Fatalf("webhook status = %d: %s", recorder.Code, recorder.Body.String())
	}

	fetched := request(t, handler, http.MethodGet, "/v1/fiat/payments/"+checkout.PaymentID, nil)
	if fetched.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", fetched.Code, fetched.Body.String())
	}
	var payment domain.FiatPayment
	if err := json.NewDecoder(fetched.Body).Decode(&payment); err != nil {
		t.Fatal(err)
	}
	if payment.Status != domain.FiatPaid || payment.ProviderPaymentIntent != "pi_test_api" {
		t.Fatalf("payment = %+v", payment)
	}

	bracket := request(t, handler, http.MethodGet,
		"/v1/tournaments/11111111-1111-4111-8111-111111111111/bracket", nil)
	if bracket.Code != http.StatusOK {
		t.Fatalf("bracket status = %d: %s", bracket.Code, bracket.Body.String())
	}
	var bracketBody struct {
		Registrations []domain.Registration `json:"registrations"`
	}
	if err := json.NewDecoder(bracket.Body).Decode(&bracketBody); err != nil {
		t.Fatal(err)
	}
	if len(bracketBody.Registrations) != 1 ||
		bracketBody.Registrations[0].PaymentMethod != "fiat" ||
		bracketBody.Registrations[0].FiatPaymentID == nil {
		t.Fatalf("registrations = %+v", bracketBody.Registrations)
	}
}

func TestStripeWebhookRejectsBadSignature(t *testing.T) {
	t.Parallel()

	cfg := testConfig(t)
	cfg.StripeSecretKey = "sk_test_api"
	cfg.StripeWebhookSecret = "whsec_test_api"
	cfg.PublicWebURL = "http://localhost:5173"
	server, _ := newTestServer(t, cfg)

	webhook := httptest.NewRequest(http.MethodPost, "/v1/stripe/webhook",
		strings.NewReader(`{"id":"evt","type":"checkout.session.completed","data":{"object":{}}}`))
	webhook.Header.Set("Stripe-Signature", "t=1,v1=deadbeef")
	recorder := httptest.NewRecorder()
	server.Handler().ServeHTTP(recorder, webhook)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestListTournaments(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet, "/v1/tournaments", nil)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d", recorder.Code)
	}
	var response struct {
		Tournaments []domain.Tournament `json:"tournaments"`
	}
	if err := json.NewDecoder(recorder.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if len(response.Tournaments) != 1 {
		t.Fatalf("tournaments = %d", len(response.Tournaments))
	}
}

func TestCreatePaymentIntentIsIdempotentForOpenIntent(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	body := map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       testWallet,
	}
	first := request(t, server.Handler(), http.MethodPost, "/v1/payment-intents", body)
	if first.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", first.Code, first.Body.String())
	}
	var intent paymentIntentResponse
	if err := json.NewDecoder(first.Body).Decode(&intent); err != nil {
		t.Fatal(err)
	}
	if intent.AmountMicroUSDC != 10_000_001 {
		t.Fatalf("amount = %d", intent.AmountMicroUSDC)
	}
	if intent.TreasuryAddress != testTreasury || intent.TokenAddress != testToken {
		t.Fatalf("intent = %+v", intent)
	}

	second := request(t, server.Handler(), http.MethodPost, "/v1/payment-intents", body)
	if second.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", second.Code, second.Body.String())
	}
	var again paymentIntentResponse
	if err := json.NewDecoder(second.Body).Decode(&again); err != nil {
		t.Fatal(err)
	}
	if again.ID != intent.ID {
		t.Fatalf("id = %s, want %s", again.ID, intent.ID)
	}
}

func TestCreatePaymentIntentWithoutTreasury(t *testing.T) {
	t.Parallel()

	cfg := testConfig(t)
	cfg.TreasuryAddress = ""
	server, _ := newTestServer(t, cfg)
	recorder := request(t, server.Handler(), http.MethodPost, "/v1/payment-intents", map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       testWallet,
	})
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestCreatePaymentIntentRejectsBadWallet(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodPost, "/v1/payment-intents", map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       "not-an-address",
	})
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", recorder.Code)
	}
}

func TestSubscriptionPlans(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet, "/v1/subscription-plans", nil)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	var response struct {
		Plans []domain.SubscriptionPlan `json:"plans"`
	}
	if err := json.NewDecoder(recorder.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if len(response.Plans) < 3 {
		t.Fatalf("plans = %d", len(response.Plans))
	}
}

func TestCreateSubscriptionIntent(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodPost, "/v1/subscription-intents", map[string]string{
		"planCode": "supporter",
		"wallet":   testWallet,
	})
	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	var intent paymentIntentResponse
	if err := json.NewDecoder(recorder.Body).Decode(&intent); err != nil {
		t.Fatal(err)
	}
	if intent.Kind != domain.PaymentIntentSubscription || intent.PlanName != "Supporter" {
		t.Fatalf("intent = %+v", intent)
	}
	if intent.AmountMicroUSDC != 5_000_001 {
		t.Fatalf("amount = %d", intent.AmountMicroUSDC)
	}
}

func TestAdminAuth(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet,
		"/v1/admin/tournaments/11111111-1111-4111-8111-111111111111/payouts", nil)
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d", recorder.Code)
	}
}

func TestAdminSettleAndMarkPaid(t *testing.T) {
	t.Parallel()

	server, m := newTestServer(t, testConfig(t))
	ctx := context.Background()
	for index, wallet := range []string{testWallet, "0x00000000000000000000000000000000000000b2"} {
		intent, err := m.CreatePaymentIntent(ctx, store.CreatePaymentIntentParams{
			TournamentID: "11111111-1111-4111-8111-111111111111",
			Wallet:       wallet,
			TTL:          store.DefaultIntentTTL,
		})
		if err != nil {
			t.Fatal(err)
		}
		result, err := m.ConfirmEvent(ctx, domain.ChainEvent{
			TxHash:          fmt.Sprintf("0xadmin%d", index),
			From:            wallet,
			To:              testTreasury,
			Token:           testToken,
			AmountMicroUSDC: intent.AmountMicroUSDC,
			BlockNumber:     100,
			BlockHash:       "0xblock",
			Confirmations:   12,
		})
		if err != nil {
			t.Fatal(err)
		}
		if result.Registration == nil {
			t.Fatal("inscripción no creada")
		}
	}

	handler := server.Handler()
	unauthorized := request(t, handler, http.MethodPost,
		"/v1/admin/tournaments/11111111-1111-4111-8111-111111111111/settle",
		map[string]any{"winners": []map[string]any{{"place": 1, "wallet": testWallet}}})
	if unauthorized.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d", unauthorized.Code)
	}

	recorder := requestWithAuth(t, handler, http.MethodPost,
		"/v1/admin/tournaments/11111111-1111-4111-8111-111111111111/settle",
		map[string]any{"winners": []map[string]any{
			{"place": 1, "wallet": testWallet},
			{"place": 2, "wallet": "0x00000000000000000000000000000000000000b2"},
		}},
		"test-admin")
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	var settled struct {
		Payouts []domain.PrizePayout `json:"payouts"`
	}
	if err := json.NewDecoder(recorder.Body).Decode(&settled); err != nil {
		t.Fatal(err)
	}
	if len(settled.Payouts) != 2 || settled.Payouts[0].AmountMicroUSDC != 8_000_000 {
		t.Fatalf("payouts = %+v", settled.Payouts)
	}

	sent := requestWithAuth(t, handler, http.MethodPost,
		"/v1/admin/payouts/"+settled.Payouts[0].ID+"/sent",
		map[string]string{"txHash": "0x" + strings.Repeat("a", 64)},
		"test-admin")
	if sent.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", sent.Code, sent.Body.String())
	}
	var paid domain.PrizePayout
	if err := json.NewDecoder(sent.Body).Decode(&paid); err != nil {
		t.Fatal(err)
	}
	if paid.Status != domain.PayoutSent {
		t.Fatalf("status = %s", paid.Status)
	}
}

func TestNotFoundEvent(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet, "/v1/events/0xdeadbeef", nil)
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d", recorder.Code)
	}
}

func TestRejectsInvalidUUID(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	recorder := request(t, server.Handler(), http.MethodGet, "/v1/tournaments/not-a-uuid", nil)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestCORS(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	req := httptest.NewRequest(http.MethodOptions, "/v1/tournaments", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	recorder := httptest.NewRecorder()
	server.Handler().ServeHTTP(recorder, req)
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("status = %d", recorder.Code)
	}
	if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("allow-origin = %q", got)
	}
}

func TestPaymentIntentRateLimit(t *testing.T) {
	t.Parallel()

	server, _ := newTestServer(t, testConfig(t))
	handler := server.Handler()
	for i := 0; i < paymentIntentRateLimit; i++ {
		wallet := fmt.Sprintf("0x%040x", i+1)
		recorder := request(t, handler, http.MethodPost, "/v1/payment-intents", map[string]string{
			"tournamentId": "11111111-1111-4111-8111-111111111111",
			"wallet":       wallet,
		})
		if recorder.Code == http.StatusTooManyRequests {
			t.Fatalf("request %d fue limitada antes de tiempo: %s", i+1, recorder.Body.String())
		}
	}

	recorder := request(t, handler, http.MethodPost, "/v1/payment-intents", map[string]string{
		"tournamentId": "11111111-1111-4111-8111-111111111111",
		"wallet":       "0x00000000000000000000000000000000000000ff",
	})
	if recorder.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429: %s", recorder.Code, recorder.Body.String())
	}
	if recorder.Header().Get("Retry-After") == "" {
		t.Fatal("falta Retry-After")
	}
}
