package store

import (
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

func TestPostgresFiatPaymentIntegration(t *testing.T) {
	p, ctx := integrationPostgres(t)

	const (
		tournamentID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
		wallet       = "0x00000000000000000000000000000000000000d1"
		sessionID    = "cs_test_integration_fiat"
	)
	cleanup := func() {
		_, _ = p.pool.Exec(ctx, `DELETE FROM registrations WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM fiat_payments WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM tournaments WHERE id = $1`, tournamentID)
	}
	cleanup()
	defer cleanup()

	now := time.Now().UTC().Truncate(time.Second)
	if _, err := p.pool.Exec(ctx, `
		INSERT INTO tournaments
			(id, slug, name, game, entry_fee_micro_usdc, card_price_cents,
			 max_players, status, starts_at)
		VALUES ($1, $2, $3, 'eight_ball', 10000000, 1000, 8, 'open', $4)`,
		tournamentID, "integration-fiat", "Integration Fiat", now.Add(time.Hour),
	); err != nil {
		t.Fatal(err)
	}

	payment, err := p.CreateFiatPayment(ctx, CreateFiatPaymentParams{
		Kind:         domain.FiatTournament,
		TournamentID: tournamentID,
		Wallet:       wallet,
		Currency:     "eur",
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if payment.AmountCents != 1000 || payment.Status != domain.FiatPending {
		t.Fatalf("payment = %+v", payment)
	}

	updated, err := p.UpdateFiatCheckout(ctx, UpdateFiatCheckoutParams{
		ID:        payment.ID,
		SessionID: sessionID,
		URL:       "https://checkout.stripe.com/test",
	})
	if err != nil {
		t.Fatal(err)
	}
	if updated.CheckoutURL == "" || updated.ProviderSessionID != sessionID {
		t.Fatalf("updated = %+v", updated)
	}

	confirmation, err := p.ConfirmFiatPayment(ctx, sessionID, "pi_test_fiat")
	if err != nil {
		t.Fatal(err)
	}
	if confirmation.Payment.Status != domain.FiatPaid || confirmation.Registration == nil {
		t.Fatalf("confirmation = %+v", confirmation)
	}
	if confirmation.Registration.PaymentMethod != "fiat" ||
		confirmation.Registration.FiatPaymentID == nil {
		t.Fatalf("registration = %+v", confirmation.Registration)
	}

	again, err := p.ConfirmFiatPayment(ctx, sessionID, "pi_test_fiat")
	if err != nil {
		t.Fatal(err)
	}
	if again.Payment.Status != domain.FiatPaid {
		t.Fatalf("status = %s", again.Payment.Status)
	}
	bracket, err := p.ListBracket(ctx, tournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d", len(bracket))
	}
}
