import { useQuery } from '@tanstack/react-query'
import type { FiatPayment } from '../lib/api'
import { getFiatPayment } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatFiat } from '../lib/format'

export function PaymentResult() {
  const { t, locale } = useI18n()
  const params = new URLSearchParams(window.location.search)
  const paymentID = params.get('fiat') ?? ''
  const cancelled = window.location.pathname.includes('cancelado')

  const paymentQuery = useQuery<FiatPayment>({
    queryKey: ['fiat-payment', paymentID],
    queryFn: () => getFiatPayment(paymentID),
    enabled: paymentID.length > 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'paid' || status === 'failed' || status === 'expired' ? false : 2_000
    },
    retry: 1,
  })

  const payment = paymentQuery.data
  const paid = payment?.status === 'paid'
  const problem =
    cancelled ||
    payment?.status === 'failed' ||
    payment?.status === 'expired' ||
    payment?.status === 'refund_pending' ||
    payment?.status === 'refunded' ||
    payment?.status === 'disputed'

  return (
    <main className="payment-result">
      <section className="payment-result-card">
        <p className="eyebrow">
          {paid ? t('result.confirmado') : problem ? t('result.noCompletado') : t('result.enProceso')}
        </p>
        <h1>
          {paid ? t('result.tituloOk') : problem ? t('result.tituloMal') : t('result.tituloProceso')}
        </h1>
        <p className="payment-result-lead">
          {paid
            ? t('result.leadOk')
            : problem
              ? t('result.leadMal')
              : t('result.leadProceso')}
        </p>

        {payment && (
          <dl className="payment-result-data">
            <div>
              <dt>{t('result.importe')}</dt>
              <dd>{formatFiat(payment.amountCents, payment.currency, locale)}</dd>
            </div>
            <div>
              <dt>{t('result.tipo')}</dt>
              <dd>
                {payment.kind === 'tournament' ? t('result.tipoTorneo') : t('result.tipoSub')}
              </dd>
            </div>
            <div>
              <dt>{t('result.estado')}</dt>
              <dd>{payment.status}</dd>
            </div>
          </dl>
        )}

        {paymentID === '' && (
          <p className="dialog-message dialog-error">{t('result.sinReferencia')}</p>
        )}

        <div className="payment-result-actions">
          <a className="button button-primary" href="/">
            {t('result.volver')}
          </a>
          {!paid && !problem && (
            <button
              type="button"
              className="button button-ghost"
              onClick={() => void paymentQuery.refetch()}
            >
              {t('result.revisar')}
            </button>
          )}
        </div>

        <p className="payment-result-note">{t('result.nota')}</p>
      </section>
    </main>
  )
}
