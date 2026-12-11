package indexer

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/rpc"
	"github.com/senseikatana/eightbull/internal/store"
)

const (
	testToken    = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
	testTreasury = "0x00000000000000000000000000000000000000aa"
	testWallet   = "0x00000000000000000000000000000000000000a1"
)

type fakeSource struct {
	head  uint64
	logs  []rpc.Transfer
	calls []blockRange
}

type blockRange struct {
	from uint64
	to   uint64
}

func (f *fakeSource) Head(context.Context) (uint64, error) { return f.head, nil }

func (f *fakeSource) GetLogs(_ context.Context, fromBlock, toBlock uint64, _, _ string) ([]rpc.Transfer, error) {
	f.calls = append(f.calls, blockRange{from: fromBlock, to: toBlock})
	out := make([]rpc.Transfer, 0)
	for _, log := range f.logs {
		if log.BlockNumber >= fromBlock && log.BlockNumber <= toBlock {
			out = append(out, log)
		}
	}
	return out, nil
}

func newRunner(t *testing.T, source *fakeSource) (*Runner, *store.Memory, time.Time) {
	t.Helper()
	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	m := store.NewMemory([]domain.Tournament{{
		ID:                "11111111-1111-4111-8111-111111111111",
		Slug:              "test",
		Name:              "Test",
		Game:              domain.GameEightBall,
		EntryFeeMicroUSDC: 10_000_000,
		MaxPlayers:        8,
		Status:            domain.TournamentOpen,
		StartsAt:          now.Add(time.Hour),
	}})
	m.SetClock(func() time.Time { return now })

	runner := &Runner{
		Store:                 m,
		Source:                source,
		Token:                 testToken,
		Treasury:              testTreasury,
		RequiredConfirmations: 12,
		PollInterval:          time.Second,
		MaxBlockRange:         10,
		Logger:                slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	return runner, m, now
}

func createIntent(t *testing.T, m *store.Memory, now time.Time) domain.PaymentIntent {
	t.Helper()
	intent, err := m.CreatePaymentIntent(context.Background(), store.CreatePaymentIntentParams{
		TournamentID: "11111111-1111-4111-8111-111111111111",
		Wallet:       testWallet,
		Now:          now,
	})
	if err != nil {
		t.Fatal(err)
	}
	return intent
}

func transfer(block uint64, txHash string, amount int64) rpc.Transfer {
	return rpc.Transfer{
		TxHash:          txHash,
		LogIndex:        0,
		From:            testWallet,
		To:              testTreasury,
		Token:           testToken,
		AmountMicroUSDC: amount,
		BlockNumber:     block,
		BlockHash:       "0xblock",
	}
}

func TestIdempotency(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	source := &fakeSource{head: 100}
	runner, m, _ := newRunner(t, source)
	intent := createIntent(t, m, now)
	source.logs = []rpc.Transfer{transfer(89, "0xaaa", intent.AmountMicroUSDC)}

	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}
	callsAfterFirst := len(source.calls)
	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}

	bracket, err := m.ListBracket(context.Background(), intent.TournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d, want 1", len(bracket))
	}
	if len(source.calls) != callsAfterFirst {
		t.Fatalf("GetLogs calls = %d, want %d (el cursor evita relecturas)",
			len(source.calls), callsAfterFirst)
	}
}

func TestWaitsForConfirmations(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	source := &fakeSource{head: 99}
	runner, m, _ := newRunner(t, source)
	intent := createIntent(t, m, now)
	source.logs = []rpc.Transfer{transfer(89, "0xaaa", intent.AmountMicroUSDC)}

	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := m.GetEvent(context.Background(), "0xaaa"); err == nil {
		t.Fatal("el evento no debe confirmarse con 11 confirmaciones")
	}

	source.head = 100
	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := m.GetEvent(context.Background(), "0xaaa"); err != nil {
		t.Fatalf("el evento debe confirmarse con 12 confirmaciones: %v", err)
	}
}

func TestCursorAdvancesWithoutLogs(t *testing.T) {
	t.Parallel()

	source := &fakeSource{head: 100}
	runner, m, _ := newRunner(t, source)
	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}
	cursor, err := m.GetCursor(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if cursor != 89 {
		t.Fatalf("cursor = %d, want 89", cursor)
	}
}

func TestChunksBlockRange(t *testing.T) {
	t.Parallel()

	source := &fakeSource{head: 112}
	runner, _, _ := newRunner(t, source)
	runner.StartBlock = 1
	if err := runner.Sync(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(source.calls) < 2 {
		t.Fatalf("llamadas = %d, want >= 2", len(source.calls))
	}
	for _, call := range source.calls {
		if call.to-call.from+1 > 10 {
			t.Fatalf("rango demasiado grande: %+v", call)
		}
	}
}
