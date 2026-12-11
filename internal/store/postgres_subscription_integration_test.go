package store

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

func integrationPostgres(t *testing.T) (*Postgres, context.Context) {
	t.Helper()
	dsn := os.Getenv("EIGHTBULL_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("define EIGHTBULL_TEST_DATABASE_URL para el test de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	if err := Migrate(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	p, err := NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(p.Close)
	return p, ctx
}

func TestPostgresSubscriptionIntegration(t *testing.T) {
	p, ctx := integrationPostgres(t)

	const (
		wallet   = "0x00000000000000000000000000000000000000b3"
		txHash   = "0xintegrationcccccccccccccccccccccccccccccccccccccccccccccccccccc"
		token    = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
		treasury = "0x00000000000000000000000000000000000000aa"
	)
	cleanup := func() {
		_, _ = p.pool.Exec(ctx, `DELETE FROM wallet_subscriptions WHERE wallet = $1`, wallet)
		_, _ = p.pool.Exec(ctx, `DELETE FROM payment_intents WHERE wallet = $1`, wallet)
		_, _ = p.pool.Exec(ctx, `DELETE FROM chain_events WHERE tx_hash = $1`, txHash)
	}
	cleanup()
	defer cleanup()

	now := time.Now().UTC().Truncate(time.Second)
	intent, err := p.CreatePaymentIntent(ctx, CreatePaymentIntentParams{
		Kind:     domain.PaymentIntentSubscription,
		PlanCode: "supporter",
		Wallet:   wallet,
		Now:      now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if intent.Kind != domain.PaymentIntentSubscription || intent.AmountMicroUSDC != 5_000_001 {
		t.Fatalf("intent = %+v", intent)
	}

	event := domain.ChainEvent{
		TxHash:          txHash,
		From:            wallet,
		To:              treasury,
		Token:           token,
		AmountMicroUSDC: intent.AmountMicroUSDC,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
	}
	result, err := p.ConfirmEvent(ctx, event)
	if err != nil {
		t.Fatal(err)
	}
	if result.Subscription == nil || result.Subscription.Tier != "supporter" {
		t.Fatalf("result = %+v", result)
	}
	subscription, err := p.GetSubscription(ctx, wallet)
	if err != nil {
		t.Fatal(err)
	}
	if subscription.Tier != "supporter" || !subscription.ValidUntil.After(now) {
		t.Fatalf("subscription = %+v", subscription)
	}
	plans, err := p.ListSubscriptionPlans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(plans) == 0 {
		t.Fatal("no hay planes")
	}
}

func TestPostgresSettlementIntegration(t *testing.T) {
	p, ctx := integrationPostgres(t)

	const (
		tournamentID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
		token        = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
		treasury     = "0x00000000000000000000000000000000000000aa"
	)
	wallets := []string{
		"0x00000000000000000000000000000000000000c1",
		"0x00000000000000000000000000000000000000c2",
		"0x00000000000000000000000000000000000000c3",
	}
	txHashes := []string{
		"0xintegrationdddddddddddddddddddddddddddddddddddddddddddddddddddddd",
		"0xintegrationeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
		"0xintegrationffffffffffffffffffffffffffffffffffffffffffffffffffff",
	}
	cleanup := func() {
		_, _ = p.pool.Exec(ctx, `DELETE FROM prize_payouts WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM registrations WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM payment_intents WHERE wallet = ANY($1)`, wallets)
		for _, hash := range txHashes {
			_, _ = p.pool.Exec(ctx, `DELETE FROM chain_events WHERE tx_hash = $1`, hash)
		}
		_, _ = p.pool.Exec(ctx, `DELETE FROM tournaments WHERE id = $1`, tournamentID)
	}
	cleanup()
	defer cleanup()

	now := time.Now().UTC().Truncate(time.Second)
	if _, err := p.pool.Exec(ctx, `
		INSERT INTO tournaments (id, slug, name, game, entry_fee_micro_usdc, max_players, status, starts_at)
		VALUES ($1, $2, $3, 'eight_ball', 10000000, 8, 'open', $4)`,
		tournamentID, "integration-settle", "Integration Settle", now.Add(time.Hour),
	); err != nil {
		t.Fatal(err)
	}

	for index, wallet := range wallets {
		intent, err := p.CreatePaymentIntent(ctx, CreatePaymentIntentParams{
			Kind:         domain.PaymentIntentTournament,
			TournamentID: tournamentID,
			Wallet:       wallet,
			Now:          now,
		})
		if err != nil {
			t.Fatalf("intent %d: %v", index, err)
		}
		result, err := p.ConfirmEvent(ctx, domain.ChainEvent{
			TxHash:          txHashes[index],
			From:            wallet,
			To:              treasury,
			Token:           token,
			AmountMicroUSDC: intent.AmountMicroUSDC,
			BlockNumber:     100,
			BlockHash:       "0xblock",
			Confirmations:   12,
		})
		if err != nil {
			t.Fatalf("confirm %d: %v", index, err)
		}
		if result.Registration == nil {
			t.Fatalf("registration %d nil", index)
		}
	}

	if _, err := p.pool.Exec(ctx, `
		UPDATE tournaments SET status = 'live', starts_at = $2 WHERE id = $1`,
		tournamentID, now.Add(-time.Hour),
	); err != nil {
		t.Fatal(err)
	}

	payouts, err := p.SettleTournament(ctx, tournamentID, []domain.SettlementWinner{
		{Place: 1, Wallet: wallets[0]},
		{Place: 2, Wallet: wallets[1]},
		{Place: 3, Wallet: wallets[2]},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(payouts) != 3 {
		t.Fatalf("payouts = %d", len(payouts))
	}
	if payouts[0].AmountMicroUSDC != 12_000_000 ||
		payouts[1].AmountMicroUSDC != 7_200_000 ||
		payouts[2].AmountMicroUSDC != 4_800_000 {
		t.Fatalf("payouts = %+v", payouts)
	}

	sent, err := p.MarkPayoutSent(ctx, payouts[0].ID,
		"0x"+strings.Repeat("1", 64))
	if err != nil {
		t.Fatal(err)
	}
	if sent.Status != domain.PayoutSent {
		t.Fatalf("status = %s", sent.Status)
	}
	listed, err := p.ListPayouts(ctx, tournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(listed) != 3 {
		t.Fatalf("listed = %d", len(listed))
	}
}
