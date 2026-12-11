import { useAppKit } from '@reown/appkit/react'
import { useI18n } from '../lib/i18n'

type ConnectWalletButtonProps = {
  className?: string
  label?: string
}

export function ConnectWalletButton({
  className = 'button button-primary button-full',
  label,
}: ConnectWalletButtonProps) {
  const { open } = useAppKit()
  const { t } = useI18n()
  return (
    <button type="button" className={className} onClick={() => void open()}>
      {label ?? t('wallet.conectar')}
    </button>
  )
}
