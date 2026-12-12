-- WAL del indexer: intenciones de escaneo de rangos persistidas antes de consultar el RPC.
-- Tras un fallo, las intenciones pending se reejecutan; ConfirmEvent es idempotente por tx_hash.

CREATE TABLE IF NOT EXISTS indexer_wal (
    id BIGSERIAL PRIMARY KEY,
    from_block BIGINT NOT NULL CHECK (from_block >= 0),
    to_block BIGINT NOT NULL CHECK (to_block >= from_block),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS indexer_wal_pending_idx
    ON indexer_wal (id) WHERE status = 'pending';
