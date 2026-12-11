-- eightbull MVP: eventos on-chain, torneos, payment intents y ledger de premios.

CREATE TABLE IF NOT EXISTS chain_events (
    id BIGSERIAL PRIMARY KEY,
    tx_hash TEXT NOT NULL UNIQUE,
    log_index INTEGER NOT NULL DEFAULT 0,
    from_address TEXT NOT NULL,
    to_address TEXT NOT NULL,
    token_address TEXT NOT NULL,
    amount_micro_usdc BIGINT NOT NULL CHECK (amount_micro_usdc > 0),
    block_number BIGINT NOT NULL CHECK (block_number >= 0),
    block_hash TEXT NOT NULL DEFAULT '',
    confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'orphaned')),
    match_status TEXT NOT NULL DEFAULT 'unmatched' CHECK (match_status IN ('unmatched', 'matched', 'rejected')),
    intent_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chain_events_block_number_idx ON chain_events (block_number);
CREATE INDEX IF NOT EXISTS chain_events_match_idx ON chain_events (from_address, amount_micro_usdc);

CREATE TABLE IF NOT EXISTS tournaments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    game TEXT NOT NULL CHECK (game IN ('eight_ball', 'darts_501', 'darts_cricket')),
    entry_fee_micro_usdc BIGINT NOT NULL CHECK (entry_fee_micro_usdc > 0),
    max_players INTEGER NOT NULL CHECK (max_players > 1),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'live', 'finished', 'cancelled')),
    starts_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_intents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments (id) ON DELETE RESTRICT,
    wallet TEXT NOT NULL,
    amount_micro_usdc BIGINT NOT NULL CHECK (amount_micro_usdc > 0),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'expired', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    matched_tx_hash TEXT UNIQUE REFERENCES chain_events (tx_hash) ON DELETE SET NULL,
    matched_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_open_amount_unique
    ON payment_intents (wallet, amount_micro_usdc)
    WHERE status = 'open';

CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_open_tournament_unique
    ON payment_intents (tournament_id, wallet)
    WHERE status = 'open';

CREATE INDEX IF NOT EXISTS payment_intents_match_idx
    ON payment_intents (wallet, amount_micro_usdc, status, expires_at);

CREATE TABLE IF NOT EXISTS registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments (id) ON DELETE RESTRICT,
    wallet TEXT NOT NULL,
    tx_hash TEXT NOT NULL UNIQUE REFERENCES chain_events (tx_hash) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'eliminated', 'winner')),
    seed INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tournament_id, wallet)
);

CREATE INDEX IF NOT EXISTS registrations_tournament_idx ON registrations (tournament_id, created_at);

CREATE TABLE IF NOT EXISTS wallet_subscriptions (
    wallet TEXT PRIMARY KEY,
    tier TEXT NOT NULL,
    tx_hash TEXT NOT NULL UNIQUE REFERENCES chain_events (tx_hash) ON DELETE RESTRICT,
    valid_until TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prize_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments (id) ON DELETE RESTRICT,
    place INTEGER NOT NULL CHECK (place > 0),
    wallet TEXT NOT NULL,
    amount_micro_usdc BIGINT NOT NULL CHECK (amount_micro_usdc >= 0),
    status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'sent', 'cancelled')),
    tx_hash TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    approved_at TIMESTAMPTZ,
    UNIQUE (tournament_id, place)
);

CREATE TABLE IF NOT EXISTS indexer_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE chain_events
    DROP CONSTRAINT IF EXISTS chain_events_intent_fk;

ALTER TABLE chain_events
    ADD CONSTRAINT chain_events_intent_fk
    FOREIGN KEY (intent_id) REFERENCES payment_intents (id) ON DELETE SET NULL;
