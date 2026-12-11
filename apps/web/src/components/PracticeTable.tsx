import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../lib/i18n'

type PracticeTableProps = {
  onClose: () => void
  playerOne?: string
  playerTwo?: string
}

type GameOver = {
  type: 'eightbull:game-over'
  winner: number
  winnerName: string
  names: string[]
  at: number
}

export function PracticeTable({ onClose, playerOne, playerTwo }: PracticeTableProps) {
  const { t } = useI18n()
  // Los nombres se fijan al abrir la mesa para no recargar el iframe al cambiar de idioma.
  const [names] = useState(() => [
    playerOne || t('mesa.jugador1'),
    playerTwo || t('mesa.jugador2'),
  ])
  const [nameOne, nameTwo] = names
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [result, setResult] = useState<GameOver | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (frame.current && event.source !== frame.current.contentWindow) return
      const data = event.data as { type?: string } | undefined
      if (data?.type === 'eightbull:game-ready') {
        setReady(true)
        return
      }
      if (data?.type === 'eightbull:game-over') {
        setResult(data as GameOver)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    // Si el mensaje ready se pierde, no dejamos el overlay tapando la mesa para siempre.
    const timer = window.setTimeout(() => setReady(true), 12_000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const copyResult = async () => {
    if (!result) return
    try {
      const jugador = result.winner === 0 ? t('mesa.jugador1').toLowerCase() : t('mesa.jugador2').toLowerCase()
      await navigator.clipboard.writeText(
        t('mesa.clipboard', { name: result.winnerName, jugador }),
      )
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      setCopied(false)
    }
  }

  const source = `/game/index.html?p1=${encodeURIComponent(nameOne)}&p2=${encodeURIComponent(nameTwo)}`

  return (
    <div className="game-overlay" role="dialog" aria-modal="true" aria-labelledby="game-title">
      <header className="game-topbar">
        <div>
          <p className="eyebrow">{t('mesa.eyebrow')}</p>
          <h2 id="game-title">{t('mesa.titulo')}</h2>
          <p className="game-credit">
            {t('mesa.credito')}{' '}
            <a href="/game/NOTICE.md" target="_blank" rel="noreferrer">
              {t('mesa.creditos')}
            </a>
          </p>
        </div>
        <div className="game-actions">
          {result && (
            <button type="button" className="button button-primary" onClick={() => void copyResult()}>
              {copied ? t('mesa.resultadoCopiado') : t('mesa.gano', { name: result.winnerName })}
            </button>
          )}
          <button type="button" className="button button-ghost" onClick={onClose}>
            {t('mesa.cerrar')}
          </button>
        </div>
      </header>

      <div className="game-stage">
        {!ready && (
          <div className="game-loading">
            <p className="eyebrow">{t('mesa.cargando')}</p>
            <p>{t('mesa.cargandoTexto')}</p>
          </div>
        )}
        <iframe
          ref={frame}
          className="game-frame"
          src={source}
          title={t('mesa.tituloIframe')}
          allow="fullscreen; autoplay"
        />
      </div>

      {result && (
        <div className="game-result" role="status">
          <strong>{t('mesa.gano', { name: result.winnerName })}</strong>
          <span>{t('mesa.resultadoNota')}</span>
        </div>
      )}
    </div>
  )
}
