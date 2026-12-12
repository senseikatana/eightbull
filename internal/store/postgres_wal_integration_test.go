package store

import (
	"context"
	"os"
	"testing"
	"time"
)

// TestPostgresWALIntegration valida la tabla indexer_wal con SQL real.
// Se salta si EIGHTBULL_TEST_DATABASE_URL no está definida.
func TestPostgresWALIntegration(t *testing.T) {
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

	const from, to = 9_000_000_001, 9_000_000_010
	id, err := p.BeginScan(ctx, from, to)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = p.pool.Exec(context.Background(), `DELETE FROM indexer_wal WHERE id = $1`, int64(id))
	})

	pending, err := p.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !containsScan(pending, ScanIntent{ID: id, FromBlock: from, ToBlock: to}) {
		t.Fatalf("la intención %d no aparece como pending", id)
	}

	if err := p.CompleteScan(ctx, id); err != nil {
		t.Fatal(err)
	}
	pending, err = p.PendingScans(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if containsScan(pending, ScanIntent{ID: id, FromBlock: from, ToBlock: to}) {
		t.Fatalf("la intención %d sigue pending tras completarla", id)
	}

	if _, err := p.BeginScan(ctx, to, from); err == nil {
		t.Fatal("un rango invertido debe rechazarse")
	}
	if err := p.CompleteScan(ctx, 1<<62); err != ErrNotFound {
		t.Fatalf("completar un id inexistente: err = %v, want ErrNotFound", err)
	}
}

func containsScan(scans []ScanIntent, want ScanIntent) bool {
	for _, scan := range scans {
		if scan == want {
			return true
		}
	}
	return false
}
