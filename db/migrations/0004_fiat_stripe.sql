-- Stripe Checkout (tarjeta) y conciliación fiat con inscripciones/suscripciones.

ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS card_price_cents BIGINT;

UPDATE tournaments
SET card_price_cents = GREATEST(50, ROUND(entry_fee_micro_usdc::numeric / 10000))
WHERE card_price_cents IS NULL;

ALTER TABLE tournaments
    DROP CONSTRAINT IF EXISTS tournaments_card_price_check;

ALTER TABLE tournaments
    ADD CONSTRAINT tournaments_card_price_check
    CHECK (card_price_cents IS NULL OR card_price_cents > 0);

ALTER TABLE subscription_plans
    ADD COLUMN IF NOT EXISTS price_cents BIGINT;

UPDATE subscription_plans
SET price_cents = GREATEST(50, ROUND(price_micro_usdc::numeric / 10000))
WHERE price_cents IS NULL;

ALTER TABLE subscription_plans
    DROP CONSTRAINT IF EXISTS subscription_plans_price_cents_check;

ALTER TABLE subscription_plans
    ADD CONSTRAINT subscription_plans_price_cents_check
    CHECK (price_cents IS NULL OR price_cents > 0);

CREATE TABLE IF NOT EXISTS fiat_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe')),
    kind TEXT NOT NULL CHECK (kind IN ('tournament', 'subscription')),
    tournament_id UUID REFERENCES tournaments (id) ON DELETE RESTRICT,
    plan_code TEXT REFERENCES subscription_plans (code) ON DELETE RESTRICT,
    wallet TEXT NOT NULL,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    currency TEXT NOT NULL CHECK (char_length(currency) = 3),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'refund_pending', 'refunded', 'disputed')),
    provider_session_id TEXT UNIQUE,
    provider_payment_intent_id TEXT UNIQUE,
    checkout_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    CHECK (
        (kind = 'tournament' AND tournament_id IS NOT NULL AND plan_code IS NULL)
        OR
        (kind = 'subscription' AND tournament_id IS NULL AND plan_code IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS fiat_payments_wallet_status_idx
    ON fiat_payments (wallet, status, created_at DESC);

CREATE INDEX IF NOT EXISTS fiat_payments_tournament_status_idx
    ON fiat_payments (tournament_id, status) WHERE tournament_id IS NOT NULL;

ALTER TABLE registrations
    ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'crypto';

ALTER TABLE registrations
    ADD COLUMN IF NOT EXISTS fiat_payment_id UUID REFERENCES fiat_payments (id) ON DELETE RESTRICT;

ALTER TABLE registrations
    ALTER COLUMN tx_hash DROP NOT NULL;

ALTER TABLE registrations
    DROP CONSTRAINT IF EXISTS registrations_payment_ref_check;

ALTER TABLE registrations
    ADD CONSTRAINT registrations_payment_ref_check
    CHECK (
        (payment_method = 'crypto' AND tx_hash IS NOT NULL AND fiat_payment_id IS NULL)
        OR
        (payment_method = 'fiat' AND tx_hash IS NULL AND fiat_payment_id IS NOT NULL)
    );

CREATE UNIQUE INDEX IF NOT EXISTS registrations_fiat_payment_unique
    ON registrations (fiat_payment_id)
    WHERE fiat_payment_id IS NOT NULL;

ALTER TABLE wallet_subscriptions
    ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'crypto';

ALTER TABLE wallet_subscriptions
    ADD COLUMN IF NOT EXISTS fiat_payment_id UUID REFERENCES fiat_payments (id) ON DELETE RESTRICT;

ALTER TABLE wallet_subscriptions
    ALTER COLUMN tx_hash DROP NOT NULL;

ALTER TABLE wallet_subscriptions
    DROP CONSTRAINT IF EXISTS wallet_subscriptions_payment_ref_check;

ALTER TABLE wallet_subscriptions
    ADD CONSTRAINT wallet_subscriptions_payment_ref_check
    CHECK (
        (payment_method = 'crypto' AND tx_hash IS NOT NULL AND fiat_payment_id IS NULL)
        OR
        (payment_method = 'fiat' AND tx_hash IS NULL AND fiat_payment_id IS NOT NULL)
    );

CREATE UNIQUE INDEX IF NOT EXISTS wallet_subscriptions_fiat_payment_unique
    ON wallet_subscriptions (fiat_payment_id)
    WHERE fiat_payment_id IS NOT NULL;
