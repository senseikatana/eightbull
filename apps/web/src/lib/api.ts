export type Game = 'eight_ball' | 'darts_501' | 'darts_cricket'

export type TournamentStatus = 'draft' | 'open' | 'live' | 'finished' | 'cancelled'

export type Tournament = {
  id: string
  slug: string
  name: string
  game: Game
  entryFeeMicroUsdc: number
  cardPriceCents?: number
  maxPlayers: number
  registeredPlayers: number
  status: TournamentStatus
  startsAt: string
  createdAt: string
}

export type Economics = {
  prizeBasisPoints: number
  operationsBasisPoints: number
  communityBasisPoints: number
  podiumBasisPoints: [number, number, number]
}

export type PublicConfig = {
  chainId: number
  usdcAddress: string
  treasuryAddress: string
  requiredConfirmations: number
  paymentsEnabled: boolean
  cardPaymentsEnabled: boolean
  fiatCurrency: string
  economics: Economics
  intentTtlSeconds: number
}

export type PaymentIntentStatus = 'open' | 'matched' | 'expired' | 'cancelled'

export type PaymentIntentKind = 'tournament' | 'subscription'

export type PaymentIntent = {
  id: string
  kind: PaymentIntentKind
  tournamentId?: string
  planCode?: string
  periodDays?: number
  wallet: string
  amountMicroUsdc: number
  status: PaymentIntentStatus
  createdAt: string
  expiresAt: string
  matchedTxHash?: string
  matchedAt?: string
  tournamentName?: string
  planName?: string
  chainId: number
  tokenAddress: string
  treasuryAddress: string
}

export type SubscriptionPlan = {
  code: string
  name: string
  description: string
  priceMicroUsdc: number
  priceCents?: number
  periodDays: number
  active: boolean
  createdAt: string
}

export type FiatPaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refund_pending'
  | 'refunded'
  | 'disputed'

export type FiatPayment = {
  id: string
  provider: string
  kind: 'tournament' | 'subscription'
  tournamentId?: string
  planCode?: string
  wallet: string
  amountCents: number
  currency: string
  status: FiatPaymentStatus
  checkoutUrl?: string
  createdAt: string
  paidAt?: string
}

export type FiatCheckout = {
  paymentId: string
  checkoutUrl: string
  amountCents: number
  currency: string
}

export type Subscription = {
  wallet: string
  tier: string
  txHash: string
  validUntil: string
  updatedAt: string
}

export type Registration = {
  id: string
  tournamentId: string
  wallet: string
  txHash: string
  status: 'registered' | 'eliminated' | 'winner'
  seed?: number
  createdAt: string
}

const API_URL = (import.meta.env.VITE_API_URL?.trim() || 'http://localhost:8080').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    let code = 'http_error'
    let message = `Error HTTP ${response.status}`
    try {
      const payload = (await response.json()) as {
        error?: { code?: string; message?: string }
      }
      if (payload.error?.code) code = payload.error.code
      if (payload.error?.message) message = payload.error.message
    } catch {
      // El cuerpo puede no ser JSON; conservamos el mensaje genérico.
    }
    throw new ApiError(response.status, code, message)
  }

  return (await response.json()) as T
}

export function getPublicConfig(): Promise<PublicConfig> {
  return apiFetch<PublicConfig>('/v1/config')
}

export async function getTournaments(): Promise<Tournament[]> {
  const payload = await apiFetch<{ tournaments: Tournament[] }>('/v1/tournaments')
  return payload.tournaments
}

export function createPaymentIntent(tournamentId: string, wallet: string): Promise<PaymentIntent> {
  return apiFetch<PaymentIntent>('/v1/payment-intents', {
    method: 'POST',
    body: JSON.stringify({ tournamentId, wallet }),
  })
}

export function getPaymentIntent(id: string): Promise<PaymentIntent> {
  return apiFetch<PaymentIntent>(`/v1/payment-intents/${encodeURIComponent(id)}`)
}

export async function getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const payload = await apiFetch<{ plans: SubscriptionPlan[] }>('/v1/subscription-plans')
  return payload.plans
}

export function createSubscriptionIntent(planCode: string, wallet: string): Promise<PaymentIntent> {
  return apiFetch<PaymentIntent>('/v1/subscription-intents', {
    method: 'POST',
    body: JSON.stringify({ planCode, wallet }),
  })
}

export function getSubscription(wallet: string): Promise<Subscription> {
  return apiFetch<Subscription>(`/v1/wallets/${encodeURIComponent(wallet)}/subscription`)
}

export function createFiatTournamentCheckout(
  tournamentId: string,
  wallet: string,
): Promise<FiatCheckout> {
  return apiFetch<FiatCheckout>('/v1/fiat/tournament-checkout', {
    method: 'POST',
    body: JSON.stringify({ tournamentId, wallet }),
  })
}

export function createFiatSubscriptionCheckout(
  planCode: string,
  wallet: string,
): Promise<FiatCheckout> {
  return apiFetch<FiatCheckout>('/v1/fiat/subscription-checkout', {
    method: 'POST',
    body: JSON.stringify({ planCode, wallet }),
  })
}

export function getFiatPayment(id: string): Promise<FiatPayment> {
  return apiFetch<FiatPayment>(`/v1/fiat/payments/${encodeURIComponent(id)}`)
}

export function explorerTxUrl(chainId: number, txHash: string): string {
  const base = chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org'
  return `${base}/tx/${txHash}`
}
