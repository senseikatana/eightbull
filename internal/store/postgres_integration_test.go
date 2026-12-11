package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

// TestPostgresIdempotencyIntegration valida el camino real de SQL.
// Se salta si EIGHTBULL_TEST_DATABASE_URL no está definida.
func TestPostgresIdempotencyIntegration(t *testing.T) {
	dsn := os.Getenv("EIGHTBULL_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("define EIGHTBULL_TEST_DATABASE_URL para el test de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := Migrate(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	p, err := NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()

	const (
		tournamentID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
		wallet       = "0x00000000000000000000000000000000000000a1"
		txHash       = "0xintegrationaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		token        = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
		treasury     = "0x00000000000000000000000000000000000000aa"
	)

	cleanup := func() {
		_, _ = p.pool.Exec(ctx, `DELETE FROM registrations WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM payment_intents WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM chain_events WHERE tx_hash = $1`, txHash)
		_, _ = p.pool.Exec(ctx, `DELETE FROM tournaments WHERE id = $1`, tournamentID)
	}
	cleanup()
	defer cleanup()

	now := time.Now().UTC().Truncate(time.Second)
	if _, err := p.pool.Exec(ctx, `
		INSERT INTO tournaments (id, slug, name, game, entry_fee_micro_usdc, max_players, status, starts_at)
		VALUES ($1, $2, $3, 'eight_ball', 10000000, 8, 'open', $4)`,
		tournamentID, "integration-cup", "Integration Cup", now.Add(time.Hour),
	); err != nil {
		t.Fatal(err)
	}

	intent, err := p.CreatePaymentIntent(ctx, CreatePaymentIntentParams{
		TournamentID: tournamentID,
		Wallet:       wallet,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if intent.AmountMicroUSDC < 10_000_001 || intent.AmountMicroUSDC > 10_000_999 {
		t.Fatalf("amount = %d", intent.AmountMicroUSDC)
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
	first, err := p.ConfirmEvent(ctx, event)
	if err != nil {
		t.Fatal(err)
	}
	if !first.Inserted || first.Registration == nil {
		t.Fatalf("first = %+v", first)
	}
	second, err := p.ConfirmEvent(ctx, event)
	if err != nil {
		t.Fatal(err)
	}
	if second.Inserted {
		t.Fatal("el segundo ConfirmEvent no debe insertar")
	}

	bracket, err := p.ListBracket(ctx, tournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d", len(bracket))
	}

	stored, err := p.GetEvent(ctx, txHash)
	if err != nil {
		t.Fatal(err)
	}
	if stored.MatchStatus != domain.MatchMatched || stored.IntentID == nil {
		t.Fatalf("stored = %+v", stored)
	}

	intentAfter, err := p.GetPaymentIntent(ctx, intent.ID)
	if err != nil {
		t.Fatal(err)
	}
	if intentAfter.Status != domain.IntentMatched {
		t.Fatalf("intent status = %s", intentAfter.Status)
	}

	escrow, err := p.Escrow(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if escrow.AvailableMicroUSDC < intent.AmountMicroUSDC {
		t.Fatalf("escrow = %d", escrow.AvailableMicroUSDC)
	}
}

func TestPostgresHealsUnmatchedEvent(t *testing.T) {
	dsn := os.Getenv("EIGHTBULL_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("define EIGHTBULL_TEST_DATABASE_URL para el test de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := Migrate(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	p, err := NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()

	const (
		tournamentID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
		wallet       = "0x00000000000000000000000000000000000000b2"
		txHash       = "0xintegrationbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
		token        = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
		treasury     = "0x00000000000000000000000000000000000000aa"
	)

	cleanup := func() {
		_, _ = p.pool.Exec(ctx, `DELETE FROM registrations WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM payment_intents WHERE tournament_id = $1`, tournamentID)
		_, _ = p.pool.Exec(ctx, `DELETE FROM chain_events WHERE tx_hash = $1`, txHash)
		_, _ = p.pool.Exec(ctx, `DELETE FROM tournaments WHERE id = $1`, tournamentID)
	}
	cleanup()
	defer cleanup()

	now := time.Now().UTC().Truncate(time.Second)
	if _, err := p.pool.Exec(ctx, `
		INSERT INTO tournaments (id, slug, name, game, entry_fee_micro_usdc, max_players, status, starts_at)
		VALUES ($1, $2, $3, 'eight_ball', 10000000, 8, 'open', $4)`,
		tournamentID, "integration-heal", "Integration Heal", now.Add(time.Hour),
	); err != nil {
		t.Fatal(err)
	}

	intent, err := p.CreatePaymentIntent(ctx, CreatePaymentIntentParams{
		TournamentID: tournamentID,
		Wallet:       wallet,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}

	// Inserta el evento como si el proceso hubiera caído antes de conciliarlo.
	if _, err := p.pool.Exec(ctx, `
		INSERT INTO chain_events
			(tx_hash, from_address, to_address, token_address, amount_micro_usdc,
			 block_number, block_hash, confirmations, status, match_status, created_at, confirmed_at)
		VALUES ($1, $2, $3, $4, $5, 100, '0xblock', 12, 'confirmed', 'unmatched', $6, $6)`,
		txHash, wallet, treasury, token, intent.AmountMicroUSDC, now,
	); err != nil {
		t.Fatal(err)
	}

	result, err := p.ConfirmEvent(ctx, domain.ChainEvent{
		TxHash:          txHash,
		From:            wallet,
		To:              treasury,
		Token:           token,
		AmountMicroUSDC: intent.AmountMicroUSDC,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.Inserted {
		t.Fatal("el evento existente no debe insertarse de nuevo")
	}
	if result.Registration == nil {
		t.Fatal("el reintento debe crear la inscripción")
	}
	bracket, err := p.ListBracket(ctx, tournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d", len(bracket))
	}
}
