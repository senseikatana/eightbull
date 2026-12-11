import type { Economics, Tournament } from '../lib/api'
import { formatDate, formatUsdc, gameIcon, gameLabel, maxPrizePool } from '../lib/format'

type TournamentCardProps = {
  tournament: Tournament
  economics: Economics | null
  onRegister: (tournament: Tournament) => void
}

export function TournamentCard({ tournament, economics, onRegister }: TournamentCardProps) {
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
          {gameLabel(tournament.game)}
        </span>
        <span className={`status-pill ${open ? 'is-open' : ''}`}>
          {open ? 'Inscripción abierta' : tournament.status}
        </span>
      </div>

      <h3>{tournament.name}</h3>
      <p className="tournament-date">{formatDate(tournament.startsAt)}</p>

      <div className="tournament-prize">
        <span>Bote máximo</span>
        <strong>{prizePool !== null ? formatUsdc(prizePool, { compact: true }) : '—'}</strong>
      </div>

      <dl className="tournament-meta">
        <div>
          <dt>Entry fee</dt>
          <dd>{formatUsdc(tournament.entryFeeMicroUsdc)}</dd>
        </div>
        <div>
          <dt>Jugadores</dt>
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
        aria-label={`${tournament.registeredPlayers} de ${tournament.maxPlayers} plazas`}
      >
        <span style={{ width: `${progress}%` }} />
      </div>

      <button
        type="button"
        className="button button-primary button-full"
        onClick={() => onRegister(tournament)}
        disabled={!open || full || !economics}
      >
        {full ? 'Completo' : open ? 'Inscribirme' : 'No disponible'}
      </button>
    </article>
  )
}
