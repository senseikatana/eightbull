package stripe

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestCreateCheckout(t *testing.T) {
	t.Parallel()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/checkout/sessions" {
			t.Fatalf("path = %s", r.URL.Path)
		}
		if r.Header.Get("Authorization") != "Bearer sk_test_123" {
			t.Fatalf("authorization = %q", r.Header.Get("Authorization"))
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Fatal(err)
		}
		form := string(body)
		for _, expected := range []string{
			"mode=payment",
			"line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=1000",
			"metadata%5Bfiat_payment_id%5D=pay_1",
		} {
			if !strings.Contains(form, expected) {
				t.Fatalf("form missing %q: %s", expected, form)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"cs_test_1","url":"https://checkout.stripe.com/c/pay/cs_test_1"}`))
	}))
	defer server.Close()

	client := New("sk_test_123", "whsec_123")
	client.apiBase = server.URL
	checkout, err := client.CreateCheckout(context.Background(), CheckoutInput{
		PaymentID:   "pay_1",
		Kind:        "tournament",
		Wallet:      "0xabc",
		AmountCents: 1000,
		Currency:    "eur",
		ProductName: "Torneo",
		SuccessURL:  "http://localhost:5173/pago/exito?fiat=pay_1",
		CancelURL:   "http://localhost:5173/pago/cancelado?fiat=pay_1",
	})
	if err != nil {
		t.Fatal(err)
	}
	if checkout.ID != "cs_test_1" || checkout.URL == "" {
		t.Fatalf("checkout = %+v", checkout)
	}
}

func TestVerifyWebhook(t *testing.T) {
	t.Parallel()

	payload := []byte(`{"id":"evt_1","type":"checkout.session.completed","data":{"object":{"id":"cs_1","payment_status":"paid"}}}`)
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)

	mac := hmac.New(sha256.New, []byte("whsec_123"))
	_, _ = mac.Write([]byte(timestamp + "." + string(payload)))
	signature := hex.EncodeToString(mac.Sum(nil))

	client := New("sk_test_123", "whsec_123")
	event, err := client.VerifyWebhook(payload, "t="+timestamp+",v1="+signature)
	if err != nil {
		t.Fatal(err)
	}
	if event.ID != "evt_1" || event.Type != "checkout.session.completed" {
		t.Fatalf("event = %+v", event)
	}
	if !strings.Contains(string(event.Data.Object), `"id":"cs_1"`) {
		t.Fatalf("object = %s", event.Data.Object)
	}

	if _, err := client.VerifyWebhook(payload, "t="+timestamp+",v1=deadbeef"); err == nil {
		t.Fatal("esperaba firma inválida")
	}
	if _, err := client.VerifyWebhook(payload, "t=1,v1="+signature); err == nil {
		t.Fatal("esperaba timestamp fuera de tolerancia")
	}
}
