package stripe

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const defaultAPIBase = "https://api.stripe.com"

type Client struct {
	secretKey     string
	webhookSecret string
	apiBase       string
	http          *http.Client
}

func New(secretKey, webhookSecret string) *Client {
	return &Client{
		secretKey:     strings.TrimSpace(secretKey),
		webhookSecret: strings.TrimSpace(webhookSecret),
		apiBase:       defaultAPIBase,
		http:          &http.Client{Timeout: 20 * time.Second},
	}
}

// NewWithBaseURL permite apuntar el cliente a un servidor de pruebas.
func NewWithBaseURL(secretKey, webhookSecret, baseURL string) *Client {
	client := New(secretKey, webhookSecret)
	if trimmed := strings.TrimRight(strings.TrimSpace(baseURL), "/"); trimmed != "" {
		client.apiBase = trimmed
	}
	return client
}

func (c *Client) Enabled() bool {
	return c.secretKey != "" && c.webhookSecret != ""
}

type CheckoutInput struct {
	PaymentID    string
	Kind         string
	TournamentID string
	PlanCode     string
	Wallet       string
	AmountCents  int64
	Currency     string
	ProductName  string
	SuccessURL   string
	CancelURL    string
}

type Checkout struct {
	ID  string `json:"id"`
	URL string `json:"url"`
}

func (c *Client) CreateCheckout(ctx context.Context, input CheckoutInput) (Checkout, error) {
	if c.secretKey == "" {
		return Checkout{}, errors.New("stripe: secret key is empty")
	}
	if input.AmountCents <= 0 {
		return Checkout{}, errors.New("stripe: amount must be positive")
	}
	if input.Currency == "" || input.ProductName == "" {
		return Checkout{}, errors.New("stripe: currency and product name are required")
	}
	if input.SuccessURL == "" || input.CancelURL == "" {
		return Checkout{}, errors.New("stripe: success and cancel URLs are required")
	}

	form := url.Values{}
	form.Set("mode", "payment")
	form.Set("success_url", input.SuccessURL)
	form.Set("cancel_url", input.CancelURL)
	form.Set("client_reference_id", input.PaymentID)
	form.Set("metadata[fiat_payment_id]", input.PaymentID)
	form.Set("metadata[kind]", input.Kind)
	form.Set("metadata[wallet]", input.Wallet)
	form.Set("payment_intent_data[metadata][fiat_payment_id]", input.PaymentID)
	form.Set("line_items[0][quantity]", "1")
	form.Set("line_items[0][price_data][currency]", input.Currency)
	form.Set("line_items[0][price_data][unit_amount]", strconv.FormatInt(input.AmountCents, 10))
	form.Set("line_items[0][price_data][product_data][name]", input.ProductName)
	if input.TournamentID != "" {
		form.Set("metadata[tournament_id]", input.TournamentID)
	}
	if input.PlanCode != "" {
		form.Set("metadata[plan_code]", input.PlanCode)
	}

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.apiBase+"/v1/checkout/sessions",
		strings.NewReader(form.Encode()),
	)
	if err != nil {
		return Checkout{}, err
	}
	req.Header.Set("Authorization", "Bearer "+c.secretKey)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := c.http.Do(req)
	if err != nil {
		return Checkout{}, fmt.Errorf("stripe checkout: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return Checkout{}, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return Checkout{}, fmt.Errorf("stripe checkout: http %d: %s", resp.StatusCode, stripeError(body))
	}

	var checkout Checkout
	if err := json.Unmarshal(body, &checkout); err != nil {
		return Checkout{}, fmt.Errorf("stripe checkout: decode: %w", err)
	}
	if checkout.ID == "" || checkout.URL == "" {
		return Checkout{}, errors.New("stripe checkout: incomplete response")
	}
	return checkout, nil
}

type Event struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Data struct {
		Object json.RawMessage `json:"object"`
	} `json:"data"`
}

type CheckoutSession struct {
	ID            string            `json:"id"`
	PaymentIntent string            `json:"payment_intent"`
	PaymentStatus string            `json:"payment_status"`
	AmountTotal   int64             `json:"amount_total"`
	Currency      string            `json:"currency"`
	Metadata      map[string]string `json:"metadata"`
}

type PaymentIntent struct {
	ID       string            `json:"id"`
	Status   string            `json:"status"`
	Metadata map[string]string `json:"metadata"`
}

type Charge struct {
	ID            string `json:"id"`
	PaymentIntent string `json:"payment_intent"`
	Refunded      bool   `json:"refunded"`
	Disputed      bool   `json:"disputed"`
}

func (c *Client) VerifyWebhook(payload []byte, signatureHeader string) (Event, error) {
	if c.webhookSecret == "" {
		return Event{}, errors.New("stripe: webhook secret is empty")
	}
	if signatureHeader == "" {
		return Event{}, errors.New("stripe: missing Stripe-Signature")
	}

	timestamp, signatures := parseSignatureHeader(signatureHeader)
	if timestamp == "" || len(signatures) == 0 {
		return Event{}, errors.New("stripe: malformed signature")
	}
	unix, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil {
		return Event{}, errors.New("stripe: malformed timestamp")
	}
	if time.Since(time.Unix(unix, 0)) > 5*time.Minute ||
		time.Until(time.Unix(unix, 0)) > 5*time.Minute {
		return Event{}, errors.New("stripe: webhook timestamp outside tolerance")
	}

	mac := hmac.New(sha256.New, []byte(c.webhookSecret))
	_, _ = mac.Write([]byte(timestamp + "."))
	_, _ = mac.Write(payload)
	expected := hex.EncodeToString(mac.Sum(nil))

	valid := false
	for _, signature := range signatures {
		if subtle.ConstantTimeCompare([]byte(expected), []byte(signature)) == 1 {
			valid = true
			break
		}
	}
	if !valid {
		return Event{}, errors.New("stripe: invalid webhook signature")
	}

	var event Event
	if err := json.Unmarshal(payload, &event); err != nil {
		return Event{}, fmt.Errorf("stripe: decode webhook: %w", err)
	}
	if event.ID == "" || event.Type == "" {
		return Event{}, errors.New("stripe: incomplete webhook event")
	}
	return event, nil
}

func parseSignatureHeader(header string) (string, []string) {
	var timestamp string
	signatures := make([]string, 0, 2)
	for _, part := range strings.Split(header, ",") {
		key, value, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok {
			continue
		}
		switch key {
		case "t":
			timestamp = value
		case "v1":
			signatures = append(signatures, value)
		}
	}
	return timestamp, signatures
}

func stripeError(body []byte) string {
	var payload struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &payload); err == nil && payload.Error.Message != "" {
		return payload.Error.Message
	}
	return strings.TrimSpace(string(body))
}
