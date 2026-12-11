import { useQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import type { Subscription, SubscriptionPlan } from '../lib/api'
import { getSubscription } from '../lib/api'
import { formatDate, formatUsdc } from '../lib/format'

type SubscriptionSectionProps = {
  plans: SubscriptionPlan[]
  onSubscribe: (plan: SubscriptionPlan) => void
}

export function SubscriptionSection({ plans, onSubscribe }: SubscriptionSectionProps) {
  const { address, isConnected } = useAccount()
  const subscriptionQuery = useQuery<Subscription>({
    queryKey: ['subscription', address],
    queryFn: () => getSubscription(address ?? ''),
    enabled: Boolean(address),
    retry: false,
    staleTime: 30_000,
  })
  const subscription = subscriptionQuery.data

  return (
    <section className="section" id="suscripcion">
      <div className="section-heading">
        <p className="eyebrow">Suscripción voluntaria</p>
        <h2>Apoya el club. Sin apuestas, sin letra pequeña.</h2>
        <p>
          La suscripción es opcional y se paga en USDC sobre Base. Financia el fondo comunitario,
          el ranking y las mejoras de la mesa. No promete premios ni rentabilidad.
        </p>
      </div>

      {isConnected && subscription && (
        <div className="subscription-current">
          <span>
            Tu plan actual: <strong>{subscription.tier}</strong>
          </span>
          <span>Activo hasta {formatDate(subscription.validUntil)}</span>
        </div>
      )}

      <div className="subscription-grid">
        {plans.map((plan) => (
          <article className="subscription-card" key={plan.code}>
            <div className="subscription-card-head">
              <span className="game-badge game-badge-small">{plan.name}</span>
              <strong>{formatUsdc(plan.priceMicroUsdc)}</strong>
            </div>
            <p>{plan.description}</p>
            <span className="subscription-period">cada {plan.periodDays} días</span>
            <button
              type="button"
              className="button button-primary button-full"
              onClick={() => onSubscribe(plan)}
            >
              {subscription?.tier === plan.code ? 'Renovar' : 'Suscribirme'}
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
