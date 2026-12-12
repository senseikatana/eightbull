package indexer

import (
	"context"
	"errors"
	"fmt"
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
	head      uint64
	logs      []rpc.Transfer
	calls     []blockRange
	verifyErr map[string]error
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

// VerifyTransfer simula el receipt on-chain: devuelve el log si no hay error configurado.
func (f *fakeSource) VerifyTransfer(_ context.Context, txHash, _, _ string) (rpc.Transfer, error) {
	if err := f.verifyErr[txHash]; err != nil {
		return rpc.Transfer{}, err
	}
	for _, log := range f.logs {
		if log.TxHash == txHash {
			return log, nil
		}
	}
	return rpc.Transfer{}, fmt.Errorf("%w: sin receipt", rpc.ErrRejected)
}

// cursorFailStore falla una vez al avanzar el cursor, después de que el evento ya se aplicó.
type cursorFailStore struct {
	*store.Memory
	failNext bool
}

func (s *cursorFailStore) SetCursor(ctx context.Context, block uint64) error {
	if s.failNext {
		s.failNext = false
		return errors.New("disk full")
	}
	return s.Memory.SetCursor(ctx, block)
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

func TestWALRecoversAfterCursorFailure(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	source := &fakeSource{head: 100}
	runner, m, _ := newRunner(t, source)
	intent := createIntent(t, m, now)
	source.logs = []rpc.Transfer{transfer(89, "0xaaa", intent.AmountMicroUSDC)}
	failing := &cursorFailStore{Memory: m, failNext: true}
	runner.Store = failing
	runner.MaxBlockRange = 1_000
	ctx := context.Background()

	if err := runner.Sync(ctx); err == nil {
		t.Fatal("Sync debe fallar cuando el cursor no se puede avanzar")
	}
	pending, err := m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 1 {
		t.Fatalf("pending = %d, want 1 (el rango debe quedar en el WAL)", len(pending))
	}
	if _, err := m.GetEvent(ctx, "0xaaa"); err != nil {
		t.Fatalf("el evento ya aplicado debe persistir: %v", err)
	}

	if err := runner.Sync(ctx); err != nil {
		t.Fatal(err)
	}
	pending, err = m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 0 {
		t.Fatalf("pending = %d tras recuperar, want 0", len(pending))
	}
	cursor, err := m.GetCursor(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if cursor != 89 {
		t.Fatalf("cursor = %d, want 89", cursor)
	}
	bracket, err := m.ListBracket(ctx, intent.TournamentID)
	if err != nil {
		t.Fatal(err)
	}
	if len(bracket) != 1 {
		t.Fatalf("bracket = %d, want 1 (la reejecución no duplica inscripciones)", len(bracket))
	}
}

func TestWALPendingScanWaitsForConfirmations(t *testing.T) {
	t.Parallel()

	source := &fakeSource{head: 100}
	runner, m, _ := newRunner(t, source)
	ctx := context.Background()
	if _, err := m.BeginScan(ctx, 1, 95); err != nil {
		t.Fatal(err)
	}

	if err := runner.Sync(ctx); err != nil {
		t.Fatal(err)
	}
	if len(source.calls) != 0 {
		t.Fatalf("GetLogs calls = %d, want 0 mientras el rango pendiente no es seguro", len(source.calls))
	}

	source.head = 106
	if err := runner.Sync(ctx); err != nil {
		t.Fatal(err)
	}
	if len(source.calls) == 0 || source.calls[0] != (blockRange{from: 1, to: 10}) {
		t.Fatalf("primer rango = %+v, want {1 10}: el pendiente debe reejecutarse antes del avance", source.calls)
	}
	pending, err := m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 0 {
		t.Fatalf("pending = %d, want 0", len(pending))
	}
}

func TestRejectedTransferIsSkipped(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	source := &fakeSource{
		head:      100,
		verifyErr: map[string]error{"0xaaa": fmt.Errorf("%w: revertida", rpc.ErrRejected)},
	}
	runner, m, _ := newRunner(t, source)
	intent := createIntent(t, m, now)
	source.logs = []rpc.Transfer{transfer(89, "0xaaa", intent.AmountMicroUSDC)}
	ctx := context.Background()

	if err := runner.Sync(ctx); err != nil {
		t.Fatalf("un rechazo definitivo no debe detener el indexer: %v", err)
	}
	if _, err := m.GetEvent(ctx, "0xaaa"); err == nil {
		t.Fatal("el pago rechazado por verificación no debe persistirse")
	}
	cursor, err := m.GetCursor(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if cursor != 89 {
		t.Fatalf("cursor = %d, want 89", cursor)
	}
}

func TestTransientVerifyErrorKeepsScanPending(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 11, 12, 0, 0, 0, time.UTC)
	source := &fakeSource{
		head:      100,
		verifyErr: map[string]error{"0xaaa": errors.New("timeout")},
	}
	runner, m, _ := newRunner(t, source)
	intent := createIntent(t, m, now)
	source.logs = []rpc.Transfer{transfer(89, "0xaaa", intent.AmountMicroUSDC)}
	ctx := context.Background()

	if err := runner.Sync(ctx); err == nil {
		t.Fatal("un error transitorio debe abortar el rango")
	}
	cursor, err := m.GetCursor(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if cursor != 80 {
		t.Fatalf("cursor = %d, want 80: los rangos anteriores al fallido sí se completaron", cursor)
	}
	pending, err := m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 1 {
		t.Fatalf("pending = %d, want 1", len(pending))
	}

	delete(source.verifyErr, "0xaaa")
	if err := runner.Sync(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := m.GetEvent(ctx, "0xaaa"); err != nil {
		t.Fatalf("el evento debe confirmarse tras el reintento: %v", err)
	}
}
