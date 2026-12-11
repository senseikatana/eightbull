import type { Economics, Tournament } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatDate, formatUsdc, gameIcon, gameLabel, maxPrizePool } from '../lib/format'

type TournamentCardProps = {
  tournament: Tournament
  economics: Economics | null
  onRegister: (tournament: Tournament) => void
}

export function TournamentCard({ tournament, economics, onRegister }: TournamentCardProps) {
  const { t, locale } = useI18n()
  const full = tournament.registeredPlayers >= tournament.maxPlayers
  const open = tournament.status === 'open' && new Date(tournament.startsAt).getTime() > Date.now()
  const progress = Math.min(100, (tournament.registeredPlayers / tournament.maxPlayers) * 100)
  const prizePool = economics
    ? maxPrizePool(tournament, economics.prizeBasisPoints)
    : null

  return (
    <article className="tournament-card">
      <div className="tournament-card-head">
        <span className={`game-badge game-${tournament.game}`}>
          <span aria-hidden="true">{gameIcon(tournament.game)}</span>
          {gameLabel(tournament.game, locale)}
        </span>
        <span className={`status-pill ${open ? 'is-open' : ''}`}>
          {open ? t('tarjeta.inscripcionAbierta') : tournament.status}
        </span>
      </div>

      <h3>{tournament.name}</h3>
      <p className="tournament-date">{formatDate(tournament.startsAt, locale)}</p>

      <div className="tournament-prize">
        <span>{t('tarjeta.bote')}</span>
        <strong>
          {prizePool !== null ? formatUsdc(prizePool, { compact: true }, locale) : '—'}
        </strong>
      </div>

      <dl className="tournament-meta">
        <div>
          <dt>{t('tarjeta.entryFee')}</dt>
          <dd>{formatUsdc(tournament.entryFeeMicroUsdc, undefined, locale)}</dd>
        </div>
        <div>
          <dt>{t('tarjeta.jugadores')}</dt>
          <dd>
            {tournament.registeredPlayers} / {tournament.maxPlayers}
          </dd>
        </div>
      </dl>

      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={tournament.maxPlayers}
        aria-valuenow={tournament.registeredPlayers}
        aria-label={t('tarjeta.plazasAria', {
          actual: tournament.registeredPlayers,
          max: tournament.maxPlayers,
        })}
      >
        <span style={{ width: `${progress}%` }} />
      </div>

      <button
        type="button"
        className="button button-primary button-full"
        onClick={() => onRegister(tournament)}
        disabled={!open || full || !economics}
      >
        {full ? t('tarjeta.completo') : open ? t('tarjeta.inscribirme') : t('tarjeta.noDisponible')}
      </button>
    </article>
  )
}
