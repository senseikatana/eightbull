import { useAppKit } from '@reown/appkit/react'
import { useAccount } from 'wagmi'
import { useI18n } from '../lib/i18n'
import { truncateAddress } from '../lib/format'
import { walletConfigured } from '../lib/wallet'
import { LanguageSwitcher } from './LanguageSwitcher'

type HeaderProps = {
  onPlay: () => void
}

function WalletControl() {
  const { open } = useAppKit()
  const { address, isConnected } = useAccount()
  const { t } = useI18n()

  return (
    <button
      type="button"
      className={`wallet-button ${isConnected ? 'is-connected' : ''}`}
      onClick={() => void open()}
      title={t('wallet.abrir')}
    >
      <span className="wallet-dot" aria-hidden="true" />
      {isConnected ? truncateAddress(address) : t('wallet.conectar')}
    </button>
  )
}

export function Header({ onPlay }: HeaderProps) {
  const { t } = useI18n()

  return (
    <header className="site-header">
      <a className="brand" href="#top" aria-label={t('brand.aria')}>
        <span className="brand-mark" aria-hidden="true">
          8
        </span>
        <span className="brand-name">eightbull</span>
      </a>

      <nav className="main-nav" aria-label={t('nav.aria')}>
        <a href="#torneos">{t('nav.torneos')}</a>
        <a href="#como-funciona">{t('nav.comoFunciona')}</a>
        <a href="#economia">{t('nav.economia')}</a>
        <a href="#suscripcion">{t('nav.suscripcion')}</a>
        <button type="button" className="nav-button" onClick={onPlay}>
          {t('nav.jugar')}
        </button>
      </nav>

      <LanguageSwitcher />

      {walletConfigured ? (
        <WalletControl />
      ) : (
        <button
          type="button"
          className="wallet-button"
          disabled
          title={t('wallet.faltaConfig')}
        >
          <span className="wallet-dot" aria-hidden="true" />
          {t('wallet.sinConfigurar')}
        </button>
      )}
    </header>
  )
}
