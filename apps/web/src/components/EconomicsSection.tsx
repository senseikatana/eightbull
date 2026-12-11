import type { Economics, PublicConfig } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatPercent } from '../lib/format'

type EconomicsSectionProps = {
  config: PublicConfig | null
  economics: Economics | null
}

export function EconomicsSection({ config, economics }: EconomicsSectionProps) {
  const { t, locale } = useI18n()
  const policy = economics ?? config?.economics ?? null

  return (
    <section className="section" id="economia">
      <div className="section-heading">
        <p className="eyebrow">{t('economia.eyebrow')}</p>
        <h2>{t('economia.heading')}</h2>
        <p>{t('economia.intro')}</p>
      </div>

      <div className="economics-grid">
        <article className="economics-card economics-prizes">
          <span className="economics-percent">
            {policy ? formatPercent(policy.prizeBasisPoints, locale) : '—'}
          </span>
          <h3>{t('economia.premios')}</h3>
          <p>{t('economia.premios.cuerpo')}</p>
          {policy && (
            <p className="podium">
              {t('economia.podio')}{' '}
              {policy.podiumBasisPoints.map((points) => formatPercent(points, locale)).join(' · ')}
            </p>
          )}
        </article>

        <article className="economics-card">
          <span className="economics-percent">
            {policy ? formatPercent(policy.operationsBasisPoints, locale) : '—'}
          </span>
          <h3>{t('economia.operaciones')}</h3>
          <p>{t('economia.operaciones.cuerpo')}</p>
        </article>

        <article className="economics-card">
          <span className="economics-percent">
            {policy ? formatPercent(policy.communityBasisPoints, locale) : '—'}
          </span>
          <h3>{t('economia.fondo')}</h3>
          <p>{t('economia.fondo.cuerpo')}</p>
        </article>
      </div>

      <div className="economics-note">
        {t('economia.nota', { confirmations: config?.requiredConfirmations ?? 12 })}
      </div>
    </section>
  )
}
