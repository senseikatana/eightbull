import type { Economics, PublicConfig } from '../lib/api'
import { formatPercent } from '../lib/format'

type EconomicsSectionProps = {
  config: PublicConfig | null
  economics: Economics | null
}

export function EconomicsSection({ config, economics }: EconomicsSectionProps) {
  const policy = economics ?? config?.economics ?? null

  return (
    <section className="section" id="economia">
      <div className="section-heading">
        <p className="eyebrow">Economía transparente</p>
        <h2>Todo el mundo ve el reparto antes de pagar.</h2>
        <p>
          El porcentaje vive en una sola política del backend. La web lo consume por API; no hay
          copias escondidas en el frontend ni en los handlers.
        </p>
      </div>

      <div className="economics-grid">
        <article className="economics-card economics-prizes">
          <span className="economics-percent">
            {policy ? formatPercent(policy.prizeBasisPoints) : '—'}
          </span>
          <h3>Premios</h3>
          <p>
            Se reparte entre el podio. El prize pool solo se promete sobre inscripciones
            confirmadas, nunca sobre intenciones de pago.
          </p>
          {policy && (
            <p className="podium">
              Podio: {policy.podiumBasisPoints.map((points) => formatPercent(points)).join(' · ')}
            </p>
          )}
        </article>

        <article className="economics-card">
          <span className="economics-percent">
            {policy ? formatPercent(policy.operationsBasisPoints) : '—'}
          </span>
          <h3>Operaciones</h3>
          <p>
            RPC, hosting, soporte, conciliación y adquisición de locales. Es el margen bruto del
            negocio, antes de costes fijos y legales.
          </p>
        </article>

        <article className="economics-card">
          <span className="economics-percent">
            {policy ? formatPercent(policy.communityBasisPoints) : '—'}
          </span>
          <h3>Fondo comunitario</h3>
          <p>
            Fondo separado para mesas, material y becas de entrada. Su uso debe quedar auditado y
            no se mezcla con la tesorería operativa.
          </p>
        </article>
      </div>

      <div className="economics-note">
        <strong>No custodial.</strong> La wallet firma en el cliente. El backend verifica la
        transferencia y espera {config?.requiredConfirmations ?? 12} confirmaciones; los premios se
        pagan con multisig + hardware wallet, fuera del software.
      </div>
    </section>
  )
}
