import { useAppKit } from '@reown/appkit/react'
import { useAccount } from 'wagmi'
import { truncateAddress } from '../lib/format'
import { walletConfigured } from '../lib/wallet'

type HeaderProps = {
  onPlay: () => void
}

function WalletControl() {
  const { open } = useAppKit()
  const { address, isConnected } = useAccount()

  return (
    <button
      type="button"
      className={`wallet-button ${isConnected ? 'is-connected' : ''}`}
      onClick={() => void open()}
      title="Abrir cuenta de wallet"
    >
      <span className="wallet-dot" aria-hidden="true" />
      {isConnected ? truncateAddress(address) : 'Conectar wallet'}
    </button>
  )
}

export function Header({ onPlay }: HeaderProps) {
  return (
    <header className="site-header">
      <a className="brand" href="#top" aria-label="eightbull, inicio">
        <span className="brand-mark" aria-hidden="true">
          8
        </span>
        <span className="brand-name">eightbull</span>
      </a>

      <nav className="main-nav" aria-label="Navegación principal">
        <a href="#torneos">Torneos</a>
        <a href="#como-funciona">Cómo funciona</a>
        <a href="#economia">Economía</a>
        <a href="#suscripcion">Suscripción</a>
        <button type="button" className="nav-button" onClick={onPlay}>
          Jugar
        </button>
      </nav>

      {walletConfigured ? (
        <WalletControl />
      ) : (
        <button
          type="button"
          className="wallet-button"
          disabled
          title="Configura VITE_REOWN_PROJECT_ID en apps/web/.env.local"
        >
          <span className="wallet-dot" aria-hidden="true" />
          Wallet no configurada
        </button>
      )}
    </header>
  )
}
