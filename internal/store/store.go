package store

import (
	"context"
	"errors"
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

var (
	ErrNotFound             = errors.New("not found")
	ErrConflict             = errors.New("conflict")
	ErrInvalid              = errors.New("invalid input")
	ErrTournamentNotOpen    = errors.New("tournament is not open")
	ErrTournamentFull       = errors.New("tournament is full")
	ErrAlreadyRegistered    = errors.New("wallet is already registered")
	ErrTooManyOpenIntents   = errors.New("too many open payment intents")
	ErrPlanNotFound         = errors.New("subscription plan not found")
	ErrPayoutLocked         = errors.New("payout is already approved or sent")
	ErrWinnerNotRegistered  = errors.New("winner is not registered in the tournament")
	ErrCardPriceUnavailable = errors.New("card price is not configured")
	ErrFiatNotPending       = errors.New("fiat payment is not pending")
)

const (
	DefaultIntentTTL        = 30 * time.Minute
	IntentMatchGrace        = 10 * time.Minute
	MaxOpenIntentsPerWallet = 3
)

type CreatePaymentIntentParams struct {
	Kind         domain.PaymentIntentKind
	TournamentID string
	PlanCode     string
	Wallet       string
	Now          time.Time
	TTL          time.Duration
}

type CreateFiatPaymentParams struct {
	Kind         domain.FiatPaymentKind
	TournamentID string
	PlanCode     string
	Wallet       string
	Currency     string
	Now          time.Time
}

type UpdateFiatCheckoutParams struct {
	ID        string
	SessionID string
	URL       string
}

// ScanIntent es una intención persistida de escanear un rango de bloques (WAL del indexer). Se crea
// antes de consultar el RPC y se completa cuando el rango está aplicado y el cursor avanzado.
type ScanIntent struct {
	ID        uint64
	FromBlock uint64
	ToBlock   uint64
}

// Store es la frontera de persistencia. Las escrituras de negocio ocurren en ConfirmEvent,
// que debe ser atómica e idempotente por tx_hash.
type Store interface {
	Ping(ctx context.Context) error
	Close()

	ListTournaments(ctx context.Context) ([]domain.Tournament, error)
	GetTournament(ctx context.Context, id string) (domain.Tournament, error)
	ListBracket(ctx context.Context, tournamentID string) ([]domain.Registration, error)
	ListSubscriptionPlans(ctx context.Context) ([]domain.SubscriptionPlan, error)

	CreatePaymentIntent(ctx context.Context, params CreatePaymentIntentParams) (domain.PaymentIntent, error)
	GetPaymentIntent(ctx context.Context, id string) (domain.PaymentIntent, error)

	CreateFiatPayment(ctx context.Context, params CreateFiatPaymentParams) (domain.FiatPayment, error)
	UpdateFiatCheckout(ctx context.Context, params UpdateFiatCheckoutParams) (domain.FiatPayment, error)
	GetFiatPayment(ctx context.Context, id string) (domain.FiatPayment, error)
	ConfirmFiatPayment(ctx context.Context, sessionID, paymentIntentID string) (domain.FiatConfirmation, error)
	FailFiatPayment(ctx context.Context, sessionID string, status domain.FiatPaymentStatus, reason string) (domain.FiatPayment, error)
	UpdateFiatStatusByPaymentIntent(ctx context.Context, paymentIntentID string, status domain.FiatPaymentStatus) (domain.FiatPayment, error)

	ConfirmEvent(ctx context.Context, event domain.ChainEvent) (domain.Confirmation, error)
	GetEvent(ctx context.Context, txHash string) (domain.ChainEvent, error)

	Escrow(ctx context.Context) (domain.Escrow, error)
	GetSubscription(ctx context.Context, wallet string) (domain.Subscription, error)

	SettleTournament(ctx context.Context, tournamentID string, winners []domain.SettlementWinner) ([]domain.PrizePayout, error)
	ListPayouts(ctx context.Context, tournamentID string) ([]domain.PrizePayout, error)
	MarkPayoutSent(ctx context.Context, payoutID string, txHash string) (domain.PrizePayout, error)

	GetCursor(ctx context.Context) (uint64, error)
	SetCursor(ctx context.Context, block uint64) error

	BeginScan(ctx context.Context, fromBlock, toBlock uint64) (uint64, error)
	CompleteScan(ctx context.Context, id uint64) error
	PendingScans(ctx context.Context) ([]ScanIntent, error)
}
