import { useQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import type { Subscription, SubscriptionPlan } from '../lib/api'
import { getSubscription } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatDate, formatUsdc } from '../lib/format'

type SubscriptionSectionProps = {
  plans: SubscriptionPlan[]
  onSubscribe: (plan: SubscriptionPlan) => void
}

export function SubscriptionSection({ plans, onSubscribe }: SubscriptionSectionProps) {
  const { t, locale } = useI18n()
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
        <p className="eyebrow">{t('sub.eyebrow')}</p>
        <h2>{t('sub.heading')}</h2>
        <p>{t('sub.intro')}</p>
      </div>

      {isConnected && subscription && (
        <div className="subscription-current">
          <span>
            {t('sub.planActual')} <strong>{subscription.tier}</strong>
          </span>
          <span>{t('sub.activoHasta', { date: formatDate(subscription.validUntil, locale) })}</span>
        </div>
      )}

      <div className="subscription-grid">
        {plans.map((plan) => (
          <article className="subscription-card" key={plan.code}>
            <div className="subscription-card-head">
              <span className="game-badge game-badge-small">{plan.name}</span>
              <strong>{formatUsdc(plan.priceMicroUsdc, undefined, locale)}</strong>
            </div>
            <p>{plan.description}</p>
            <span className="subscription-period">{t('sub.cada', { days: plan.periodDays })}</span>
            <button
              type="button"
              className="button button-primary button-full"
              onClick={() => onSubscribe(plan)}
            >
              {subscription?.tier === plan.code ? t('sub.renovar') : t('sub.suscribirme')}
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
