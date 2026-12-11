import type { PublicConfig, Tournament } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { chainLabel, formatUsdc, maxPrizePool } from '../lib/format'
import { walletConfigured } from '../lib/wallet'

type HeroProps = {
  config: PublicConfig | null
  tournaments: Tournament[]
  onPlay: () => void
}

export function Hero({ config, tournaments, onPlay }: HeroProps) {
  const { t, locale } = useI18n()
  const openTournaments = tournaments.filter(
    (tournament) =>
      tournament.status === 'open' && new Date(tournament.startsAt).getTime() > Date.now(),
  )
  const totalPrize = config
    ? openTournaments.reduce(
        (sum, tournament) => sum + maxPrizePool(tournament, config.economics.prizeBasisPoints),
        0,
      )
    : 0

  return (
    <section className="hero" id="top">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />

      <div className="hero-content">
        <p className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          {t('hero.kicker')}
        </p>

        <h1>
          {t('hero.title1')}
          <br />
          <span className="accent">{t('hero.title2')}</span>
        </h1>

        <p className="hero-lead">{t('hero.lead')}</p>

        <div className="hero-actions">
          <a className="button button-primary" href="#torneos">
            {t('hero.verTorneos')}
          </a>
          <button type="button" className="button button-ghost" onClick={onPlay}>
            {t('hero.mesaPractica')}
          </button>
          <a className="button button-ghost" href="#como-funciona">
            {t('hero.comoFunciona')}
          </a>
        </div>

        {!walletConfigured && (
          <p className="config-note">
            {t('hero.configNote', { code: 'VITE_REOWN_PROJECT_ID' })}
          </p>
        )}

        <dl className="hero-stats">
          <div>
            <dt>{t('hero.stat.abiertos')}</dt>
            <dd>{openTournaments.length}</dd>
          </div>
          <div>
            <dt>{t('hero.stat.bote')}</dt>
            <dd>{config ? formatUsdc(totalPrize, { compact: true }, locale) : '—'}</dd>
          </div>
          <div>
            <dt>{t('hero.stat.red')}</dt>
            <dd>{config ? chainLabel(config.chainId) : 'Base'}</dd>
          </div>
          <div>
            <dt>{t('hero.stat.reparto')}</dt>
            <dd className="hero-stat-compact">
              {config
                ? `${[
                    config.economics.prizeBasisPoints,
                    config.economics.operationsBasisPoints,
                    config.economics.communityBasisPoints,
                  ]
                    .map((points) => Math.round(points / 100))
                    .join(' / ')} %`
                : '—'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="hero-card" aria-hidden="true">
        <div className="hero-card-top">
          <span className="chip chip-live">{t('hero.card.preview')}</span>
          <span className="hero-card-meta">{t('hero.card.mesa')}</span>
        </div>
        <div className="rack">
          <span className="ball ball-8" />
          <span className="ball ball-1" />
          <span className="ball ball-9" />
          <span className="ball ball-2" />
          <span className="ball ball-10" />
          <span className="ball ball-3" />
        </div>
        <div className="hero-card-bottom">
          <div>
            <span className="hero-card-label">{t('hero.card.ejemplo')}</span>
            <strong>512.00 USDC</strong>
          </div>
          <div className="hero-card-split">
            <span>{t('hero.card.premios')}</span>
            <span>{t('hero.card.operaciones')}</span>
            <span>{t('hero.card.fondo')}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
