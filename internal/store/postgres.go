package store

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/ethaddr"
	"github.com/senseikatana/eightbull/internal/prizes"
)

type Postgres struct {
	pool *pgxpool.Pool
	now  func() time.Time
}

func NewPostgres(ctx context.Context, dsn string) (*Postgres, error) {
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	config.MaxConns = 10
	config.MinConns = 1

	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}
	return &Postgres{pool: pool, now: time.Now}, nil
}

func (p *Postgres) SetClock(now func() time.Time) {
	p.now = now
}

func (p *Postgres) Ping(ctx context.Context) error {
	return p.pool.Ping(ctx)
}

func (p *Postgres) Close() {
	p.pool.Close()
}

func (p *Postgres) ListTournaments(ctx context.Context) ([]domain.Tournament, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT t.id::text, t.slug, t.name, t.game, t.entry_fee_micro_usdc,
		       COALESCE(t.card_price_cents, 0), t.max_players,
		       COALESCE(r.registered, 0), t.status, t.starts_at, t.created_at
		FROM tournaments t
		LEFT JOIN (
			SELECT tournament_id, count(*) AS registered
			FROM registrations
			GROUP BY tournament_id
		) r ON r.tournament_id = t.id
		ORDER BY t.starts_at ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.Tournament, 0)
	for rows.Next() {
		tournament, err := scanTournament(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, tournament)
	}
	return out, rows.Err()
}

func (p *Postgres) GetTournament(ctx context.Context, id string) (domain.Tournament, error) {
	row := p.pool.QueryRow(ctx, `
		SELECT t.id::text, t.slug, t.name, t.game, t.entry_fee_micro_usdc,
		       COALESCE(t.card_price_cents, 0), t.max_players,
		       COALESCE(r.registered, 0), t.status, t.starts_at, t.created_at
		FROM tournaments t
		LEFT JOIN (
			SELECT tournament_id, count(*) AS registered
			FROM registrations
			GROUP BY tournament_id
		) r ON r.tournament_id = t.id
		WHERE t.id = $1`, id)

	tournament, err := scanTournament(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Tournament{}, ErrNotFound
	}
	return tournament, err
}

func (p *Postgres) ListBracket(ctx context.Context, tournamentID string) ([]domain.Registration, error) {
	var exists bool
	if err := p.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM tournaments WHERE id = $1)`, tournamentID,
	).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrNotFound
	}

	rows, err := p.pool.Query(ctx, `
		SELECT id::text, tournament_id::text, wallet, COALESCE(tx_hash, ''),
		       fiat_payment_id::text, payment_method, status, seed, created_at
		FROM registrations
		WHERE tournament_id = $1
		ORDER BY created_at ASC`, tournamentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.Registration, 0)
	for rows.Next() {
		var registration domain.Registration
		var seed *int
		var fiatPaymentID *string
		if err := rows.Scan(
			&registration.ID,
			&registration.TournamentID,
			&registration.Wallet,
			&registration.TxHash,
			&fiatPaymentID,
			&registration.PaymentMethod,
			&registration.Status,
			&seed,
			&registration.CreatedAt,
		); err != nil {
			return nil, err
		}
		registration.Seed = seed
		registration.FiatPaymentID = fiatPaymentID
		out = append(out, registration)
	}
	return out, rows.Err()
}

func (p *Postgres) CreatePaymentIntent(ctx context.Context, params CreatePaymentIntentParams) (domain.PaymentIntent, error) {
	wallet, err := ethaddr.Normalize(params.Wallet)
	if err != nil || ethaddr.IsZero(wallet) {
		return domain.PaymentIntent{}, fmt.Errorf("%w: wallet", ErrInvalid)
	}
	kind := params.Kind
	if kind == "" {
		kind = domain.PaymentIntentTournament
	}
	if kind != domain.PaymentIntentTournament && kind != domain.PaymentIntentSubscription {
		return domain.PaymentIntent{}, fmt.Errorf("%w: kind", ErrInvalid)
	}

	now := params.Now
	if now.IsZero() {
		now = p.now().UTC()
	}
	ttl := params.TTL
	if ttl <= 0 {
		ttl = DefaultIntentTTL
	}

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return domain.PaymentIntent{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := p.expireIntentsTx(ctx, tx, wallet, now); err != nil {
		return domain.PaymentIntent{}, err
	}

	var intent domain.PaymentIntent
	switch kind {
	case domain.PaymentIntentTournament:
		intent, err = p.createTournamentIntentTx(ctx, tx, wallet, params.TournamentID, now, ttl)
	case domain.PaymentIntentSubscription:
		intent, err = p.createSubscriptionIntentTx(ctx, tx, wallet, params.PlanCode, now, ttl)
	default:
		err = fmt.Errorf("%w: kind", ErrInvalid)
	}
	if err != nil {
		return domain.PaymentIntent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.PaymentIntent{}, err
	}
	return intent, nil
}

func (p *Postgres) createTournamentIntentTx(
	ctx context.Context,
	tx pgx.Tx,
	wallet string,
	tournamentID string,
	now time.Time,
	ttl time.Duration,
) (domain.PaymentIntent, error) {
	var tournamentStatus domain.TournamentStatus
	var entryFee int64
	var maxPlayers int
	var startsAt time.Time
	if err := tx.QueryRow(ctx, `
		SELECT status, entry_fee_micro_usdc, max_players, starts_at
		FROM tournaments
		WHERE id = $1
		FOR UPDATE`, tournamentID,
	).Scan(&tournamentStatus, &entryFee, &maxPlayers, &startsAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.PaymentIntent{}, ErrNotFound
		}
		return domain.PaymentIntent{}, err
	}
	if tournamentStatus != domain.TournamentOpen || !startsAt.After(now) {
		return domain.PaymentIntent{}, ErrTournamentNotOpen
	}
	if entryFee <= 0 || entryFee > math.MaxInt64-999 {
		return domain.PaymentIntent{}, fmt.Errorf("%w: entry fee", ErrInvalid)
	}

	var registered bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM registrations WHERE tournament_id = $1 AND wallet = $2
		)`, tournamentID, wallet,
	).Scan(&registered); err != nil {
		return domain.PaymentIntent{}, err
	}
	if registered {
		return domain.PaymentIntent{}, ErrAlreadyRegistered
	}

	var registeredCount int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM registrations WHERE tournament_id = $1`, tournamentID,
	).Scan(&registeredCount); err != nil {
		return domain.PaymentIntent{}, err
	}
	if registeredCount >= maxPlayers {
		return domain.PaymentIntent{}, ErrTournamentFull
	}

	existing, err := p.findOpenIntentTx(ctx, tx, wallet, domain.PaymentIntentTournament, tournamentID, "", now)
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return domain.PaymentIntent{}, err
	}

	var reserved int
	if err := tx.QueryRow(ctx, `
		SELECT
			(SELECT count(*) FROM registrations WHERE tournament_id = $1) +
			(SELECT count(*) FROM payment_intents
			 WHERE tournament_id = $1 AND kind = 'tournament'
			   AND status = 'open' AND expires_at > $2)`,
		tournamentID, now,
	).Scan(&reserved); err != nil {
		return domain.PaymentIntent{}, err
	}
	if reserved >= maxPlayers {
		return domain.PaymentIntent{}, ErrTournamentFull
	}

	return p.insertIntentTx(ctx, tx, domain.PaymentIntent{
		Kind:            domain.PaymentIntentTournament,
		TournamentID:    tournamentID,
		Wallet:          wallet,
		AmountMicroUSDC: entryFee,
		Status:          domain.IntentOpen,
		CreatedAt:       now,
		ExpiresAt:       now.Add(ttl),
	})
}

func (p *Postgres) createSubscriptionIntentTx(
	ctx context.Context,
	tx pgx.Tx,
	wallet string,
	planCode string,
	now time.Time,
	ttl time.Duration,
) (domain.PaymentIntent, error) {
	var plan domain.SubscriptionPlan
	if err := tx.QueryRow(ctx, `
		SELECT code, name, description, price_micro_usdc, COALESCE(price_cents, 0),
		       period_days, active, created_at
		FROM subscription_plans
		WHERE code = $1`, planCode,
	).Scan(&plan.Code, &plan.Name, &plan.Description, &plan.PriceMicroUSDC,
		&plan.PriceCents, &plan.PeriodDays, &plan.Active, &plan.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.PaymentIntent{}, ErrPlanNotFound
		}
		return domain.PaymentIntent{}, err
	}
	if !plan.Active {
		return domain.PaymentIntent{}, ErrPlanNotFound
	}
	if plan.PriceMicroUSDC <= 0 || plan.PriceMicroUSDC > math.MaxInt64-999 {
		return domain.PaymentIntent{}, fmt.Errorf("%w: plan price", ErrInvalid)
	}

	existing, err := p.findOpenIntentTx(ctx, tx, wallet, domain.PaymentIntentSubscription, "", plan.Code, now)
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return domain.PaymentIntent{}, err
	}

	return p.insertIntentTx(ctx, tx, domain.PaymentIntent{
		Kind:            domain.PaymentIntentSubscription,
		PlanCode:        plan.Code,
		PeriodDays:      plan.PeriodDays,
		Wallet:          wallet,
		AmountMicroUSDC: plan.PriceMicroUSDC,
		Status:          domain.IntentOpen,
		CreatedAt:       now,
		ExpiresAt:       now.Add(ttl),
	})
}

func (p *Postgres) expireIntentsTx(ctx context.Context, tx pgx.Tx, wallet string, now time.Time) error {
	_, err := tx.Exec(ctx, `
		UPDATE payment_intents
		SET status = 'expired'
		WHERE wallet = $1 AND status = 'open' AND expires_at <= $2`, wallet, now)
	return err
}

func (p *Postgres) findOpenIntentTx(
	ctx context.Context,
	tx pgx.Tx,
	wallet string,
	kind domain.PaymentIntentKind,
	tournamentID string,
	planCode string,
	now time.Time,
) (domain.PaymentIntent, error) {
	var query string
	var args []any
	if kind == domain.PaymentIntentTournament {
		query = intentSelect + `
			WHERE wallet = $1 AND kind = 'tournament' AND tournament_id = $2
			  AND status = 'open' AND expires_at > $3
			ORDER BY created_at ASC
			LIMIT 1`
		args = []any{wallet, tournamentID, now}
	} else {
		query = intentSelect + `
			WHERE wallet = $1 AND kind = 'subscription' AND plan_code = $2
			  AND status = 'open' AND expires_at > $3
			ORDER BY created_at ASC
			LIMIT 1`
		args = []any{wallet, planCode, now}
	}
	return scanIntent(tx.QueryRow(ctx, query, args...))
}

func (p *Postgres) insertIntentTx(
	ctx context.Context,
	tx pgx.Tx,
	intent domain.PaymentIntent,
) (domain.PaymentIntent, error) {
	var openForWallet int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM payment_intents
		WHERE wallet = $1 AND status = 'open' AND expires_at > $2`,
		intent.Wallet, intent.CreatedAt,
	).Scan(&openForWallet); err != nil {
		return domain.PaymentIntent{}, err
	}
	if openForWallet >= MaxOpenIntentsPerWallet {
		return domain.PaymentIntent{}, ErrTooManyOpenIntents
	}

	var salt int
	if err := tx.QueryRow(ctx, `
		SELECT gs
		FROM generate_series(1, 999) AS gs
		WHERE NOT EXISTS (
			SELECT 1 FROM payment_intents
			WHERE wallet = $1 AND status = 'open' AND expires_at > $2
			  AND amount_micro_usdc = $3 + gs
		)
		ORDER BY gs
		LIMIT 1`, intent.Wallet, intent.CreatedAt, intent.AmountMicroUSDC,
	).Scan(&salt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.PaymentIntent{}, fmt.Errorf("%w: no amount salt available", ErrConflict)
		}
		return domain.PaymentIntent{}, err
	}
	intent.AmountMicroUSDC += int64(salt)

	if err := tx.QueryRow(ctx, `
		INSERT INTO payment_intents
			(kind, tournament_id, plan_code, period_days, wallet, amount_micro_usdc,
			 status, created_at, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, 'open', $7, $8)
		RETURNING id::text`,
		string(intent.Kind),
		nullableString(intent.TournamentID),
		nullableString(intent.PlanCode),
		nullableInt(intent.PeriodDays),
		intent.Wallet,
		intent.AmountMicroUSDC,
		intent.CreatedAt,
		intent.ExpiresAt,
	).Scan(&intent.ID); err != nil {
		if isUniqueViolation(err) {
			return domain.PaymentIntent{}, ErrConflict
		}
		return domain.PaymentIntent{}, err
	}
	return intent, nil
}

func nullableString(value string) any {
	if value == "" {
		return nil
	}
	return value
}

func nullableInt(value int) any {
	if value == 0 {
		return nil
	}
	return value
}

func (p *Postgres) GetPaymentIntent(ctx context.Context, id string) (domain.PaymentIntent, error) {
	intent, err := scanIntent(p.pool.QueryRow(ctx,
		intentSelect+` WHERE id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.PaymentIntent{}, ErrNotFound
	}
	return intent, err
}

func (p *Postgres) CreateFiatPayment(ctx context.Context, params CreateFiatPaymentParams) (domain.FiatPayment, error) {
	wallet, err := ethaddr.Normalize(params.Wallet)
	if err != nil || ethaddr.IsZero(wallet) {
		return domain.FiatPayment{}, fmt.Errorf("%w: wallet", ErrInvalid)
	}
	if params.Kind != domain.FiatTournament && params.Kind != domain.FiatSubscription {
		return domain.FiatPayment{}, fmt.Errorf("%w: kind", ErrInvalid)
	}
	if len(params.Currency) != 3 {
		return domain.FiatPayment{}, fmt.Errorf("%w: currency", ErrInvalid)
	}
	now := params.Now
	if now.IsZero() {
		now = p.now().UTC()
	}

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return domain.FiatPayment{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if params.Kind == domain.FiatTournament {
		var status domain.TournamentStatus
		var cardPrice int64
		var maxPlayers int
		var startsAt time.Time
		if err := tx.QueryRow(ctx, `
			SELECT status, COALESCE(card_price_cents, 0), max_players, starts_at
			FROM tournaments
			WHERE id = $1
			FOR UPDATE`, params.TournamentID,
		).Scan(&status, &cardPrice, &maxPlayers, &startsAt); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return domain.FiatPayment{}, ErrNotFound
			}
			return domain.FiatPayment{}, err
		}
		if status != domain.TournamentOpen || !startsAt.After(now) {
			return domain.FiatPayment{}, ErrTournamentNotOpen
		}
		if cardPrice <= 0 {
			return domain.FiatPayment{}, ErrCardPriceUnavailable
		}
		var registered bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM registrations WHERE tournament_id = $1 AND wallet = $2
			)`, params.TournamentID, wallet,
		).Scan(&registered); err != nil {
			return domain.FiatPayment{}, err
		}
		if registered {
			return domain.FiatPayment{}, ErrAlreadyRegistered
		}

		var reserved int
		if err := tx.QueryRow(ctx, `
			SELECT
				(SELECT count(*) FROM registrations WHERE tournament_id = $1) +
				(SELECT count(*) FROM payment_intents
				 WHERE tournament_id = $1 AND kind = 'tournament'
				   AND status = 'open' AND expires_at > $2) +
				(SELECT count(*) FROM fiat_payments
				 WHERE tournament_id = $1 AND status = 'pending')`,
			params.TournamentID, now,
		).Scan(&reserved); err != nil {
			return domain.FiatPayment{}, err
		}
		if reserved >= maxPlayers {
			return domain.FiatPayment{}, ErrTournamentFull
		}

		var existing domain.FiatPayment
		existing, err = scanFiatPayment(tx.QueryRow(ctx, fiatPaymentSelect+`
			WHERE wallet = $1 AND kind = 'tournament' AND tournament_id = $2
			  AND status = 'pending'
			ORDER BY created_at ASC LIMIT 1`, wallet, params.TournamentID))
		if err == nil {
			if commitErr := tx.Commit(ctx); commitErr != nil {
				return domain.FiatPayment{}, commitErr
			}
			return existing, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return domain.FiatPayment{}, err
		}

		payment := domain.FiatPayment{
			ID:           "",
			Provider:     "stripe",
			Kind:         domain.FiatTournament,
			TournamentID: params.TournamentID,
			Wallet:       wallet,
			AmountCents:  cardPrice,
			Currency:     strings.ToLower(params.Currency),
			Status:       domain.FiatPending,
			CreatedAt:    now,
		}
		if err := tx.QueryRow(ctx, `
			INSERT INTO fiat_payments
				(provider, kind, tournament_id, wallet, amount_cents, currency, status, created_at)
			VALUES ('stripe', 'tournament', $1, $2, $3, $4, 'pending', $5)
			RETURNING id::text`,
			params.TournamentID, wallet, cardPrice, payment.Currency, now,
		).Scan(&payment.ID); err != nil {
			return domain.FiatPayment{}, err
		}
		if err := tx.Commit(ctx); err != nil {
			return domain.FiatPayment{}, err
		}
		return payment, nil
	}

	var plan domain.SubscriptionPlan
	if err := tx.QueryRow(ctx, `
		SELECT code, name, description, price_micro_usdc, COALESCE(price_cents, 0),
		       period_days, active, created_at
		FROM subscription_plans
		WHERE code = $1`, params.PlanCode,
	).Scan(&plan.Code, &plan.Name, &plan.Description, &plan.PriceMicroUSDC,
		&plan.PriceCents, &plan.PeriodDays, &plan.Active, &plan.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.FiatPayment{}, ErrPlanNotFound
		}
		return domain.FiatPayment{}, err
	}
	if !plan.Active {
		return domain.FiatPayment{}, ErrPlanNotFound
	}
	if plan.PriceCents <= 0 {
		return domain.FiatPayment{}, ErrCardPriceUnavailable
	}

	var existing domain.FiatPayment
	existing, err = scanFiatPayment(tx.QueryRow(ctx, fiatPaymentSelect+`
		WHERE wallet = $1 AND kind = 'subscription' AND plan_code = $2
		  AND status = 'pending'
		ORDER BY created_at ASC LIMIT 1`, wallet, plan.Code))
	if err == nil {
		if commitErr := tx.Commit(ctx); commitErr != nil {
			return domain.FiatPayment{}, commitErr
		}
		return existing, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatPayment{}, err
	}

	payment := domain.FiatPayment{
		Provider:    "stripe",
		Kind:        domain.FiatSubscription,
		PlanCode:    plan.Code,
		Wallet:      wallet,
		AmountCents: plan.PriceCents,
		Currency:    strings.ToLower(params.Currency),
		Status:      domain.FiatPending,
		CreatedAt:   now,
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO fiat_payments
			(provider, kind, plan_code, wallet, amount_cents, currency, status, created_at)
		VALUES ('stripe', 'subscription', $1, $2, $3, $4, 'pending', $5)
		RETURNING id::text`,
		plan.Code, wallet, plan.PriceCents, payment.Currency, now,
	).Scan(&payment.ID); err != nil {
		return domain.FiatPayment{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.FiatPayment{}, err
	}
	return payment, nil
}

func (p *Postgres) UpdateFiatCheckout(ctx context.Context, params UpdateFiatCheckoutParams) (domain.FiatPayment, error) {
	payment, err := scanFiatPayment(p.pool.QueryRow(ctx, `
		UPDATE fiat_payments
		SET provider_session_id = $2, checkout_url = $3
		WHERE id = $1 AND status = 'pending'
		RETURNING id::text, provider, kind, COALESCE(tournament_id::text, ''),
		          COALESCE(plan_code, ''), wallet, amount_cents, currency, status,
		          COALESCE(provider_session_id, ''),
		          COALESCE(provider_payment_intent_id, ''),
		          COALESCE(checkout_url, ''), created_at, paid_at`,
		params.ID, params.SessionID, params.URL))
	if errors.Is(err, pgx.ErrNoRows) {
		return p.GetFiatPayment(ctx, params.ID)
	}
	return payment, err
}

func (p *Postgres) GetFiatPayment(ctx context.Context, id string) (domain.FiatPayment, error) {
	payment, err := scanFiatPayment(p.pool.QueryRow(ctx,
		fiatPaymentSelect+` WHERE id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatPayment{}, ErrNotFound
	}
	return payment, err
}

func (p *Postgres) ConfirmFiatPayment(ctx context.Context, sessionID, paymentIntentID string) (domain.FiatConfirmation, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return domain.FiatConfirmation{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	payment, err := scanFiatPayment(tx.QueryRow(ctx,
		fiatPaymentSelect+` WHERE provider_session_id = $1 FOR UPDATE`, sessionID))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatConfirmation{}, ErrNotFound
	}
	if err != nil {
		return domain.FiatConfirmation{}, err
	}
	if payment.Status == domain.FiatPaid {
		return domain.FiatConfirmation{Payment: payment}, nil
	}
	if payment.Status != domain.FiatPending {
		return domain.FiatConfirmation{}, ErrFiatNotPending
	}

	now := p.now().UTC()
	payment.ProviderPaymentIntent = paymentIntentID
	payment.Status = domain.FiatPaid
	payment.PaidAt = &now

	if payment.Kind == domain.FiatTournament {
		var status domain.TournamentStatus
		var maxPlayers int
		if err := tx.QueryRow(ctx, `
			SELECT status, max_players FROM tournaments WHERE id = $1 FOR UPDATE`,
			payment.TournamentID,
		).Scan(&status, &maxPlayers); err != nil {
			return domain.FiatConfirmation{}, err
		}
		if status == domain.TournamentCancelled {
			payment.Status = domain.FiatRefundPending
			if err := updateFiatPayment(ctx, tx, payment); err != nil {
				return domain.FiatConfirmation{}, err
			}
			if err := tx.Commit(ctx); err != nil {
				return domain.FiatConfirmation{}, err
			}
			return domain.FiatConfirmation{Payment: payment, Reason: "tournament is not available"}, nil
		}
		var duplicate bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM registrations WHERE tournament_id = $1 AND wallet = $2
			)`, payment.TournamentID, payment.Wallet,
		).Scan(&duplicate); err != nil {
			return domain.FiatConfirmation{}, err
		}
		var count int
		if err := tx.QueryRow(ctx,
			`SELECT count(*) FROM registrations WHERE tournament_id = $1`,
			payment.TournamentID,
		).Scan(&count); err != nil {
			return domain.FiatConfirmation{}, err
		}
		if duplicate || count >= maxPlayers {
			payment.Status = domain.FiatRefundPending
			if err := updateFiatPayment(ctx, tx, payment); err != nil {
				return domain.FiatConfirmation{}, err
			}
			if err := tx.Commit(ctx); err != nil {
				return domain.FiatConfirmation{}, err
			}
			reason := "wallet is already registered"
			if !duplicate {
				reason = "tournament is full"
			}
			return domain.FiatConfirmation{Payment: payment, Reason: reason}, nil
		}
		var registration domain.Registration
		var seed *int
		if err := tx.QueryRow(ctx, `
			INSERT INTO registrations
				(tournament_id, wallet, tx_hash, fiat_payment_id, payment_method, status, created_at)
			VALUES ($1, $2, NULL, $3, 'fiat', 'registered', $4)
			RETURNING id::text, tournament_id::text, wallet, COALESCE(tx_hash, ''),
			          fiat_payment_id::text, payment_method, status, seed, created_at`,
			payment.TournamentID, payment.Wallet, payment.ID, now,
		).Scan(
			&registration.ID,
			&registration.TournamentID,
			&registration.Wallet,
			&registration.TxHash,
			&registration.FiatPaymentID,
			&registration.PaymentMethod,
			&registration.Status,
			&seed,
			&registration.CreatedAt,
		); err != nil {
			return domain.FiatConfirmation{}, err
		}
		registration.Seed = seed
		if err := updateFiatPayment(ctx, tx, payment); err != nil {
			return domain.FiatConfirmation{}, err
		}
		if err := tx.Commit(ctx); err != nil {
			return domain.FiatConfirmation{}, err
		}
		return domain.FiatConfirmation{Payment: payment, Registration: &registration}, nil
	}

	var plan domain.SubscriptionPlan
	if err := tx.QueryRow(ctx, `
		SELECT code, name, description, price_micro_usdc, COALESCE(price_cents, 0),
		       period_days, active, created_at
		FROM subscription_plans
		WHERE code = $1`, payment.PlanCode,
	).Scan(&plan.Code, &plan.Name, &plan.Description, &plan.PriceMicroUSDC,
		&plan.PriceCents, &plan.PeriodDays, &plan.Active, &plan.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			payment.Status = domain.FiatRefundPending
			if err := updateFiatPayment(ctx, tx, payment); err != nil {
				return domain.FiatConfirmation{}, err
			}
			if err := tx.Commit(ctx); err != nil {
				return domain.FiatConfirmation{}, err
			}
			return domain.FiatConfirmation{Payment: payment, Reason: "subscription plan not found"}, nil
		}
		return domain.FiatConfirmation{}, err
	}
	if !plan.Active {
		payment.Status = domain.FiatRefundPending
		if err := updateFiatPayment(ctx, tx, payment); err != nil {
			return domain.FiatConfirmation{}, err
		}
		if err := tx.Commit(ctx); err != nil {
			return domain.FiatConfirmation{}, err
		}
		return domain.FiatConfirmation{Payment: payment, Reason: "subscription plan is not active"}, nil
	}
	validUntil := now.Add(time.Duration(plan.PeriodDays) * 24 * time.Hour)
	var subscription domain.Subscription
	if err := tx.QueryRow(ctx, `
		INSERT INTO wallet_subscriptions
			(wallet, tier, tx_hash, fiat_payment_id, payment_method, valid_until, updated_at)
		VALUES ($1, $2, NULL, $3, 'fiat', $4, $5)
		ON CONFLICT (wallet) DO UPDATE SET
			tier = EXCLUDED.tier,
			tx_hash = NULL,
			fiat_payment_id = EXCLUDED.fiat_payment_id,
			payment_method = 'fiat',
			valid_until = GREATEST(wallet_subscriptions.valid_until, $5) + make_interval(days => $6),
			updated_at = EXCLUDED.updated_at
		RETURNING wallet, tier, COALESCE(tx_hash, ''), fiat_payment_id::text,
		          payment_method, valid_until, updated_at`,
		payment.Wallet, plan.Code, payment.ID, validUntil, now, plan.PeriodDays,
	).Scan(
		&subscription.Wallet,
		&subscription.Tier,
		&subscription.TxHash,
		&subscription.FiatPaymentID,
		&subscription.PaymentMethod,
		&subscription.ValidUntil,
		&subscription.UpdatedAt,
	); err != nil {
		return domain.FiatConfirmation{}, err
	}
	if err := updateFiatPayment(ctx, tx, payment); err != nil {
		return domain.FiatConfirmation{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.FiatConfirmation{}, err
	}
	return domain.FiatConfirmation{Payment: payment, Subscription: &subscription}, nil
}

func (p *Postgres) FailFiatPayment(
	ctx context.Context,
	sessionID string,
	status domain.FiatPaymentStatus,
	reason string,
) (domain.FiatPayment, error) {
	payment, err := scanFiatPayment(p.pool.QueryRow(ctx, `
		UPDATE fiat_payments
		SET status = $2
		WHERE provider_session_id = $1 AND status = 'pending'
		RETURNING id::text, provider, kind, COALESCE(tournament_id::text, ''),
		          COALESCE(plan_code, ''), wallet, amount_cents, currency, status,
		          COALESCE(provider_session_id, ''),
		          COALESCE(provider_payment_intent_id, ''),
		          COALESCE(checkout_url, ''), created_at, paid_at`,
		sessionID, status))
	if err == nil {
		return payment, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatPayment{}, err
	}
	payment, err = scanFiatPayment(p.pool.QueryRow(ctx,
		fiatPaymentSelect+` WHERE provider_session_id = $1`, sessionID))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatPayment{}, ErrNotFound
	}
	return payment, err
}

func (p *Postgres) UpdateFiatStatusByPaymentIntent(
	ctx context.Context,
	paymentIntentID string,
	status domain.FiatPaymentStatus,
) (domain.FiatPayment, error) {
	payment, err := scanFiatPayment(p.pool.QueryRow(ctx, `
		UPDATE fiat_payments
		SET status = $2
		WHERE provider_payment_intent_id = $1
		RETURNING id::text, provider, kind, COALESCE(tournament_id::text, ''),
		          COALESCE(plan_code, ''), wallet, amount_cents, currency, status,
		          COALESCE(provider_session_id, ''),
		          COALESCE(provider_payment_intent_id, ''),
		          COALESCE(checkout_url, ''), created_at, paid_at`,
		paymentIntentID, status))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.FiatPayment{}, ErrNotFound
	}
	return payment, err
}

func updateFiatPayment(ctx context.Context, tx pgx.Tx, payment domain.FiatPayment) error {
	_, err := tx.Exec(ctx, `
		UPDATE fiat_payments
		SET status = $2, provider_payment_intent_id = NULLIF($3, ''), paid_at = $4
		WHERE id = $1`,
		payment.ID, payment.Status, payment.ProviderPaymentIntent, payment.PaidAt)
	return err
}

const fiatPaymentSelect = `
	SELECT id::text, provider, kind, COALESCE(tournament_id::text, ''),
	       COALESCE(plan_code, ''), wallet, amount_cents, currency, status,
	       COALESCE(provider_session_id, ''),
	       COALESCE(provider_payment_intent_id, ''),
	       COALESCE(checkout_url, ''), created_at, paid_at
	FROM fiat_payments`

func scanFiatPayment(row rowScanner) (domain.FiatPayment, error) {
	var payment domain.FiatPayment
	var kind string
	var status string
	if err := row.Scan(
		&payment.ID,
		&payment.Provider,
		&kind,
		&payment.TournamentID,
		&payment.PlanCode,
		&payment.Wallet,
		&payment.AmountCents,
		&payment.Currency,
		&status,
		&payment.ProviderSessionID,
		&payment.ProviderPaymentIntent,
		&payment.CheckoutURL,
		&payment.CreatedAt,
		&payment.PaidAt,
	); err != nil {
		return domain.FiatPayment{}, err
	}
	payment.Kind = domain.FiatPaymentKind(kind)
	payment.Status = domain.FiatPaymentStatus(status)
	return payment, nil
}

func (p *Postgres) ConfirmEvent(ctx context.Context, event domain.ChainEvent) (domain.Confirmation, error) {
	event.TxHash = strings.ToLower(strings.TrimSpace(event.TxHash))
	if event.TxHash == "" || event.AmountMicroUSDC <= 0 || event.Confirmations == 0 {
		return domain.Confirmation{}, fmt.Errorf("%w: event", ErrInvalid)
	}
	from, err := ethaddr.Normalize(event.From)
	if err != nil {
		return domain.Confirmation{}, fmt.Errorf("%w: from", ErrInvalid)
	}
	to, err := ethaddr.Normalize(event.To)
	if err != nil {
		return domain.Confirmation{}, fmt.Errorf("%w: to", ErrInvalid)
	}
	token, err := ethaddr.Normalize(event.Token)
	if err != nil {
		return domain.Confirmation{}, fmt.Errorf("%w: token", ErrInvalid)
	}
	event.From = from
	event.To = to
	event.Token = token

	now := p.now().UTC()
	event.Status = domain.EventConfirmed
	event.MatchStatus = domain.MatchUnmatched
	event.CreatedAt = now
	event.ConfirmedAt = now

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return domain.Confirmation{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `
		INSERT INTO chain_events
			(tx_hash, log_index, from_address, to_address, token_address, amount_micro_usdc,
			 block_number, block_hash, confirmations, status, match_status, created_at, confirmed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'confirmed', 'unmatched', $10, $10)
		ON CONFLICT (tx_hash) DO NOTHING`,
		event.TxHash, event.LogIndex, event.From, event.To, event.Token, event.AmountMicroUSDC,
		event.BlockNumber, event.BlockHash, event.Confirmations, now,
	)
	if err != nil {
		return domain.Confirmation{}, err
	}

	inserted := true
	if tag.RowsAffected() == 0 {
		inserted = false
		existing, err := scanEvent(tx.QueryRow(ctx,
			eventSelect+` WHERE tx_hash = $1 FOR UPDATE`, event.TxHash))
		if err != nil {
			return domain.Confirmation{}, err
		}
		if existing.Status != domain.EventConfirmed ||
			existing.MatchStatus != domain.MatchUnmatched {
			if err := tx.Commit(ctx); err != nil {
				return domain.Confirmation{}, err
			}
			return domain.Confirmation{Inserted: false, Event: existing}, nil
		}
		event = existing
	}

	referenceTime := event.CreatedAt
	if referenceTime.IsZero() {
		referenceTime = now
		event.CreatedAt = now
		event.ConfirmedAt = now
	}
	matchAfter := referenceTime.Add(-IntentMatchGrace)

	intent, err := scanIntent(tx.QueryRow(ctx, intentSelect+`
		WHERE status = 'open' AND wallet = $1 AND amount_micro_usdc = $2
		  AND created_at <= $3 AND expires_at > $4
		ORDER BY created_at ASC
		LIMIT 1
		FOR UPDATE`, event.From, event.AmountMicroUSDC, referenceTime, matchAfter))
	if errors.Is(err, pgx.ErrNoRows) {
		if err := tx.Commit(ctx); err != nil {
			return domain.Confirmation{}, err
		}
		return domain.Confirmation{Inserted: inserted, Event: event}, nil
	}
	if err != nil {
		return domain.Confirmation{}, err
	}

	intentID := intent.ID
	event.IntentID = &intentID

	switch intent.Kind {
	case domain.PaymentIntentSubscription:
		return p.applySubscriptionTx(ctx, tx, event, intent, inserted, now)
	case domain.PaymentIntentTournament:
		return p.applyTournamentTx(ctx, tx, event, intent, inserted, now)
	default:
		return p.rejectIntent(ctx, tx, event, intent, inserted, "unknown intent kind")
	}
}

func (p *Postgres) applyTournamentTx(
	ctx context.Context,
	tx pgx.Tx,
	event domain.ChainEvent,
	intent domain.PaymentIntent,
	inserted bool,
	now time.Time,
) (domain.Confirmation, error) {
	var tournamentStatus domain.TournamentStatus
	var maxPlayers int
	var startsAt time.Time
	if err := tx.QueryRow(ctx, `
		SELECT status, max_players, starts_at FROM tournaments WHERE id = $1 FOR UPDATE`,
		intent.TournamentID,
	).Scan(&tournamentStatus, &maxPlayers, &startsAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return p.rejectIntent(ctx, tx, event, intent, inserted, "tournament not found")
		}
		return domain.Confirmation{}, err
	}
	if tournamentStatus != domain.TournamentOpen || !startsAt.After(now) {
		return p.rejectIntent(ctx, tx, event, intent, inserted, "tournament is not open")
	}

	var registeredCount int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM registrations WHERE tournament_id = $1`, intent.TournamentID,
	).Scan(&registeredCount); err != nil {
		return domain.Confirmation{}, err
	}
	if registeredCount >= maxPlayers {
		return p.rejectIntent(ctx, tx, event, intent, inserted, "tournament is full")
	}

	var duplicate bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM registrations WHERE tournament_id = $1 AND wallet = $2
		)`, intent.TournamentID, event.From,
	).Scan(&duplicate); err != nil {
		return domain.Confirmation{}, err
	}
	if duplicate {
		return p.rejectIntent(ctx, tx, event, intent, inserted, "wallet is already registered")
	}

	var registration domain.Registration
	var seed *int
	if err := tx.QueryRow(ctx, `
		INSERT INTO registrations (tournament_id, wallet, tx_hash, status, created_at)
		VALUES ($1, $2, $3, 'registered', $4)
		RETURNING id::text, tournament_id::text, wallet, tx_hash, status, seed, created_at`,
		intent.TournamentID, event.From, event.TxHash, now,
	).Scan(
		&registration.ID,
		&registration.TournamentID,
		&registration.Wallet,
		&registration.TxHash,
		&registration.Status,
		&seed,
		&registration.CreatedAt,
	); err != nil {
		if isUniqueViolation(err) {
			return p.rejectIntent(ctx, tx, event, intent, inserted, "wallet is already registered")
		}
		return domain.Confirmation{}, err
	}
	registration.Seed = seed
	registration.PaymentMethod = "crypto"

	if _, err := tx.Exec(ctx, `
		UPDATE payment_intents
		SET status = 'matched', matched_tx_hash = $2, matched_at = $3
		WHERE id = $1`, intent.ID, event.TxHash, now,
	); err != nil {
		return domain.Confirmation{}, err
	}
	event.MatchStatus = domain.MatchMatched
	if _, err := tx.Exec(ctx, `
		UPDATE chain_events
		SET match_status = 'matched', intent_id = $2
		WHERE tx_hash = $1`, event.TxHash, intent.ID,
	); err != nil {
		return domain.Confirmation{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.Confirmation{}, err
	}

	intent.Status = domain.IntentMatched
	intent.MatchedTxHash = &event.TxHash
	intent.MatchedAt = &now

	return domain.Confirmation{
		Inserted:     inserted,
		Event:        event,
		Intent:       &intent,
		Registration: &registration,
	}, nil
}

func (p *Postgres) applySubscriptionTx(
	ctx context.Context,
	tx pgx.Tx,
	event domain.ChainEvent,
	intent domain.PaymentIntent,
	inserted bool,
	now time.Time,
) (domain.Confirmation, error) {
	var plan domain.SubscriptionPlan
	if err := tx.QueryRow(ctx, `
		SELECT code, name, description, price_micro_usdc, COALESCE(price_cents, 0),
		       period_days, active, created_at
		FROM subscription_plans
		WHERE code = $1`, intent.PlanCode,
	).Scan(&plan.Code, &plan.Name, &plan.Description, &plan.PriceMicroUSDC,
		&plan.PriceCents, &plan.PeriodDays, &plan.Active, &plan.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return p.rejectIntent(ctx, tx, event, intent, inserted, "subscription plan not found")
		}
		return domain.Confirmation{}, err
	}
	if !plan.Active {
		return p.rejectIntent(ctx, tx, event, intent, inserted, "subscription plan is not active")
	}

	validUntil := now.Add(time.Duration(plan.PeriodDays) * 24 * time.Hour)
	var subscription domain.Subscription
	if err := tx.QueryRow(ctx, `
		INSERT INTO wallet_subscriptions
			(wallet, tier, tx_hash, payment_method, fiat_payment_id, valid_until, updated_at)
		VALUES ($1, $2, $3, 'crypto', NULL, $4, $5)
		ON CONFLICT (wallet) DO UPDATE SET
			tier = EXCLUDED.tier,
			tx_hash = EXCLUDED.tx_hash,
			payment_method = 'crypto',
			fiat_payment_id = NULL,
			valid_until = GREATEST(wallet_subscriptions.valid_until, $5) + make_interval(days => $6),
			updated_at = EXCLUDED.updated_at
		RETURNING wallet, tier, tx_hash, valid_until, updated_at`,
		event.From, plan.Code, event.TxHash, validUntil, now, plan.PeriodDays,
	).Scan(
		&subscription.Wallet,
		&subscription.Tier,
		&subscription.TxHash,
		&subscription.ValidUntil,
		&subscription.UpdatedAt,
	); err != nil {
		return domain.Confirmation{}, err
	}
	subscription.PaymentMethod = "crypto"

	if _, err := tx.Exec(ctx, `
		UPDATE payment_intents
		SET status = 'matched', matched_tx_hash = $2, matched_at = $3
		WHERE id = $1`, intent.ID, event.TxHash, now,
	); err != nil {
		return domain.Confirmation{}, err
	}
	event.MatchStatus = domain.MatchMatched
	if _, err := tx.Exec(ctx, `
		UPDATE chain_events
		SET match_status = 'matched', intent_id = $2
		WHERE tx_hash = $1`, event.TxHash, intent.ID,
	); err != nil {
		return domain.Confirmation{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.Confirmation{}, err
	}

	intent.Status = domain.IntentMatched
	intent.MatchedTxHash = &event.TxHash
	intent.MatchedAt = &now

	return domain.Confirmation{
		Inserted:     inserted,
		Event:        event,
		Intent:       &intent,
		Subscription: &subscription,
	}, nil
}

func (p *Postgres) rejectIntent(
	ctx context.Context,
	tx pgx.Tx,
	event domain.ChainEvent,
	intent domain.PaymentIntent,
	inserted bool,
	reason string,
) (domain.Confirmation, error) {
	if _, err := tx.Exec(ctx,
		`UPDATE payment_intents SET status = 'cancelled' WHERE id = $1`, intent.ID,
	); err != nil {
		return domain.Confirmation{}, err
	}
	event.MatchStatus = domain.MatchRejected
	if _, err := tx.Exec(ctx, `
		UPDATE chain_events SET match_status = 'rejected', intent_id = $2 WHERE tx_hash = $1`,
		event.TxHash, intent.ID,
	); err != nil {
		return domain.Confirmation{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Confirmation{}, err
	}
	intent.Status = domain.IntentCancelled
	return domain.Confirmation{
		Inserted: inserted,
		Event:    event,
		Intent:   &intent,
		Reason:   reason,
	}, nil
}

func (p *Postgres) GetEvent(ctx context.Context, txHash string) (domain.ChainEvent, error) {
	event, err := scanEvent(p.pool.QueryRow(ctx,
		eventSelect+` WHERE tx_hash = $1`, strings.ToLower(strings.TrimSpace(txHash))))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ChainEvent{}, ErrNotFound
	}
	return event, err
}

func (p *Postgres) Escrow(ctx context.Context) (domain.Escrow, error) {
	var inflow int64
	if err := p.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount_micro_usdc), 0)::bigint
		FROM chain_events
		WHERE status = 'confirmed'`,
	).Scan(&inflow); err != nil {
		return domain.Escrow{}, err
	}

	var paidOut int64
	if err := p.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount_micro_usdc), 0)::bigint
		FROM prize_payouts
		WHERE status = 'sent'`,
	).Scan(&paidOut); err != nil {
		return domain.Escrow{}, err
	}

	var pending int64
	if err := p.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount_micro_usdc), 0)::bigint
		FROM prize_payouts
		WHERE status IN ('proposed', 'approved')`,
	).Scan(&pending); err != nil {
		return domain.Escrow{}, err
	}

	return domain.Escrow{
		AvailableMicroUSDC: inflow - paidOut - pending,
		PendingMicroUSDC:   pending,
		PaidOutMicroUSDC:   paidOut,
		UpdatedAt:          p.now().UTC(),
	}, nil
}

func (p *Postgres) GetSubscription(ctx context.Context, wallet string) (domain.Subscription, error) {
	normalized, err := ethaddr.Normalize(wallet)
	if err != nil {
		return domain.Subscription{}, fmt.Errorf("%w: wallet", ErrInvalid)
	}

	var subscription domain.Subscription
	var fiatPaymentID *string
	if err := p.pool.QueryRow(ctx, `
		SELECT wallet, tier, COALESCE(tx_hash, ''), fiat_payment_id::text,
		       payment_method, valid_until, updated_at
		FROM wallet_subscriptions
		WHERE wallet = $1`, normalized,
	).Scan(
		&subscription.Wallet,
		&subscription.Tier,
		&subscription.TxHash,
		&fiatPaymentID,
		&subscription.PaymentMethod,
		&subscription.ValidUntil,
		&subscription.UpdatedAt,
	); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Subscription{}, ErrNotFound
		}
		return domain.Subscription{}, err
	}
	subscription.FiatPaymentID = fiatPaymentID
	return subscription, nil
}

func (p *Postgres) ListSubscriptionPlans(ctx context.Context) ([]domain.SubscriptionPlan, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT code, name, description, price_micro_usdc, COALESCE(price_cents, 0),
		       period_days, active, created_at
		FROM subscription_plans
		WHERE active = true
		ORDER BY price_micro_usdc ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.SubscriptionPlan, 0)
	for rows.Next() {
		var plan domain.SubscriptionPlan
		if err := rows.Scan(
			&plan.Code,
			&plan.Name,
			&plan.Description,
			&plan.PriceMicroUSDC,
			&plan.PriceCents,
			&plan.PeriodDays,
			&plan.Active,
			&plan.CreatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, plan)
	}
	return out, rows.Err()
}

func (p *Postgres) SettleTournament(
	ctx context.Context,
	tournamentID string,
	winners []domain.SettlementWinner,
) ([]domain.PrizePayout, error) {
	if len(winners) == 0 {
		return nil, fmt.Errorf("%w: winners", ErrInvalid)
	}
	clean := make([]domain.SettlementWinner, 0, len(winners))
	seenPlaces := make(map[int]bool, len(winners))
	seenWallets := make(map[string]bool, len(winners))
	for _, winner := range winners {
		if winner.Place < 1 || winner.Place > 3 || seenPlaces[winner.Place] {
			return nil, fmt.Errorf("%w: winner place", ErrInvalid)
		}
		wallet, err := ethaddr.Normalize(winner.Wallet)
		if err != nil || ethaddr.IsZero(wallet) {
			return nil, fmt.Errorf("%w: winner wallet", ErrInvalid)
		}
		if seenWallets[wallet] {
			return nil, fmt.Errorf("%w: duplicate winner", ErrInvalid)
		}
		seenPlaces[winner.Place] = true
		seenWallets[wallet] = true
		clean = append(clean, domain.SettlementWinner{Place: winner.Place, Wallet: wallet})
	}

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var entryFee int64
	var tournamentStatus domain.TournamentStatus
	if err := tx.QueryRow(ctx, `
		SELECT entry_fee_micro_usdc, status FROM tournaments WHERE id = $1 FOR UPDATE`,
		tournamentID,
	).Scan(&entryFee, &tournamentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if tournamentStatus == domain.TournamentCancelled {
		return nil, ErrTournamentNotOpen
	}

	var registeredCount int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM registrations WHERE tournament_id = $1`, tournamentID,
	).Scan(&registeredCount); err != nil {
		return nil, err
	}
	if registeredCount == 0 {
		return nil, fmt.Errorf("%w: no registrations", ErrInvalid)
	}
	for _, winner := range clean {
		var exists bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM registrations WHERE tournament_id = $1 AND wallet = $2
			)`, tournamentID, winner.Wallet,
		).Scan(&exists); err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrWinnerNotRegistered
		}
	}

	var locked int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM prize_payouts
		WHERE tournament_id = $1 AND status IN ('approved', 'sent')`,
		tournamentID,
	).Scan(&locked); err != nil {
		return nil, err
	}
	if locked > 0 {
		return nil, ErrPayoutLocked
	}

	if _, err := tx.Exec(ctx,
		`DELETE FROM prize_payouts WHERE tournament_id = $1 AND status IN ('proposed', 'cancelled')`,
		tournamentID,
	); err != nil {
		return nil, err
	}

	total := int64(registeredCount) * entryFee
	split, err := prizes.SplitPool(total)
	if err != nil {
		return nil, err
	}
	podium, err := prizes.SplitPodium(split.PrizesMicroUSDC)
	if err != nil {
		return nil, err
	}

	now := p.now().UTC()
	out := make([]domain.PrizePayout, 0, len(clean))
	for _, winner := range clean {
		var payout domain.PrizePayout
		var status string
		var txHash *string
		var approvedAt *time.Time
		if err := tx.QueryRow(ctx, `
			INSERT INTO prize_payouts
				(tournament_id, place, wallet, amount_micro_usdc, status, created_at)
			VALUES ($1, $2, $3, $4, 'proposed', $5)
			RETURNING id::text, tournament_id::text, place, wallet, amount_micro_usdc,
			          status, tx_hash, created_at, approved_at`,
			tournamentID, winner.Place, winner.Wallet,
			podiumAmount(winner.Place, podium), now,
		).Scan(
			&payout.ID,
			&payout.TournamentID,
			&payout.Place,
			&payout.Wallet,
			&payout.AmountMicroUSDC,
			&status,
			&txHash,
			&payout.CreatedAt,
			&approvedAt,
		); err != nil {
			return nil, err
		}
		payout.Status = domain.PrizePayoutStatus(status)
		payout.TxHash = txHash
		payout.ApprovedAt = approvedAt
		out = append(out, payout)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (p *Postgres) ListPayouts(ctx context.Context, tournamentID string) ([]domain.PrizePayout, error) {
	var exists bool
	if err := p.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM tournaments WHERE id = $1)`, tournamentID,
	).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrNotFound
	}

	rows, err := p.pool.Query(ctx, `
		SELECT id::text, tournament_id::text, place, wallet, amount_micro_usdc,
		       status, tx_hash, created_at, approved_at
		FROM prize_payouts
		WHERE tournament_id = $1
		ORDER BY place ASC`, tournamentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.PrizePayout, 0)
	for rows.Next() {
		var payout domain.PrizePayout
		var status string
		var txHash *string
		var approvedAt *time.Time
		if err := rows.Scan(
			&payout.ID,
			&payout.TournamentID,
			&payout.Place,
			&payout.Wallet,
			&payout.AmountMicroUSDC,
			&status,
			&txHash,
			&payout.CreatedAt,
			&approvedAt,
		); err != nil {
			return nil, err
		}
		payout.Status = domain.PrizePayoutStatus(status)
		payout.TxHash = txHash
		payout.ApprovedAt = approvedAt
		out = append(out, payout)
	}
	return out, rows.Err()
}

func (p *Postgres) MarkPayoutSent(ctx context.Context, payoutID string, txHash string) (domain.PrizePayout, error) {
	txHash = strings.ToLower(strings.TrimSpace(txHash))
	if len(txHash) != 66 || !strings.HasPrefix(txHash, "0x") {
		return domain.PrizePayout{}, fmt.Errorf("%w: tx hash", ErrInvalid)
	}

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return domain.PrizePayout{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var payout domain.PrizePayout
	var status string
	var existingTx *string
	var approvedAt *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT id::text, tournament_id::text, place, wallet, amount_micro_usdc,
		       status, tx_hash, created_at, approved_at
		FROM prize_payouts
		WHERE id = $1
		FOR UPDATE`, payoutID,
	).Scan(
		&payout.ID,
		&payout.TournamentID,
		&payout.Place,
		&payout.Wallet,
		&payout.AmountMicroUSDC,
		&status,
		&existingTx,
		&payout.CreatedAt,
		&approvedAt,
	); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.PrizePayout{}, ErrNotFound
		}
		return domain.PrizePayout{}, err
	}
	payout.Status = domain.PrizePayoutStatus(status)
	payout.TxHash = existingTx
	payout.ApprovedAt = approvedAt
	if payout.Status == domain.PayoutSent {
		if err := tx.Commit(ctx); err != nil {
			return domain.PrizePayout{}, err
		}
		return payout, nil
	}
	if payout.Status != domain.PayoutProposed && payout.Status != domain.PayoutApproved {
		return domain.PrizePayout{}, ErrPayoutLocked
	}

	if _, err := tx.Exec(ctx, `
		UPDATE prize_payouts
		SET status = 'sent', tx_hash = $2, approved_at = COALESCE(approved_at, $3)
		WHERE id = $1`, payoutID, txHash, p.now().UTC(),
	); err != nil {
		if isUniqueViolation(err) {
			return domain.PrizePayout{}, ErrConflict
		}
		return domain.PrizePayout{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.PrizePayout{}, err
	}
	payout.Status = domain.PayoutSent
	payout.TxHash = &txHash
	return payout, nil
}

func (p *Postgres) GetCursor(ctx context.Context) (uint64, error) {
	var value string
	if err := p.pool.QueryRow(ctx,
		`SELECT value FROM indexer_state WHERE key = 'logs_cursor'`,
	).Scan(&value); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, nil
		}
		return 0, err
	}
	cursor, err := strconv.ParseUint(value, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("parse logs_cursor %q: %w", value, err)
	}
	return cursor, nil
}

func (p *Postgres) SetCursor(ctx context.Context, block uint64) error {
	_, err := p.pool.Exec(ctx, `
		INSERT INTO indexer_state (key, value, updated_at)
		VALUES ('logs_cursor', $1, $2)
		ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
		strconv.FormatUint(block, 10), p.now().UTC(),
	)
	return err
}

func (p *Postgres) BeginScan(ctx context.Context, fromBlock, toBlock uint64) (uint64, error) {
	if toBlock < fromBlock {
		return 0, fmt.Errorf("%w: rango de escaneo", ErrInvalid)
	}
	var id int64
	if err := p.pool.QueryRow(ctx, `
		INSERT INTO indexer_wal (from_block, to_block, status, created_at)
		VALUES ($1, $2, 'pending', $3)
		RETURNING id`,
		int64(fromBlock), int64(toBlock), p.now().UTC(),
	).Scan(&id); err != nil {
		return 0, err
	}
	return uint64(id), nil
}

func (p *Postgres) CompleteScan(ctx context.Context, id uint64) error {
	tag, err := p.pool.Exec(ctx, `
		UPDATE indexer_wal
		SET status = 'done', completed_at = COALESCE(completed_at, $2)
		WHERE id = $1`,
		int64(id), p.now().UTC(),
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (p *Postgres) PendingScans(ctx context.Context) ([]ScanIntent, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT id, from_block, to_block
		FROM indexer_wal
		WHERE status = 'pending'
		ORDER BY id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]ScanIntent, 0)
	for rows.Next() {
		var id, from, to int64
		if err := rows.Scan(&id, &from, &to); err != nil {
			return nil, err
		}
		out = append(out, ScanIntent{ID: uint64(id), FromBlock: uint64(from), ToBlock: uint64(to)})
	}
	return out, rows.Err()
}

const eventSelect = `
	SELECT tx_hash, log_index, from_address, to_address, token_address, amount_micro_usdc,
	       block_number, block_hash, confirmations, status, match_status, intent_id::text,
	       created_at, confirmed_at
	FROM chain_events`

const intentSelect = `
	SELECT id::text, kind, COALESCE(tournament_id::text, ''), COALESCE(plan_code, ''),
	       COALESCE(period_days, 0), wallet, amount_micro_usdc, status,
	       created_at, expires_at, matched_tx_hash, matched_at
	FROM payment_intents`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanTournament(row rowScanner) (domain.Tournament, error) {
	var tournament domain.Tournament
	var game string
	var status string
	if err := row.Scan(
		&tournament.ID,
		&tournament.Slug,
		&tournament.Name,
		&game,
		&tournament.EntryFeeMicroUSDC,
		&tournament.CardPriceCents,
		&tournament.MaxPlayers,
		&tournament.RegisteredPlayers,
		&status,
		&tournament.StartsAt,
		&tournament.CreatedAt,
	); err != nil {
		return domain.Tournament{}, err
	}
	tournament.Game = domain.Game(game)
	tournament.Status = domain.TournamentStatus(status)
	return tournament, nil
}

func scanIntent(row rowScanner) (domain.PaymentIntent, error) {
	var intent domain.PaymentIntent
	var kind string
	var status string
	var matchedTx *string
	var matchedAt *time.Time
	if err := row.Scan(
		&intent.ID,
		&kind,
		&intent.TournamentID,
		&intent.PlanCode,
		&intent.PeriodDays,
		&intent.Wallet,
		&intent.AmountMicroUSDC,
		&status,
		&intent.CreatedAt,
		&intent.ExpiresAt,
		&matchedTx,
		&matchedAt,
	); err != nil {
		return domain.PaymentIntent{}, err
	}
	intent.Kind = domain.PaymentIntentKind(kind)
	intent.Status = domain.PaymentIntentStatus(status)
	intent.MatchedTxHash = matchedTx
	intent.MatchedAt = matchedAt
	return intent, nil
}

func scanEvent(row rowScanner) (domain.ChainEvent, error) {
	var event domain.ChainEvent
	var blockNumber int64
	var confirmations int
	var status string
	var matchStatus string
	var intentID *string
	if err := row.Scan(
		&event.TxHash,
		&event.LogIndex,
		&event.From,
		&event.To,
		&event.Token,
		&event.AmountMicroUSDC,
		&blockNumber,
		&event.BlockHash,
		&confirmations,
		&status,
		&matchStatus,
		&intentID,
		&event.CreatedAt,
		&event.ConfirmedAt,
	); err != nil {
		return domain.ChainEvent{}, err
	}
	event.BlockNumber = uint64(blockNumber)
	event.Confirmations = uint64(confirmations)
	event.Status = domain.EventStatus(status)
	event.MatchStatus = domain.MatchStatus(matchStatus)
	event.IntentID = intentID
	return event, nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
