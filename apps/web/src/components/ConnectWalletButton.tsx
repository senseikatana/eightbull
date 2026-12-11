import { useAppKit } from '@reown/appkit/react'

type ConnectWalletButtonProps = {
  className?: string
  label?: string
}

export function ConnectWalletButton({
  className = 'button button-primary button-full',
  label = 'Conectar wallet',
}: ConnectWalletButtonProps) {
  const { open } = useAppKit()
  return (
    <button type="button" className={className} onClick={() => void open()}>
      {label}
    </button>
  )
}
