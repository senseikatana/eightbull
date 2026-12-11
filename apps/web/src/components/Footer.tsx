import type { PublicConfig } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { chainLabel } from '../lib/format'

type FooterProps = {
  config: PublicConfig | null
}

export function Footer({ config }: FooterProps) {
  const { t } = useI18n()
  const usdcUrl = config
    ? `${config.chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org'}/token/${config.usdcAddress}`
    : 'https://basescan.org'

  return (
    <footer className="site-footer">
      <div>
        <strong>eightbull</strong>
        <p>{t('footer.tagline')}</p>
      </div>
      <div className="footer-links">
        <a href={usdcUrl} target="_blank" rel="noreferrer">
          {t('footer.usdc', { chain: config ? chainLabel(config.chainId) : 'Base' })}
        </a>
        <a href="#top">{t('footer.arriba')}</a>
      </div>
      <p className="footer-legal">{t('footer.legal')}</p>
    </footer>
  )
}
