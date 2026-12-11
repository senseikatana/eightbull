import { useEffect, useRef, useState } from 'react'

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

export function PracticeTable({ onClose, playerOne = 'Jugador 1', playerTwo = 'Jugador 2' }: PracticeTableProps) {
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
      await navigator.clipboard.writeText(`Ganador: ${result.winnerName} (${result.winner === 0 ? 'jugador 1' : 'jugador 2'})`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      setCopied(false)
    }
  }

  const source = `/game/index.html?p1=${encodeURIComponent(playerOne)}&p2=${encodeURIComponent(playerTwo)}`

  return (
    <div className="game-overlay" role="dialog" aria-modal="true" aria-labelledby="game-title">
      <header className="game-topbar">
        <div>
          <p className="eyebrow">Mesa de práctica</p>
          <h2 id="game-title">8-ball 3D</h2>
          <p className="game-credit">
            Motor MIT de Cliff Pyles · física port de pooltool · <a href="/game/NOTICE.md" target="_blank" rel="noreferrer">créditos</a>
          </p>
        </div>
        <div className="game-actions">
          {result && (
            <button type="button" className="button button-primary" onClick={() => void copyResult()}>
              {copied ? 'Resultado copiado' : `Ganó ${result.winnerName}`}
            </button>
          )}
          <button type="button" className="button button-ghost" onClick={onClose}>
            Cerrar mesa
          </button>
        </div>
      </header>

      <div className="game-stage">
        {!ready && (
          <div className="game-loading">
            <p className="eyebrow">Cargando mesa</p>
            <p>PixiJS está montando la mesa y el motor de física. Puede tardar unos segundos.</p>
          </div>
        )}
        <iframe
          ref={frame}
          className="game-frame"
          src={source}
          title="Mesa de 8-ball"
          allow="fullscreen; autoplay"
        />
      </div>

      {result && (
        <div className="game-result" role="status">
          <strong>Ganó {result.winnerName}</strong>
          <span>Resultado de práctica. Para un torneo, el organizador lo registra en el panel admin.</span>
        </div>
      )}
    </div>
  )
}
