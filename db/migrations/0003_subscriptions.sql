-- Suscripciones voluntarias sobre el mismo payment_intent y ledger verificado.

CREATE TABLE IF NOT EXISTS subscription_plans (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_micro_usdc BIGINT NOT NULL CHECK (price_micro_usdc > 0),
    period_days INTEGER NOT NULL CHECK (period_days > 0),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_plans (code, name, description, price_micro_usdc, period_days, active)
VALUES
    ('supporter', 'Supporter',
     'Apoya eightbull y participa en el ranking mensual de la comunidad.',
     5000000, 30, true),
    ('club', 'Club',
     'Suscripción de club: torneos ilimitados, reportes y prioridad de mesa.',
     15000000, 30, true),
    ('founder', 'Founder',
     'Fondo comunitario, acceso anticipado y mención en el ranking.',
     50000000, 30, true)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE payment_intents
    ADD COLUMN IF NOT EXISTS kind TEXT;

ALTER TABLE payment_intents
    ADD COLUMN IF NOT EXISTS plan_code TEXT;

ALTER TABLE payment_intents
    ADD COLUMN IF NOT EXISTS period_days INTEGER;

UPDATE payment_intents
SET kind = 'tournament'
WHERE kind IS NULL;

ALTER TABLE payment_intents
    ALTER COLUMN kind SET DEFAULT 'tournament';

ALTER TABLE payment_intents
    ALTER COLUMN kind SET NOT NULL;

ALTER TABLE payment_intents
    ALTER COLUMN tournament_id DROP NOT NULL;

ALTER TABLE payment_intents
    DROP CONSTRAINT IF EXISTS payment_intents_kind_check;

ALTER TABLE payment_intents
    ADD CONSTRAINT payment_intents_kind_check
    CHECK (kind IN ('tournament', 'subscription'));

ALTER TABLE payment_intents
    DROP CONSTRAINT IF EXISTS payment_intents_reference_check;

ALTER TABLE payment_intents
    ADD CONSTRAINT payment_intents_reference_check
    CHECK (
        (kind = 'tournament' AND tournament_id IS NOT NULL AND plan_code IS NULL AND period_days IS NULL)
        OR
        (kind = 'subscription' AND tournament_id IS NULL AND plan_code IS NOT NULL AND period_days > 0)
    );

ALTER TABLE payment_intents
    DROP CONSTRAINT IF EXISTS payment_intents_plan_fk;

ALTER TABLE payment_intents
    ADD CONSTRAINT payment_intents_plan_fk
    FOREIGN KEY (plan_code) REFERENCES subscription_plans (code) ON DELETE RESTRICT;

DROP INDEX IF EXISTS payment_intents_open_tournament_unique;

CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_open_tournament_unique
    ON payment_intents (tournament_id, wallet)
    WHERE status = 'open' AND kind = 'tournament';

CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_open_subscription_unique
    ON payment_intents (wallet, plan_code)
    WHERE status = 'open' AND kind = 'subscription';
