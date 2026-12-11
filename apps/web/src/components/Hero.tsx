import type { PublicConfig, Tournament } from '../lib/api'
import { chainLabel, formatUsdc, maxPrizePool } from '../lib/format'
import { walletConfigured } from '../lib/wallet'

type HeroProps = {
  config: PublicConfig | null
  tournaments: Tournament[]
  onPlay: () => void
}

export function Hero({ config, tournaments, onPlay }: HeroProps) {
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
          Billar y dardos · entry fees en USDC · Base
        </p>

        <h1>
          El torneo empieza
          <br />
          <span className="accent">antes de la primera bola.</span>
        </h1>

        <p className="hero-lead">
          Inscripción con wallet, prize pool visible y pagos verificables. El juego ocurre en tu
          local; eightbull se encarga del bracket, del escrow y de que nadie discuta el bote.
        </p>

        <div className="hero-actions">
          <a className="button button-primary" href="#torneos">
            Ver torneos
          </a>
          <button type="button" className="button button-ghost" onClick={onPlay}>
            Mesa de práctica
          </button>
          <a className="button button-ghost" href="#como-funciona">
            Cómo funciona
          </a>
        </div>

        {!walletConfigured && (
          <p className="config-note">
            Modo lectura: falta <code>VITE_REOWN_PROJECT_ID</code> para habilitar la conexión de
            wallet. La API y los torneos siguen funcionando.
          </p>
        )}

        <dl className="hero-stats">
          <div>
            <dt>Torneos abiertos</dt>
            <dd>{openTournaments.length}</dd>
          </div>
          <div>
            <dt>Bote máximo</dt>
            <dd>{config ? formatUsdc(totalPrize, { compact: true }) : '—'}</dd>
          </div>
          <div>
            <dt>Red</dt>
            <dd>{config ? chainLabel(config.chainId) : 'Base'}</dd>
          </div>
          <div>
            <dt>Reparto</dt>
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
          <span className="chip chip-live">Vista previa</span>
          <span className="hero-card-meta">Mesa 04 · 8-ball</span>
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
            <span className="hero-card-label">Ejemplo de bote</span>
            <strong>512.00 USDC</strong>
          </div>
          <div className="hero-card-split">
            <span>80% premios</span>
            <span>15% operaciones</span>
            <span>5% fondo</span>
          </div>
        </div>
      </div>
    </section>
  )
}
