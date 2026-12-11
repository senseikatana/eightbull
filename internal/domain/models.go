package domain

import "time"

type Game string

const (
	GameEightBall    Game = "eight_ball"
	GameDarts501     Game = "darts_501"
	GameDartsCricket Game = "darts_cricket"
)

func (g Game) Valid() bool {
	switch g {
	case GameEightBall, GameDarts501, GameDartsCricket:
		return true
	default:
		return false
	}
}

type TournamentStatus string

const (
	TournamentDraft     TournamentStatus = "draft"
	TournamentOpen      TournamentStatus = "open"
	TournamentLive      TournamentStatus = "live"
	TournamentFinished  TournamentStatus = "finished"
	TournamentCancelled TournamentStatus = "cancelled"
)

type Tournament struct {
	ID                string           `json:"id"`
	Slug              string           `json:"slug"`
	Name              string           `json:"name"`
	Game              Game             `json:"game"`
	EntryFeeMicroUSDC int64            `json:"entryFeeMicroUsdc"`
	CardPriceCents    int64            `json:"cardPriceCents,omitempty"`
	MaxPlayers        int              `json:"maxPlayers"`
	RegisteredPlayers int              `json:"registeredPlayers"`
	Status            TournamentStatus `json:"status"`
	StartsAt          time.Time        `json:"startsAt"`
	CreatedAt         time.Time        `json:"createdAt"`
}

type RegistrationStatus string

const (
	RegistrationRegistered RegistrationStatus = "registered"
	RegistrationEliminated RegistrationStatus = "eliminated"
	RegistrationWinner     RegistrationStatus = "winner"
)

type Registration struct {
	ID            string             `json:"id"`
	TournamentID  string             `json:"tournamentId"`
	Wallet        string             `json:"wallet"`
	TxHash        string             `json:"txHash,omitempty"`
	FiatPaymentID *string            `json:"fiatPaymentId,omitempty"`
	PaymentMethod string             `json:"paymentMethod"`
	Status        RegistrationStatus `json:"status"`
	Seed          *int               `json:"seed,omitempty"`
	CreatedAt     time.Time          `json:"createdAt"`
}

type EventStatus string

const (
	EventConfirmed EventStatus = "confirmed"
	EventOrphaned  EventStatus = "orphaned"
)

type MatchStatus string

const (
	MatchUnmatched MatchStatus = "unmatched"
	MatchMatched   MatchStatus = "matched"
	MatchRejected  MatchStatus = "rejected"
)

type ChainEvent struct {
	TxHash          string      `json:"txHash"`
	LogIndex        int         `json:"logIndex"`
	From            string      `json:"from"`
	To              string      `json:"to"`
	Token           string      `json:"token"`
	AmountMicroUSDC int64       `json:"amountMicroUsdc"`
	BlockNumber     uint64      `json:"blockNumber"`
	BlockHash       string      `json:"blockHash"`
	Confirmations   uint64      `json:"confirmations"`
	Status          EventStatus `json:"status"`
	MatchStatus     MatchStatus `json:"matchStatus"`
	IntentID        *string     `json:"intentId,omitempty"`
	CreatedAt       time.Time   `json:"createdAt"`
	ConfirmedAt     time.Time   `json:"confirmedAt"`
}

type PaymentIntentStatus string

const (
	IntentOpen      PaymentIntentStatus = "open"
	IntentMatched   PaymentIntentStatus = "matched"
	IntentExpired   PaymentIntentStatus = "expired"
	IntentCancelled PaymentIntentStatus = "cancelled"
)

type PaymentIntentKind string

const (
	PaymentIntentTournament   PaymentIntentKind = "tournament"
	PaymentIntentSubscription PaymentIntentKind = "subscription"
)

type PaymentIntent struct {
	ID              string              `json:"id"`
	Kind            PaymentIntentKind   `json:"kind"`
	TournamentID    string              `json:"tournamentId,omitempty"`
	PlanCode        string              `json:"planCode,omitempty"`
	PeriodDays      int                 `json:"periodDays,omitempty"`
	Wallet          string              `json:"wallet"`
	AmountMicroUSDC int64               `json:"amountMicroUsdc"`
	Status          PaymentIntentStatus `json:"status"`
	CreatedAt       time.Time           `json:"createdAt"`
	ExpiresAt       time.Time           `json:"expiresAt"`
	MatchedTxHash   *string             `json:"matchedTxHash,omitempty"`
	MatchedAt       *time.Time          `json:"matchedAt,omitempty"`
}

type SubscriptionPlan struct {
	Code           string    `json:"code"`
	Name           string    `json:"name"`
	Description    string    `json:"description"`
	PriceMicroUSDC int64     `json:"priceMicroUsdc"`
	PriceCents     int64     `json:"priceCents,omitempty"`
	PeriodDays     int       `json:"periodDays"`
	Active         bool      `json:"active"`
	CreatedAt      time.Time `json:"createdAt"`
}

type Subscription struct {
	Wallet        string    `json:"wallet"`
	Tier          string    `json:"tier"`
	TxHash        string    `json:"txHash,omitempty"`
	FiatPaymentID *string   `json:"fiatPaymentId,omitempty"`
	PaymentMethod string    `json:"paymentMethod"`
	ValidUntil    time.Time `json:"validUntil"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

type FiatPaymentKind string

const (
	FiatTournament   FiatPaymentKind = "tournament"
	FiatSubscription FiatPaymentKind = "subscription"
)

type FiatPaymentStatus string

const (
	FiatPending       FiatPaymentStatus = "pending"
	FiatPaid          FiatPaymentStatus = "paid"
	FiatFailed        FiatPaymentStatus = "failed"
	FiatExpired       FiatPaymentStatus = "expired"
	FiatRefundPending FiatPaymentStatus = "refund_pending"
	FiatRefunded      FiatPaymentStatus = "refunded"
	FiatDisputed      FiatPaymentStatus = "disputed"
)

type FiatPayment struct {
	ID                    string            `json:"id"`
	Provider              string            `json:"provider"`
	Kind                  FiatPaymentKind   `json:"kind"`
	TournamentID          string            `json:"tournamentId,omitempty"`
	PlanCode              string            `json:"planCode,omitempty"`
	Wallet                string            `json:"wallet"`
	AmountCents           int64             `json:"amountCents"`
	Currency              string            `json:"currency"`
	Status                FiatPaymentStatus `json:"status"`
	ProviderSessionID     string            `json:"providerSessionId,omitempty"`
	ProviderPaymentIntent string            `json:"providerPaymentIntentId,omitempty"`
	CheckoutURL           string            `json:"checkoutUrl,omitempty"`
	CreatedAt             time.Time         `json:"createdAt"`
	PaidAt                *time.Time        `json:"paidAt,omitempty"`
}

type FiatConfirmation struct {
	Payment      FiatPayment   `json:"payment"`
	Registration *Registration `json:"registration,omitempty"`
	Subscription *Subscription `json:"subscription,omitempty"`
	Reason       string        `json:"reason,omitempty"`
}

type Escrow struct {
	AvailableMicroUSDC int64     `json:"availableMicroUsdc"`
	PendingMicroUSDC   int64     `json:"pendingMicroUsdc"`
	PaidOutMicroUSDC   int64     `json:"paidOutMicroUsdc"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

type PrizePayoutStatus string

const (
	PayoutProposed  PrizePayoutStatus = "proposed"
	PayoutApproved  PrizePayoutStatus = "approved"
	PayoutSent      PrizePayoutStatus = "sent"
	PayoutCancelled PrizePayoutStatus = "cancelled"
)

type PrizePayout struct {
	ID              string            `json:"id"`
	TournamentID    string            `json:"tournamentId"`
	Place           int               `json:"place"`
	Wallet          string            `json:"wallet"`
	AmountMicroUSDC int64             `json:"amountMicroUsdc"`
	Status          PrizePayoutStatus `json:"status"`
	TxHash          *string           `json:"txHash,omitempty"`
	CreatedAt       time.Time         `json:"createdAt"`
	ApprovedAt      *time.Time        `json:"approvedAt,omitempty"`
}

type SettlementWinner struct {
	Place  int    `json:"place"`
	Wallet string `json:"wallet"`
}

type Confirmation struct {
	Inserted     bool           `json:"inserted"`
	Event        ChainEvent     `json:"event"`
	Intent       *PaymentIntent `json:"intent,omitempty"`
	Registration *Registration  `json:"registration,omitempty"`
	Subscription *Subscription  `json:"subscription,omitempty"`
	Reason       string         `json:"reason,omitempty"`
}
