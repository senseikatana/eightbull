package store

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

const (
	testTreasury = "0x00000000000000000000000000000000000000aa"
	testToken    = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
	testWalletA  = "0x00000000000000000000000000000000000000a1"
	testWalletB  = "0x00000000000000000000000000000000000000b2"
	testWalletC  = "0x00000000000000000000000000000000000000c3"
)

func newTestStore(t *testing.T) (*Memory, time.Time) {
	t.Helper()
	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	tournament := domain.Tournament{
		ID:                "11111111-1111-4111-8111-111111111111",
		Slug:              "test-cup",
		Name:              "Test Cup",
		Game:              domain.GameEightBall,
		EntryFeeMicroUSDC: 10_000_000,
		CardPriceCents:    1000,
		MaxPlayers:        2,
		Status:            domain.TournamentOpen,
		StartsAt:          now.Add(48 * time.Hour),
		CreatedAt:         now.Add(-24 * time.Hour),
	}
	m := NewMemory([]domain.Tournament{tournament})
	m.SetClock(func() time.Time { return now })
	return m, now
}

func confirm(t *testing.T, m *Memory, txHash, wallet string, amount int64) domain.Confirmation {
	t.Helper()
	result, err := m.ConfirmEvent(context.Background(), domain.ChainEvent{
		TxHash:          txHash,
		From:            wallet,
		To:              testTreasury,
		Token:           testToken,
		AmountMicroUSDC: amount,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
	})
	if err != nil {
		t.Fatalf("ConfirmEvent() error = %v", err)
	}
	return result
}

func TestIdempotency(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}

	first := confirm(t, m, "0xaaa", testWalletA, intent.AmountMicroUSDC)
	if !first.Inserted || first.Registration == nil {
		t.Fatalf("primer evento debe insertar e inscribir: %+v", first)
	}
	second := confirm(t, m, "0xaaa", testWalletA, intent.AmountMicroUSDC)
	if second.Inserted {
		t.Fatal("el segundo evento con el mismo tx_hash no debe insertarse")
	}

	bracket, err := m.ListBracket(context.Background(), intent.TournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d, want 1", len(bracket))
	}
	escrow, err := m.Escrow(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if escrow.AvailableMicroUSDC != intent.AmountMicroUSDC {
		t.Fatalf("escrow = %d", escrow.AvailableMicroUSDC)
	}
}

func TestPaymentIntentMatchesExactAmount(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intentA, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	intentB, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletB,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if intentA.AmountMicroUSDC != 10_000_001 {
		t.Fatalf("intent A = %d", intentA.AmountMicroUSDC)
	}
	if intentB.AmountMicroUSDC != 10_000_001 {
		t.Fatalf("intent B = %d", intentB.AmountMicroUSDC)
	}

	// Un importe redondo no coincide con el intent exacto.
	wrong := confirm(t, m, "0xbbb", testWalletB, 10_000_000)
	if wrong.Registration != nil {
		t.Fatal("un importe distinto no debe inscribir")
	}
	if lenMust(t, m, intentA.TournamentID) != 0 {
		t.Fatal("el bracket no debe tener inscripciones")
	}

	// El importe exacto de B sí coincide.
	right := confirm(t, m, "0xccc", testWalletB, intentB.AmountMicroUSDC)
	if right.Registration == nil {
		t.Fatalf("el importe exacto debe inscribir: %+v", right)
	}
}

func TestTournamentCapacityReservesOpenIntents(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	_, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletB,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletC,
		Now:          now,
	})
	if !errors.Is(err, ErrTournamentFull) {
		t.Fatalf("esperaba ErrTournamentFull, got %v", err)
	}
}

func TestExpiredIntentDoesNotMatch(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
		TTL:          time.Minute,
	})
	if err != nil {
		t.Fatal(err)
	}
	m.SetClock(func() time.Time { return now.Add(45 * time.Minute) })

	result := confirm(t, m, "0xddd", testWalletA, intent.AmountMicroUSDC)
	if result.Registration != nil {
		t.Fatal("un intent expirado no debe inscribir")
	}
	if result.Event.MatchStatus != domain.MatchUnmatched {
		t.Fatalf("match status = %s", result.Event.MatchStatus)
	}
}

func TestExistingUnmatchedEventHeals(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}

	// Simula una caída después del insert del evento y antes de crear la inscripción.
	m.mu.Lock()
	m.events["0xheal"] = domain.ChainEvent{
		TxHash:          "0xheal",
		From:            testWalletA,
		To:              testTreasury,
		Token:           testToken,
		AmountMicroUSDC: intent.AmountMicroUSDC,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
		Status:          domain.EventConfirmed,
		MatchStatus:     domain.MatchUnmatched,
		CreatedAt:       now,
		ConfirmedAt:     now,
	}
	m.mu.Unlock()

	result := confirm(t, m, "0xheal", testWalletA, intent.AmountMicroUSDC)
	if result.Inserted {
		t.Fatal("el evento ya existía; no debe insertarse otra vez")
	}
	if result.Registration == nil {
		t.Fatal("el reintento debe conciliar la inscripción")
	}
	if bracket := lenMust(t, m, intent.TournamentID); bracket != 1 {
		t.Fatalf("bracket = %d, want 1", bracket)
	}
}

func TestLaterIntentDoesNotHealOldEvent(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	m.mu.Lock()
	m.events["0xold"] = domain.ChainEvent{
		TxHash:          "0xold",
		From:            testWalletA,
		To:              testTreasury,
		Token:           testToken,
		AmountMicroUSDC: 10_000_001,
		BlockNumber:     100,
		BlockHash:       "0xblock",
		Confirmations:   12,
		Status:          domain.EventConfirmed,
		MatchStatus:     domain.MatchUnmatched,
		CreatedAt:       now,
		ConfirmedAt:     now,
	}
	m.mu.Unlock()

	later := now.Add(2 * time.Hour)
	m.SetClock(func() time.Time { return later })
	_, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          later,
	})
	if err != nil {
		t.Fatal(err)
	}

	result := confirm(t, m, "0xold", testWalletA, 10_000_001)
	if result.Registration != nil {
		t.Fatal("un pago anterior no debe conciliarse con un intent creado después")
	}
}

func TestDuplicateRegistrationRejected(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	first := confirm(t, m, "0xeee", testWalletA, intent.AmountMicroUSDC)
	if first.Registration == nil {
		t.Fatal("primera inscripción esperada")
	}

	// Forzamos un segundo intent para la misma wallet saltándonos la API: el store debe
	// rechazar la inscripción duplicada en la transacción de confirmación.
	secondIntent := domain.PaymentIntent{
		ID:              "99999999-9999-4999-8999-999999999999",
		TournamentID:    intent.TournamentID,
		Wallet:          testWalletA,
		AmountMicroUSDC: intent.AmountMicroUSDC + 1,
		Status:          domain.IntentOpen,
		CreatedAt:       now,
		ExpiresAt:       now.Add(time.Hour),
	}
	m.mu.Lock()
	m.intents[secondIntent.ID] = secondIntent
	m.mu.Unlock()

	result := confirm(t, m, "0xfff", testWalletA, secondIntent.AmountMicroUSDC)
	if result.Registration != nil {
		t.Fatal("no debe inscribir dos veces a la misma wallet")
	}
	if result.Reason != "wallet is already registered" {
		t.Fatalf("reason = %q", result.Reason)
	}
}

func TestOpenIntentLimitPerWallet(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	tournaments := make([]domain.Tournament, 0, MaxOpenIntentsPerWallet+1)
	for i := 0; i < MaxOpenIntentsPerWallet+1; i++ {
		tournaments = append(tournaments, domain.Tournament{
			ID:                fmt.Sprintf("aaaaaaaa-aaaa-4aaa-8aaa-%012d", i),
			Slug:              fmt.Sprintf("cup-%d", i),
			Name:              fmt.Sprintf("Cup %d", i),
			Game:              domain.GameEightBall,
			EntryFeeMicroUSDC: 10_000_000,
			MaxPlayers:        8,
			Status:            domain.TournamentOpen,
			StartsAt:          now.Add(24 * time.Hour),
			CreatedAt:         now.Add(-time.Hour),
		})
	}
	m := NewMemory(tournaments)
	m.SetClock(func() time.Time { return now })

	for i := 0; i < MaxOpenIntentsPerWallet; i++ {
		if _, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
			TournamentID: tournaments[i].ID,
			Wallet:       testWalletA,
			Now:          now,
		}); err != nil {
			t.Fatalf("intent %d: %v", i, err)
		}
	}
	_, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		TournamentID: tournaments[MaxOpenIntentsPerWallet].ID,
		Wallet:       testWalletA,
		Now:          now,
	})
	if !errors.Is(err, ErrTooManyOpenIntents) {
		t.Fatalf("esperaba ErrTooManyOpenIntents, got %v", err)
	}
}

func TestSubscriptionPayment(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		Kind:     domain.PaymentIntentSubscription,
		PlanCode: "supporter",
		Wallet:   testWalletA,
		Now:      now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if intent.Kind != domain.PaymentIntentSubscription {
		t.Fatalf("kind = %s", intent.Kind)
	}
	if intent.AmountMicroUSDC != 5_000_001 {
		t.Fatalf("amount = %d", intent.AmountMicroUSDC)
	}

	result := confirm(t, m, "0xsub", testWalletA, intent.AmountMicroUSDC)
	if !result.Inserted || result.Subscription == nil {
		t.Fatalf("subscription no confirmada: %+v", result)
	}
	if result.Subscription.Tier != "supporter" {
		t.Fatalf("tier = %s", result.Subscription.Tier)
	}

	subscription, err := m.GetSubscription(context.Background(), testWalletA)
	if err != nil {
		t.Fatal(err)
	}
	if !subscription.ValidUntil.After(now.Add(29 * 24 * time.Hour)) {
		t.Fatalf("validUntil = %s", subscription.ValidUntil)
	}

	again := confirm(t, m, "0xsub", testWalletA, intent.AmountMicroUSDC)
	if again.Inserted {
		t.Fatal("el mismo tx_hash no debe insertarse dos veces")
	}
}

func TestSubscriptionRenewalExtendsValidity(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	first, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		Kind:     domain.PaymentIntentSubscription,
		PlanCode: "club",
		Wallet:   testWalletA,
		Now:      now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result := confirm(t, m, "0xsub1", testWalletA, first.AmountMicroUSDC); result.Subscription == nil {
		t.Fatal("primera suscripción no confirmada")
	}
	original, err := m.GetSubscription(context.Background(), testWalletA)
	if err != nil {
		t.Fatal(err)
	}

	later := now.Add(time.Hour)
	m.SetClock(func() time.Time { return later })
	second, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
		Kind:     domain.PaymentIntentSubscription,
		PlanCode: "club",
		Wallet:   testWalletA,
		Now:      later,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result := confirm(t, m, "0xsub2", testWalletA, second.AmountMicroUSDC); result.Subscription == nil {
		t.Fatal("renovación no confirmada")
	}
	renewed, err := m.GetSubscription(context.Background(), testWalletA)
	if err != nil {
		t.Fatal(err)
	}
	if !renewed.ValidUntil.After(original.ValidUntil) {
		t.Fatalf("validUntil no se extendió: %s -> %s", original.ValidUntil, renewed.ValidUntil)
	}
}

func TestFiatTournamentPayment(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	payment, err := m.CreateFiatPayment(context.Background(), CreateFiatPaymentParams{
		Kind:         domain.FiatTournament,
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWalletA,
		Currency:     "eur",
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if payment.AmountCents != 1000 || payment.Status != domain.FiatPending {
		t.Fatalf("payment = %+v", payment)
	}

	if _, err := m.UpdateFiatCheckout(context.Background(), UpdateFiatCheckoutParams{
		ID:        payment.ID,
		SessionID: "cs_test_1",
		URL:       "https://checkout.stripe.com/test",
	}); err != nil {
		t.Fatal(err)
	}

	confirmation, err := m.ConfirmFiatPayment(context.Background(), "cs_test_1", "pi_test_1")
	if err != nil {
		t.Fatal(err)
	}
	if confirmation.Payment.Status != domain.FiatPaid {
		t.Fatalf("status = %s", confirmation.Payment.Status)
	}
	if confirmation.Registration == nil ||
		confirmation.Registration.PaymentMethod != "fiat" ||
		confirmation.Registration.FiatPaymentID == nil {
		t.Fatalf("registration = %+v", confirmation.Registration)
	}
	if bracket := lenMust(t, m, payment.TournamentID); bracket != 1 {
		t.Fatalf("bracket = %d", bracket)
	}

	again, err := m.ConfirmFiatPayment(context.Background(), "cs_test_1", "pi_test_1")
	if err != nil {
		t.Fatal(err)
	}
	if again.Payment.Status != domain.FiatPaid {
		t.Fatalf("status = %s", again.Payment.Status)
	}
	if bracket := lenMust(t, m, payment.TournamentID); bracket != 1 {
		t.Fatalf("bracket = %d", bracket)
	}
}

func TestFiatSubscriptionPayment(t *testing.T) {
	t.Parallel()

	m, now := newTestStore(t)
	payment, err := m.CreateFiatPayment(context.Background(), CreateFiatPaymentParams{
		Kind:     domain.FiatSubscription,
		PlanCode: "supporter",
		Wallet:   testWalletA,
		Currency: "eur",
		Now:      now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if payment.AmountCents != 500 {
		t.Fatalf("amount = %d", payment.AmountCents)
	}
	if _, err := m.UpdateFiatCheckout(context.Background(), UpdateFiatCheckoutParams{
		ID:        payment.ID,
		SessionID: "cs_sub_1",
		URL:       "https://checkout.stripe.com/sub",
	}); err != nil {
		t.Fatal(err)
	}
	confirmation, err := m.ConfirmFiatPayment(context.Background(), "cs_sub_1", "pi_sub_1")
	if err != nil {
		t.Fatal(err)
	}
	if confirmation.Subscription == nil ||
		confirmation.Subscription.PaymentMethod != "fiat" ||
		confirmation.Subscription.FiatPaymentID == nil {
		t.Fatalf("subscription = %+v", confirmation.Subscription)
	}
	if confirmation.Subscription.Tier != "supporter" {
		t.Fatalf("tier = %s", confirmation.Subscription.Tier)
	}
}

func TestSettleTournament(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	tournament := domain.Tournament{
		ID:                "11111111-1111-4111-8111-111111111111",
		Slug:              "settle-cup",
		Name:              "Settle Cup",
		Game:              domain.GameEightBall,
		EntryFeeMicroUSDC: 10_000_000,
		MaxPlayers:        8,
		Status:            domain.TournamentOpen,
		StartsAt:          now.Add(48 * time.Hour),
	}
	m := NewMemory([]domain.Tournament{tournament})
	m.SetClock(func() time.Time { return now })

	players := []string{testWalletA, testWalletB}
	for index, wallet := range players {
		intent, err := m.CreatePaymentIntent(context.Background(), CreatePaymentIntentParams{
			TournamentID: tournament.ID,
			Wallet:       wallet,
			Now:          now,
		})
		if err != nil {
			t.Fatal(err)
		}
		result := confirm(t, m, "0xsettle"+string(rune('a'+index)), wallet, intent.AmountMicroUSDC)
		if result.Registration == nil {
			t.Fatalf("inscripción %d no creada", index)
		}
	}

	payouts, err := m.SettleTournament(context.Background(), tournament.ID, []domain.SettlementWinner{
		{Place: 1, Wallet: testWalletA},
		{Place: 2, Wallet: testWalletB},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(payouts) != 2 {
		t.Fatalf("payouts = %d", len(payouts))
	}
	if payouts[0].AmountMicroUSDC != 8_000_000 || payouts[1].AmountMicroUSDC != 4_800_000 {
		t.Fatalf("payouts = %+v", payouts)
	}
	escrow, err := m.Escrow(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if escrow.PendingMicroUSDC != 12_800_000 {
		t.Fatalf("pending = %d", escrow.PendingMicroUSDC)
	}
	if _, err := m.SettleTournament(context.Background(), tournament.ID, []domain.SettlementWinner{
		{Place: 1, Wallet: testWalletC},
	}); !errors.Is(err, ErrWinnerNotRegistered) {
		t.Fatalf("esperaba ErrWinnerNotRegistered, got %v", err)
	}
}

func lenMust(t *testing.T, m *Memory, tournamentID string) int {
	t.Helper()
	bracket, err := m.ListBracket(context.Background(), tournamentID)
	if err != nil {
		t.Fatal(err)
	}
	return len(bracket)
}
