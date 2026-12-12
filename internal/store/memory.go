package store

import (
	"context"
	"crypto/rand"
	"fmt"
	"math"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
	"github.com/senseikatana/eightbull/internal/ethaddr"
	"github.com/senseikatana/eightbull/internal/prizes"
)

// Memory es un store de desarrollo y de tests. No usar en producción:
// no sobrevive reinicios y no impone las constraints de PostgreSQL.
type Memory struct {
	mu            sync.RWMutex
	tournaments   map[string]domain.Tournament
	registrations map[string]domain.Registration
	events        map[string]domain.ChainEvent
	intents       map[string]domain.PaymentIntent
	subscriptions map[string]domain.Subscription
	plans         map[string]domain.SubscriptionPlan
	payouts       map[string]domain.PrizePayout
	fiatPayments  map[string]domain.FiatPayment
	cursor        uint64
	scans         []memoryScan
	now           func() time.Time
}

type memoryScan struct {
	intent ScanIntent
	done   bool
}

func NewMemory(tournaments []domain.Tournament) *Memory {
	m := &Memory{
		tournaments:   make(map[string]domain.Tournament, len(tournaments)),
		registrations: make(map[string]domain.Registration),
		events:        make(map[string]domain.ChainEvent),
		intents:       make(map[string]domain.PaymentIntent),
		subscriptions: make(map[string]domain.Subscription),
		plans:         make(map[string]domain.SubscriptionPlan),
		payouts:       make(map[string]domain.PrizePayout),
		fiatPayments:  make(map[string]domain.FiatPayment),
		now:           time.Now,
	}
	for _, tournament := range tournaments {
		m.tournaments[tournament.ID] = tournament
	}
	for _, plan := range DemoSubscriptionPlans(time.Now()) {
		m.plans[plan.Code] = plan
	}
	return m
}

func NewMemoryDemo(now time.Time) *Memory {
	return NewMemory(DemoTournaments(now))
}

func (m *Memory) SetClock(now func() time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.now = now
}

func (m *Memory) Ping(context.Context) error { return nil }

func (m *Memory) Close() {}

func (m *Memory) ListTournaments(ctx context.Context) ([]domain.Tournament, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	out := make([]domain.Tournament, 0, len(m.tournaments))
	for _, tournament := range m.tournaments {
		tournament.RegisteredPlayers = m.countRegistrationsLocked(tournament.ID)
		out = append(out, tournament)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].StartsAt.Before(out[j].StartsAt) })
	return out, nil
}

func (m *Memory) GetTournament(ctx context.Context, id string) (domain.Tournament, error) {
	if err := ctx.Err(); err != nil {
		return domain.Tournament{}, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	tournament, ok := m.tournaments[id]
	if !ok {
		return domain.Tournament{}, ErrNotFound
	}
	tournament.RegisteredPlayers = m.countRegistrationsLocked(id)
	return tournament, nil
}

func (m *Memory) ListBracket(ctx context.Context, tournamentID string) ([]domain.Registration, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	if _, ok := m.tournaments[tournamentID]; !ok {
		return nil, ErrNotFound
	}
	out := make([]domain.Registration, 0)
	for _, registration := range m.registrations {
		if registration.TournamentID == tournamentID {
			out = append(out, registration)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.Before(out[j].CreatedAt) })
	return out, nil
}

func (m *Memory) ListSubscriptionPlans(ctx context.Context) ([]domain.SubscriptionPlan, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	out := make([]domain.SubscriptionPlan, 0, len(m.plans))
	for _, plan := range m.plans {
		if plan.Active {
			out = append(out, plan)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].PriceMicroUSDC < out[j].PriceMicroUSDC })
	return out, nil
}

func (m *Memory) CreatePaymentIntent(ctx context.Context, params CreatePaymentIntentParams) (domain.PaymentIntent, error) {
	if err := ctx.Err(); err != nil {
		return domain.PaymentIntent{}, err
	}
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

	m.mu.Lock()
	defer m.mu.Unlock()

	now := params.Now
	if now.IsZero() {
		now = m.now()
	}
	ttl := params.TTL
	if ttl <= 0 {
		ttl = DefaultIntentTTL
	}

	m.expireIntentsLocked(wallet, now)

	switch kind {
	case domain.PaymentIntentTournament:
		return m.createTournamentIntentLocked(wallet, params.TournamentID, now, ttl)
	case domain.PaymentIntentSubscription:
		return m.createSubscriptionIntentLocked(wallet, params.PlanCode, now, ttl)
	default:
		return domain.PaymentIntent{}, fmt.Errorf("%w: kind", ErrInvalid)
	}
}

func (m *Memory) createTournamentIntentLocked(
	wallet string,
	tournamentID string,
	now time.Time,
	ttl time.Duration,
) (domain.PaymentIntent, error) {
	tournament, ok := m.tournaments[tournamentID]
	if !ok {
		return domain.PaymentIntent{}, ErrNotFound
	}
	if tournament.Status != domain.TournamentOpen || !tournament.StartsAt.After(now) {
		return domain.PaymentIntent{}, ErrTournamentNotOpen
	}
	if m.isRegisteredLocked(tournament.ID, wallet) {
		return domain.PaymentIntent{}, ErrAlreadyRegistered
	}
	if m.countRegistrationsLocked(tournament.ID) >= tournament.MaxPlayers {
		return domain.PaymentIntent{}, ErrTournamentFull
	}
	if tournament.EntryFeeMicroUSDC <= 0 ||
		tournament.EntryFeeMicroUSDC > math.MaxInt64-999 {
		return domain.PaymentIntent{}, fmt.Errorf("%w: entry fee", ErrInvalid)
	}

	if intent, ok := m.findOpenIntentLocked(wallet, domain.PaymentIntentTournament, tournament.ID, ""); ok {
		return intent, nil
	}
	if m.countRegistrationsLocked(tournament.ID)+m.countOpenIntentsLocked(tournament.ID, now) >=
		tournament.MaxPlayers {
		return domain.PaymentIntent{}, ErrTournamentFull
	}
	return m.insertIntentLocked(domain.PaymentIntentTournament, tournament.ID, "", 0,
		wallet, tournament.EntryFeeMicroUSDC, now, ttl)
}

func (m *Memory) createSubscriptionIntentLocked(
	wallet string,
	planCode string,
	now time.Time,
	ttl time.Duration,
) (domain.PaymentIntent, error) {
	plan, ok := m.plans[planCode]
	if !ok || !plan.Active {
		return domain.PaymentIntent{}, ErrPlanNotFound
	}
	if plan.PriceMicroUSDC <= 0 || plan.PriceMicroUSDC > math.MaxInt64-999 {
		return domain.PaymentIntent{}, fmt.Errorf("%w: plan price", ErrInvalid)
	}

	if intent, ok := m.findOpenIntentLocked(wallet, domain.PaymentIntentSubscription, "", plan.Code); ok {
		return intent, nil
	}
	return m.insertIntentLocked(domain.PaymentIntentSubscription, "", plan.Code, plan.PeriodDays,
		wallet, plan.PriceMicroUSDC, now, ttl)
}

func (m *Memory) insertIntentLocked(
	kind domain.PaymentIntentKind,
	tournamentID string,
	planCode string,
	periodDays int,
	wallet string,
	baseAmount int64,
	now time.Time,
	ttl time.Duration,
) (domain.PaymentIntent, error) {
	if m.countOpenIntentsForWalletLocked(wallet, now) >= MaxOpenIntentsPerWallet {
		return domain.PaymentIntent{}, ErrTooManyOpenIntents
	}
	for salt := int64(1); salt <= 999; salt++ {
		amount := baseAmount + salt
		if m.openIntentAmountExistsLocked(wallet, amount, now) {
			continue
		}
		id, err := newID()
		if err != nil {
			return domain.PaymentIntent{}, err
		}
		intent := domain.PaymentIntent{
			ID:              id,
			Kind:            kind,
			TournamentID:    tournamentID,
			PlanCode:        planCode,
			PeriodDays:      periodDays,
			Wallet:          wallet,
			AmountMicroUSDC: amount,
			Status:          domain.IntentOpen,
			CreatedAt:       now,
			ExpiresAt:       now.Add(ttl),
		}
		m.intents[id] = intent
		return intent, nil
	}
	return domain.PaymentIntent{}, fmt.Errorf("%w: no amount salt available", ErrConflict)
}

func (m *Memory) expireIntentsLocked(wallet string, now time.Time) {
	for id, intent := range m.intents {
		if intent.Wallet == wallet && intent.Status == domain.IntentOpen &&
			!intent.ExpiresAt.After(now) {
			intent.Status = domain.IntentExpired
			m.intents[id] = intent
		}
	}
}

func (m *Memory) findOpenIntentLocked(
	wallet string,
	kind domain.PaymentIntentKind,
	tournamentID string,
	planCode string,
) (domain.PaymentIntent, bool) {
	for _, intent := range m.intents {
		if intent.Status != domain.IntentOpen || intent.Wallet != wallet ||
			intentKind(intent) != kind {
			continue
		}
		if kind == domain.PaymentIntentTournament && intent.TournamentID == tournamentID {
			return intent, true
		}
		if kind == domain.PaymentIntentSubscription && intent.PlanCode == planCode {
			return intent, true
		}
	}
	return domain.PaymentIntent{}, false
}

func (m *Memory) GetPaymentIntent(ctx context.Context, id string) (domain.PaymentIntent, error) {
	if err := ctx.Err(); err != nil {
		return domain.PaymentIntent{}, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	intent, ok := m.intents[id]
	if !ok {
		return domain.PaymentIntent{}, ErrNotFound
	}
	return intent, nil
}

func (m *Memory) CreateFiatPayment(ctx context.Context, params CreateFiatPaymentParams) (domain.FiatPayment, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatPayment{}, err
	}
	wallet, err := ethaddr.Normalize(params.Wallet)
	if err != nil || ethaddr.IsZero(wallet) {
		return domain.FiatPayment{}, fmt.Errorf("%w: wallet", ErrInvalid)
	}
	if params.Kind != domain.FiatTournament && params.Kind != domain.FiatSubscription {
		return domain.FiatPayment{}, fmt.Errorf("%w: kind", ErrInvalid)
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	now := params.Now
	if now.IsZero() {
		now = m.now()
	}
	if params.Currency == "" {
		return domain.FiatPayment{}, fmt.Errorf("%w: currency", ErrInvalid)
	}

	if params.Kind == domain.FiatTournament {
		tournament, ok := m.tournaments[params.TournamentID]
		if !ok {
			return domain.FiatPayment{}, ErrNotFound
		}
		if tournament.Status != domain.TournamentOpen || !tournament.StartsAt.After(now) {
			return domain.FiatPayment{}, ErrTournamentNotOpen
		}
		if tournament.CardPriceCents <= 0 {
			return domain.FiatPayment{}, ErrCardPriceUnavailable
		}
		if m.isRegisteredLocked(tournament.ID, wallet) {
			return domain.FiatPayment{}, ErrAlreadyRegistered
		}
		if m.countRegistrationsLocked(tournament.ID)+m.countOpenIntentsLocked(tournament.ID, now)+
			m.countPendingFiatLocked(tournament.ID) >= tournament.MaxPlayers {
			return domain.FiatPayment{}, ErrTournamentFull
		}
		if existing, ok := m.findPendingFiatLocked(wallet, domain.FiatTournament, tournament.ID, ""); ok {
			return existing, nil
		}
		return m.insertFiatLocked(domain.FiatTournament, tournament.ID, "", wallet,
			tournament.CardPriceCents, params.Currency, now)
	}

	plan, ok := m.plans[params.PlanCode]
	if !ok || !plan.Active {
		return domain.FiatPayment{}, ErrPlanNotFound
	}
	if plan.PriceCents <= 0 {
		return domain.FiatPayment{}, ErrCardPriceUnavailable
	}
	if existing, ok := m.findPendingFiatLocked(wallet, domain.FiatSubscription, "", plan.Code); ok {
		return existing, nil
	}
	return m.insertFiatLocked(domain.FiatSubscription, "", plan.Code, wallet,
		plan.PriceCents, params.Currency, now)
}

func (m *Memory) insertFiatLocked(
	kind domain.FiatPaymentKind,
	tournamentID string,
	planCode string,
	wallet string,
	amountCents int64,
	currency string,
	now time.Time,
) (domain.FiatPayment, error) {
	id, err := newID()
	if err != nil {
		return domain.FiatPayment{}, err
	}
	payment := domain.FiatPayment{
		ID:           id,
		Provider:     "stripe",
		Kind:         kind,
		TournamentID: tournamentID,
		PlanCode:     planCode,
		Wallet:       wallet,
		AmountCents:  amountCents,
		Currency:     strings.ToLower(currency),
		Status:       domain.FiatPending,
		CreatedAt:    now,
	}
	m.fiatPayments[id] = payment
	return payment, nil
}

func (m *Memory) UpdateFiatCheckout(ctx context.Context, params UpdateFiatCheckoutParams) (domain.FiatPayment, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatPayment{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	payment, ok := m.fiatPayments[params.ID]
	if !ok {
		return domain.FiatPayment{}, ErrNotFound
	}
	if payment.Status != domain.FiatPending {
		return payment, nil
	}
	payment.ProviderSessionID = params.SessionID
	payment.CheckoutURL = params.URL
	m.fiatPayments[payment.ID] = payment
	return payment, nil
}

func (m *Memory) GetFiatPayment(ctx context.Context, id string) (domain.FiatPayment, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatPayment{}, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	payment, ok := m.fiatPayments[id]
	if !ok {
		return domain.FiatPayment{}, ErrNotFound
	}
	return payment, nil
}

func (m *Memory) ConfirmFiatPayment(ctx context.Context, sessionID, paymentIntentID string) (domain.FiatConfirmation, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatConfirmation{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	var payment domain.FiatPayment
	found := false
	for _, candidate := range m.fiatPayments {
		if candidate.ProviderSessionID == sessionID {
			payment = candidate
			found = true
			break
		}
	}
	if !found {
		return domain.FiatConfirmation{}, ErrNotFound
	}
	if payment.Status == domain.FiatPaid {
		return domain.FiatConfirmation{Payment: payment}, nil
	}
	if payment.Status != domain.FiatPending {
		return domain.FiatConfirmation{}, ErrFiatNotPending
	}
	now := m.now()
	payment.ProviderPaymentIntent = paymentIntentID

	if payment.Kind == domain.FiatTournament {
		tournament, ok := m.tournaments[payment.TournamentID]
		if !ok || tournament.Status == domain.TournamentCancelled {
			return m.rejectFiatLocked(payment, "tournament is not available")
		}
		if m.isRegisteredLocked(tournament.ID, payment.Wallet) {
			return m.rejectFiatLocked(payment, "wallet is already registered")
		}
		if m.countRegistrationsLocked(tournament.ID) >= tournament.MaxPlayers {
			return m.rejectFiatLocked(payment, "tournament is full")
		}
		registrationID, err := newID()
		if err != nil {
			return domain.FiatConfirmation{}, err
		}
		registration := domain.Registration{
			ID:            registrationID,
			TournamentID:  tournament.ID,
			Wallet:        payment.Wallet,
			FiatPaymentID: &payment.ID,
			PaymentMethod: "fiat",
			Status:        domain.RegistrationRegistered,
			CreatedAt:     now,
		}
		m.registrations[registration.ID] = registration
		payment.Status = domain.FiatPaid
		payment.PaidAt = &now
		m.fiatPayments[payment.ID] = payment
		return domain.FiatConfirmation{Payment: payment, Registration: &registration}, nil
	}

	plan, ok := m.plans[payment.PlanCode]
	if !ok || !plan.Active {
		return m.rejectFiatLocked(payment, "subscription plan is not available")
	}
	start := now
	if existing, ok := m.subscriptions[payment.Wallet]; ok && existing.ValidUntil.After(start) {
		start = existing.ValidUntil
	}
	subscription := domain.Subscription{
		Wallet:        payment.Wallet,
		Tier:          plan.Code,
		FiatPaymentID: &payment.ID,
		PaymentMethod: "fiat",
		ValidUntil:    start.Add(time.Duration(plan.PeriodDays) * 24 * time.Hour),
		UpdatedAt:     now,
	}
	m.subscriptions[payment.Wallet] = subscription
	payment.Status = domain.FiatPaid
	payment.PaidAt = &now
	m.fiatPayments[payment.ID] = payment
	return domain.FiatConfirmation{Payment: payment, Subscription: &subscription}, nil
}

func (m *Memory) FailFiatPayment(
	ctx context.Context,
	sessionID string,
	status domain.FiatPaymentStatus,
	reason string,
) (domain.FiatPayment, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatPayment{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	for id, payment := range m.fiatPayments {
		if payment.ProviderSessionID != sessionID {
			continue
		}
		if payment.Status == domain.FiatPending {
			payment.Status = status
			m.fiatPayments[id] = payment
		}
		return payment, nil
	}
	return domain.FiatPayment{}, ErrNotFound
}

func (m *Memory) UpdateFiatStatusByPaymentIntent(
	ctx context.Context,
	paymentIntentID string,
	status domain.FiatPaymentStatus,
) (domain.FiatPayment, error) {
	if err := ctx.Err(); err != nil {
		return domain.FiatPayment{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	for id, payment := range m.fiatPayments {
		if payment.ProviderPaymentIntent == paymentIntentID {
			payment.Status = status
			m.fiatPayments[id] = payment
			return payment, nil
		}
	}
	return domain.FiatPayment{}, ErrNotFound
}

func (m *Memory) rejectFiatLocked(payment domain.FiatPayment, reason string) (domain.FiatConfirmation, error) {
	payment.Status = domain.FiatRefundPending
	m.fiatPayments[payment.ID] = payment
	return domain.FiatConfirmation{Payment: payment, Reason: reason}, nil
}

func (m *Memory) findPendingFiatLocked(
	wallet string,
	kind domain.FiatPaymentKind,
	tournamentID string,
	planCode string,
) (domain.FiatPayment, bool) {
	for _, payment := range m.fiatPayments {
		if payment.Wallet != wallet || payment.Kind != kind || payment.Status != domain.FiatPending {
			continue
		}
		if kind == domain.FiatTournament && payment.TournamentID == tournamentID {
			return payment, true
		}
		if kind == domain.FiatSubscription && payment.PlanCode == planCode {
			return payment, true
		}
	}
	return domain.FiatPayment{}, false
}

func (m *Memory) countPendingFiatLocked(tournamentID string) int {
	count := 0
	for _, payment := range m.fiatPayments {
		if payment.Kind == domain.FiatTournament && payment.TournamentID == tournamentID &&
			payment.Status == domain.FiatPending {
			count++
		}
	}
	return count
}

func (m *Memory) ConfirmEvent(ctx context.Context, event domain.ChainEvent) (domain.Confirmation, error) {
	if err := ctx.Err(); err != nil {
		return domain.Confirmation{}, err
	}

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

	m.mu.Lock()
	defer m.mu.Unlock()

	existing, exists := m.events[event.TxHash]
	if exists {
		if existing.Status != domain.EventConfirmed ||
			existing.MatchStatus != domain.MatchUnmatched {
			return domain.Confirmation{Inserted: false, Event: existing}, nil
		}
		return m.matchLocked(existing, false)
	}

	now := m.now()
	event.Status = domain.EventConfirmed
	event.MatchStatus = domain.MatchUnmatched
	event.CreatedAt = now
	event.ConfirmedAt = now
	m.events[event.TxHash] = event
	return m.matchLocked(event, true)
}

// matchLocked concilia un evento ya insertado. Si el proceso cayó entre el insert y la
// conciliación, un reintento con el mismo tx_hash puede completar la inscripción sin duplicar.
func (m *Memory) matchLocked(event domain.ChainEvent, inserted bool) (domain.Confirmation, error) {
	if event.CreatedAt.IsZero() {
		event.CreatedAt = m.now()
	}
	if event.ConfirmedAt.IsZero() {
		event.ConfirmedAt = event.CreatedAt
	}
	referenceTime := event.CreatedAt

	var match *domain.PaymentIntent
	earliestExpiry := referenceTime.Add(-IntentMatchGrace)
	for _, intent := range m.intents {
		if intent.Status != domain.IntentOpen || intent.Wallet != event.From ||
			intent.AmountMicroUSDC != event.AmountMicroUSDC ||
			intent.CreatedAt.After(referenceTime) ||
			!intent.ExpiresAt.After(earliestExpiry) {
			continue
		}
		if match == nil || intent.CreatedAt.Before(match.CreatedAt) {
			copied := intent
			match = &copied
		}
	}

	if match == nil {
		m.events[event.TxHash] = event
		return domain.Confirmation{Inserted: inserted, Event: event}, nil
	}

	now := m.now()
	intentID := match.ID
	event.IntentID = &intentID

	switch intentKind(*match) {
	case domain.PaymentIntentSubscription:
		return m.applySubscriptionLocked(event, match, inserted, now)
	case domain.PaymentIntentTournament:
		return m.applyTournamentLocked(event, match, inserted, now)
	default:
		return m.rejectLocked(event, *match, "unknown intent kind", inserted)
	}
}

func (m *Memory) applyTournamentLocked(
	event domain.ChainEvent,
	match *domain.PaymentIntent,
	inserted bool,
	now time.Time,
) (domain.Confirmation, error) {
	tournament, ok := m.tournaments[match.TournamentID]
	if !ok || tournament.Status != domain.TournamentOpen || !tournament.StartsAt.After(now) {
		return m.rejectLocked(event, *match, "tournament is not open", inserted)
	}
	if m.countRegistrationsLocked(tournament.ID) >= tournament.MaxPlayers {
		return m.rejectLocked(event, *match, "tournament is full", inserted)
	}
	if m.isRegisteredLocked(tournament.ID, event.From) {
		return m.rejectLocked(event, *match, "wallet is already registered", inserted)
	}

	registrationID, idErr := newID()
	if idErr != nil {
		return domain.Confirmation{}, idErr
	}
	registration := domain.Registration{
		ID:            registrationID,
		TournamentID:  tournament.ID,
		Wallet:        event.From,
		TxHash:        event.TxHash,
		PaymentMethod: "crypto",
		Status:        domain.RegistrationRegistered,
		CreatedAt:     now,
	}
	m.registrations[registration.ID] = registration

	match.Status = domain.IntentMatched
	match.MatchedTxHash = &event.TxHash
	match.MatchedAt = &now
	m.intents[match.ID] = *match

	event.MatchStatus = domain.MatchMatched
	m.events[event.TxHash] = event

	return domain.Confirmation{
		Inserted:     inserted,
		Event:        event,
		Intent:       match,
		Registration: &registration,
	}, nil
}

func (m *Memory) applySubscriptionLocked(
	event domain.ChainEvent,
	match *domain.PaymentIntent,
	inserted bool,
	now time.Time,
) (domain.Confirmation, error) {
	plan, ok := m.plans[match.PlanCode]
	if !ok || !plan.Active {
		return m.rejectLocked(event, *match, "subscription plan is not active", inserted)
	}

	start := now
	if existing, ok := m.subscriptions[event.From]; ok && existing.ValidUntil.After(start) {
		start = existing.ValidUntil
	}
	validUntil := start.Add(time.Duration(plan.PeriodDays) * 24 * time.Hour)
	subscription := domain.Subscription{
		Wallet:        event.From,
		Tier:          plan.Code,
		TxHash:        event.TxHash,
		PaymentMethod: "crypto",
		ValidUntil:    validUntil,
		UpdatedAt:     now,
	}
	m.subscriptions[event.From] = subscription

	match.Status = domain.IntentMatched
	match.MatchedTxHash = &event.TxHash
	match.MatchedAt = &now
	m.intents[match.ID] = *match

	event.MatchStatus = domain.MatchMatched
	m.events[event.TxHash] = event

	return domain.Confirmation{
		Inserted:     inserted,
		Event:        event,
		Intent:       match,
		Subscription: &subscription,
	}, nil
}

func (m *Memory) GetEvent(ctx context.Context, txHash string) (domain.ChainEvent, error) {
	if err := ctx.Err(); err != nil {
		return domain.ChainEvent{}, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	event, ok := m.events[strings.ToLower(strings.TrimSpace(txHash))]
	if !ok {
		return domain.ChainEvent{}, ErrNotFound
	}
	return event, nil
}

func (m *Memory) Escrow(ctx context.Context) (domain.Escrow, error) {
	if err := ctx.Err(); err != nil {
		return domain.Escrow{}, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	var inflow int64
	for _, event := range m.events {
		if event.Status == domain.EventConfirmed {
			inflow += event.AmountMicroUSDC
		}
	}
	var pending int64
	var paidOut int64
	for _, payout := range m.payouts {
		switch payout.Status {
		case domain.PayoutProposed, domain.PayoutApproved:
			pending += payout.AmountMicroUSDC
		case domain.PayoutSent:
			paidOut += payout.AmountMicroUSDC
		}
	}
	return domain.Escrow{
		AvailableMicroUSDC: inflow - pending - paidOut,
		PendingMicroUSDC:   pending,
		PaidOutMicroUSDC:   paidOut,
		UpdatedAt:          m.now(),
	}, nil
}

func (m *Memory) GetSubscription(ctx context.Context, wallet string) (domain.Subscription, error) {
	if err := ctx.Err(); err != nil {
		return domain.Subscription{}, err
	}
	normalized, err := ethaddr.Normalize(wallet)
	if err != nil {
		return domain.Subscription{}, fmt.Errorf("%w: wallet", ErrInvalid)
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	subscription, ok := m.subscriptions[normalized]
	if !ok {
		return domain.Subscription{}, ErrNotFound
	}
	return subscription, nil
}

func (m *Memory) SettleTournament(
	ctx context.Context,
	tournamentID string,
	winners []domain.SettlementWinner,
) ([]domain.PrizePayout, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	tournament, ok := m.tournaments[tournamentID]
	if !ok {
		return nil, ErrNotFound
	}
	if len(winners) == 0 {
		return nil, fmt.Errorf("%w: winners", ErrInvalid)
	}
	seenPlaces := make(map[int]bool, len(winners))
	seenWallets := make(map[string]bool, len(winners))
	clean := make([]domain.SettlementWinner, 0, len(winners))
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
		if !m.isRegisteredLocked(tournamentID, wallet) {
			return nil, ErrWinnerNotRegistered
		}
		seenPlaces[winner.Place] = true
		seenWallets[wallet] = true
		clean = append(clean, domain.SettlementWinner{Place: winner.Place, Wallet: wallet})
	}
	sort.Slice(clean, func(i, j int) bool { return clean[i].Place < clean[j].Place })

	count := m.countRegistrationsLocked(tournamentID)
	if count == 0 {
		return nil, fmt.Errorf("%w: no registrations", ErrInvalid)
	}
	for _, payout := range m.payouts {
		if payout.TournamentID == tournamentID &&
			(payout.Status == domain.PayoutApproved || payout.Status == domain.PayoutSent) {
			return nil, ErrPayoutLocked
		}
	}
	total := int64(count) * tournament.EntryFeeMicroUSDC
	split, err := prizes.SplitPool(total)
	if err != nil {
		return nil, err
	}
	podium, err := prizes.SplitPodium(split.PrizesMicroUSDC)
	if err != nil {
		return nil, err
	}
	for id, payout := range m.payouts {
		if payout.TournamentID == tournamentID && payout.Status == domain.PayoutProposed {
			delete(m.payouts, id)
		}
	}

	now := m.now()
	out := make([]domain.PrizePayout, 0, len(clean))
	for _, winner := range clean {
		id, err := newID()
		if err != nil {
			return nil, err
		}
		payout := domain.PrizePayout{
			ID:              id,
			TournamentID:    tournamentID,
			Place:           winner.Place,
			Wallet:          winner.Wallet,
			AmountMicroUSDC: podiumAmount(winner.Place, podium),
			Status:          domain.PayoutProposed,
			CreatedAt:       now,
		}
		m.payouts[id] = payout
		out = append(out, payout)
	}
	return out, nil
}

func (m *Memory) ListPayouts(ctx context.Context, tournamentID string) ([]domain.PrizePayout, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	if _, ok := m.tournaments[tournamentID]; !ok {
		return nil, ErrNotFound
	}
	out := make([]domain.PrizePayout, 0)
	for _, payout := range m.payouts {
		if payout.TournamentID == tournamentID {
			out = append(out, payout)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Place < out[j].Place })
	return out, nil
}

func (m *Memory) MarkPayoutSent(ctx context.Context, payoutID string, txHash string) (domain.PrizePayout, error) {
	if err := ctx.Err(); err != nil {
		return domain.PrizePayout{}, err
	}
	txHash = strings.ToLower(strings.TrimSpace(txHash))
	if len(txHash) != 66 || !strings.HasPrefix(txHash, "0x") {
		return domain.PrizePayout{}, fmt.Errorf("%w: tx hash", ErrInvalid)
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	payout, ok := m.payouts[payoutID]
	if !ok {
		return domain.PrizePayout{}, ErrNotFound
	}
	if payout.Status == domain.PayoutSent {
		return payout, nil
	}
	if payout.Status != domain.PayoutProposed && payout.Status != domain.PayoutApproved {
		return domain.PrizePayout{}, ErrPayoutLocked
	}
	payout.Status = domain.PayoutSent
	payout.TxHash = &txHash
	now := m.now()
	payout.ApprovedAt = &now
	m.payouts[payoutID] = payout
	return payout, nil
}

func (m *Memory) GetCursor(ctx context.Context) (uint64, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.cursor, nil
}

func (m *Memory) SetCursor(ctx context.Context, block uint64) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.cursor = block
	return nil
}

func (m *Memory) BeginScan(ctx context.Context, fromBlock, toBlock uint64) (uint64, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	if toBlock < fromBlock {
		return 0, fmt.Errorf("%w: rango de escaneo", ErrInvalid)
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	id := uint64(len(m.scans) + 1)
	m.scans = append(m.scans, memoryScan{intent: ScanIntent{ID: id, FromBlock: fromBlock, ToBlock: toBlock}})
	return id, nil
}

func (m *Memory) CompleteScan(ctx context.Context, id uint64) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if id == 0 || id > uint64(len(m.scans)) {
		return ErrNotFound
	}
	m.scans[id-1].done = true
	return nil
}

func (m *Memory) PendingScans(ctx context.Context) ([]ScanIntent, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]ScanIntent, 0)
	for _, scan := range m.scans {
		if !scan.done {
			out = append(out, scan.intent)
		}
	}
	return out, nil
}

func (m *Memory) rejectLocked(event domain.ChainEvent, intent domain.PaymentIntent, reason string, inserted bool) (domain.Confirmation, error) {
	intent.Status = domain.IntentCancelled
	m.intents[intent.ID] = intent
	event.MatchStatus = domain.MatchRejected
	m.events[event.TxHash] = event
	return domain.Confirmation{
		Inserted: inserted,
		Event:    event,
		Intent:   &intent,
		Reason:   reason,
	}, nil
}

func (m *Memory) countRegistrationsLocked(tournamentID string) int {
	count := 0
	for _, registration := range m.registrations {
		if registration.TournamentID == tournamentID {
			count++
		}
	}
	return count
}

func (m *Memory) isRegisteredLocked(tournamentID, wallet string) bool {
	for _, registration := range m.registrations {
		if registration.TournamentID == tournamentID && registration.Wallet == wallet {
			return true
		}
	}
	return false
}

func (m *Memory) openIntentAmountExistsLocked(wallet string, amount int64, now time.Time) bool {
	for _, intent := range m.intents {
		if intent.Status == domain.IntentOpen && intent.Wallet == wallet &&
			intent.AmountMicroUSDC == amount && intent.ExpiresAt.After(now) {
			return true
		}
	}
	return false
}

func (m *Memory) countOpenIntentsLocked(tournamentID string, now time.Time) int {
	count := 0
	for _, intent := range m.intents {
		if intent.Status == domain.IntentOpen && intent.TournamentID == tournamentID &&
			intent.ExpiresAt.After(now) {
			count++
		}
	}
	return count
}

func (m *Memory) countOpenIntentsForWalletLocked(wallet string, now time.Time) int {
	count := 0
	for _, intent := range m.intents {
		if intent.Status == domain.IntentOpen && intent.Wallet == wallet &&
			intent.ExpiresAt.After(now) {
			count++
		}
	}
	return count
}

func newID() (string, error) {
	var bytes [16]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "", fmt.Errorf("generate id: %w", err)
	}
	bytes[6] = (bytes[6] & 0x0f) | 0x40
	bytes[8] = (bytes[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", bytes[0:4], bytes[4:6], bytes[6:8], bytes[8:10], bytes[10:16]), nil
}

func intentKind(intent domain.PaymentIntent) domain.PaymentIntentKind {
	if intent.Kind == "" {
		return domain.PaymentIntentTournament
	}
	return intent.Kind
}

func podiumAmount(place int, podium prizes.Podium) int64 {
	switch place {
	case 1:
		return podium.FirstMicroUSDC
	case 2:
		return podium.SecondMicroUSDC
	case 3:
		return podium.ThirdMicroUSDC
	default:
		return 0
	}
}
