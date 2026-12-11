-- Índices de consultas frecuentes del MVP.
CREATE INDEX IF NOT EXISTS payment_intents_wallet_status_idx
    ON payment_intents (wallet, status, expires_at);

CREATE INDEX IF NOT EXISTS payment_intents_tournament_status_idx
    ON payment_intents (tournament_id, status, expires_at);

CREATE INDEX IF NOT EXISTS chain_events_created_idx
    ON chain_events (created_at);
