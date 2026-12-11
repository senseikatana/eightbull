import { useQuery } from '@tanstack/react-query'
import type { FiatPayment } from '../lib/api'
import { getFiatPayment } from '../lib/api'
import { formatFiat } from '../lib/format'

export function PaymentResult() {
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
        <p className="eyebrow">{paid ? 'Pago confirmado' : problem ? 'Pago no completado' : 'Pago en proceso'}</p>
        <h1>
          {paid ? 'Todo listo.' : problem ? 'Revisa el pago.' : 'Confirmando con Stripe.'}
        </h1>
        <p className="payment-result-lead">
          {paid
            ? 'Stripe confirmó el pago y eightbull ya lo concilió. Tu plaza o suscripción está activa.'
            : problem
              ? 'No se ha podido completar la operación. Si el banco te cobró, conserva el recibo y contacta con soporte antes de volver a pagar.'
              : 'Stripe está procesando el pago. Esta página se actualiza sola; no cierres el navegador si puedes esperar unos segundos.'}
        </p>

        {payment && (
          <dl className="payment-result-data">
            <div>
              <dt>Importe</dt>
              <dd>{formatFiat(payment.amountCents, payment.currency)}</dd>
            </div>
            <div>
              <dt>Tipo</dt>
              <dd>{payment.kind === 'tournament' ? 'Inscripción a torneo' : 'Suscripción'}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{payment.status}</dd>
            </div>
          </dl>
        )}

        {paymentID === '' && (
          <p className="dialog-message dialog-error">Falta la referencia del pago en la URL.</p>
        )}

        <div className="payment-result-actions">
          <a className="button button-primary" href="/">
            Volver a eightbull
          </a>
          {!paid && !problem && (
            <button
              type="button"
              className="button button-ghost"
              onClick={() => void paymentQuery.refetch()}
            >
              Revisar ahora
            </button>
          )}
        </div>

        <p className="payment-result-note">
          Los datos de tarjeta se gestionan en Stripe. eightbull solo recibe el estado del pago y el
          importe; nunca almacena el número de tarjeta.
        </p>
      </section>
    </main>
  )
}
