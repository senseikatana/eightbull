package store

import (
	"context"
	"errors"
	"testing"
)

func TestWALScanLifecycle(t *testing.T) {
	t.Parallel()

	ctx := context.Background()
	m := NewMemory(nil)

	first, err := m.BeginScan(ctx, 1, 10)
	if err != nil {
		t.Fatal(err)
	}
	second, err := m.BeginScan(ctx, 11, 20)
	if err != nil {
		t.Fatal(err)
	}

	pending, err := m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 2 || pending[0].ID != first || pending[1].ID != second {
		t.Fatalf("pending = %+v, want ids %d y %d", pending, first, second)
	}

	if err := m.CompleteScan(ctx, first); err != nil {
		t.Fatal(err)
	}
	pending, err = m.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 1 || pending[0].ID != second || pending[0].FromBlock != 11 || pending[0].ToBlock != 20 {
		t.Fatalf("pending tras completar = %+v", pending)
	}

	if err := m.CompleteScan(ctx, 999); !errors.Is(err, ErrNotFound) {
		t.Fatalf("completar un id inexistente: err = %v, want ErrNotFound", err)
	}
}

func TestWALRejectsInvertedRange(t *testing.T) {
	t.Parallel()

	if _, err := NewMemory(nil).BeginScan(context.Background(), 20, 10); !errors.Is(err, ErrInvalid) {
		t.Fatalf("err = %v, want ErrInvalid", err)
	}
}
