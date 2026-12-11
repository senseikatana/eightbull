import type { PublicConfig } from '../lib/api'
import { chainLabel } from '../lib/format'

type FooterProps = {
  config: PublicConfig | null
}

export function Footer({ config }: FooterProps) {
  const usdcUrl = config
    ? `${config.chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org'}/token/${config.usdcAddress}`
    : 'https://basescan.org'

  return (
    <footer className="site-footer">
      <div>
        <strong>eightbull</strong>
        <p>Torneos de billar y dardos con entry fees en USDC sobre Base.</p>
      </div>
      <div className="footer-links">
        <a href={usdcUrl} target="_blank" rel="noreferrer">
          USDC en {config ? chainLabel(config.chainId) : 'Base'}
        </a>
        <a href="#top">Volver arriba</a>
      </div>
      <p className="footer-legal">
        Los torneos con entry fee pueden estar regulados según la jurisdicción. USDC no elimina
        obligaciones de KYC/AML, fiscalidad ni juego responsable. Si tu jurisdicción lo considera
        juego, aplica verificación de edad (+18), límites y mecanismos de autoexclusión. Este sitio
        no garantiza ingresos.
      </p>
    </footer>
  )
}
