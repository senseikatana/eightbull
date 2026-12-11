import { useEffect, useState } from 'react'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import type { PaymentIntent, PublicConfig, Tournament } from '../lib/api'
import {
  createFiatTournamentCheckout,
  createPaymentIntent,
  explorerTxUrl,
  getPaymentIntent,
} from '../lib/api'
import { erc20Abi } from '../lib/erc20'
import { formatDate, formatFiat, formatUsdc, gameLabel } from '../lib/format'
import { walletConfigured } from '../lib/wallet'
import { ConnectWalletButton } from './ConnectWalletButton'

type RegisterDialogProps = {
  tournament: Tournament
  config: PublicConfig
  onClose: () => void
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'No se pudo completar la operación.'
}

export function RegisterDialog({ tournament, config, onClose }: RegisterDialogProps) {
  const { address, isConnected, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const [intent, setIntent] = useState<PaymentIntent | null>(null)
  const [intentError, setIntentError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>()
  const [payError, setPayError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const [cardLoading, setCardLoading] = useState(false)
  const [cardError, setCardError] = useState<string | null>(null)
  const [matched, setMatched] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [clock, setClock] = useState(() => Date.now())

  const receipt = useWaitForTransactionReceipt({ hash: txHash })

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  useEffect(() => {
    if (!isConnected || !address || !config.paymentsEnabled) return
    let cancelled = false
    setCreating(true)
    setIntent(null)
    setIntentError(null)
    setTxHash(undefined)
    setMatched(false)
    setPayError(null)
    createPaymentIntent(tournament.id, address)
      .then((next) => {
        if (!cancelled) setIntent(next)
      })
      .catch((error: unknown) => {
        if (!cancelled) setIntentError(errorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setCreating(false)
      })
    return () => {
      cancelled = true
    }
  }, [address, config.paymentsEnabled, isConnected, tournament.id])

  const intentId = intent?.id
  useEffect(() => {
    if (!receipt.isSuccess || !intentId || matched) return
    let active = true
    const poll = async () => {
      try {
        const next = await getPaymentIntent(intentId)
        if (!active) return
        setIntent(next)
        if (next.status === 'matched') setMatched(true)
      } catch {
        // El indexer puede tardar; el siguiente poll reintenta.
      }
    }
    void poll()
    const timer = window.setInterval(() => {
      void poll()
    }, 5_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [intentId, matched, receipt.isSuccess])

  useEffect(() => {
    if (intent?.status === 'matched') setMatched(true)
  }, [intent?.status])

  const handlePay = async () => {
    if (!intent || !address) return
    setPaying(true)
    setPayError(null)
    try {
      if (chainId !== config.chainId) {
        await switchChainAsync({ chainId: config.chainId })
      }
      const hash = await writeContractAsync({
        address: config.usdcAddress as `0x${string}`,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [
          config.treasuryAddress as `0x${string}`,
          BigInt(intent.amountMicroUsdc),
        ],
      })
      setTxHash(hash)
    } catch (error) {
      setPayError(errorMessage(error))
    } finally {
      setPaying(false)
    }
  }

  const handleCardPay = async () => {
    if (!address) return
    setCardLoading(true)
    setCardError(null)
    try {
      const checkout = await createFiatTournamentCheckout(tournament.id, address)
      window.location.assign(checkout.checkoutUrl)
    } catch (error) {
      setCardError(errorMessage(error))
      setCardLoading(false)
    }
  }

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(value)
      window.setTimeout(() => setCopied(null), 1_500)
    } catch {
      setCopied(null)
    }
  }

  const busy = creating || paying || receipt.isLoading
  const expired = intent ? new Date(intent.expiresAt).getTime() <= clock : false
  const closed = intent ? intent.status === 'cancelled' || intent.status === 'expired' : false

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="game-badge game-badge-small">{gameLabel(tournament.game)}</span>
            <h2 id="register-title">{tournament.name}</h2>
            <p>{formatDate(tournament.startsAt)}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>

        {!config.paymentsEnabled && (
          <div className="dialog-message dialog-warning">
            La tesorería no está configurada. El servicio funciona en modo lectura; define
            <code>TREASURY_ADDRESS</code> para habilitar pagos.
          </div>
        )}

        {config.paymentsEnabled && !isConnected && (
          <div className="dialog-step">
            <p>Conecta tu wallet para reservar el importe exacto de la inscripción.</p>
            {walletConfigured ? (
              <ConnectWalletButton />
            ) : (
              <button type="button" className="button button-primary button-full" disabled>
                Wallet no configurada
              </button>
            )}
            {!walletConfigured && (
              <p className="dialog-hint">
                Falta <code>VITE_REOWN_PROJECT_ID</code> en el entorno de la web.
              </p>
            )}
          </div>
        )}

        {config.paymentsEnabled && isConnected && (
          <>
            {creating && <p className="dialog-hint">Reservando importe exacto…</p>}
            {intentError && <div className="dialog-message dialog-error">{intentError}</div>}

            {intent && (
              <div className="payment-box">
                <div className="payment-row">
                  <span>Importe exacto</span>
                  <strong>{formatUsdc(intent.amountMicroUsdc)}</strong>
                </div>
                <div className="payment-row payment-row-small">
                  <span>micro-USDC</span>
                  <code>{intent.amountMicroUsdc}</code>
                </div>
                <div className="payment-row payment-row-small">
                  <span>Tesorería</span>
                  <button
                    type="button"
                    className="copy-button"
                    onClick={() => void copy(intent.treasuryAddress)}
                    title="Copiar dirección"
                  >
                    {copied === intent.treasuryAddress ? 'Copiado' : `${intent.treasuryAddress.slice(0, 8)}…${intent.treasuryAddress.slice(-6)}`}
                  </button>
                </div>
                <div className="payment-row payment-row-small">
                  <span>Reserva válida hasta</span>
                  <span>{formatDate(intent.expiresAt)}</span>
                </div>

                <p className="payment-note">
                  Envía <strong>exactamente</strong> ese importe en USDC. El salt de micro-USDC
                  permite que el indexer asocie el pago a este torneo y a esta wallet sin
                  ambigüedad.
                </p>

                {closed && (
                  <div className="dialog-message dialog-error">
                    La reserva fue cancelada o expiró y el pago no se concilió. Si ya enviaste
                    USDC, conserva el txHash y contacta con el organizador para el reembolso.
                  </div>
                )}

                {expired && !closed && (
                  <div className="dialog-message dialog-warning">
                    La reserva expiró. Cierra este diálogo y vuelve a abrirlo para generar un
                    importe nuevo.
                  </div>
                )}

                {!txHash && !matched && !expired && !closed && intent.status === 'open' && (
                  <button
                    type="button"
                    className="button button-primary button-full"
                    onClick={() => void handlePay()}
                    disabled={busy}
                  >
                    {paying ? 'Firmando…' : `Pagar ${formatUsdc(intent.amountMicroUsdc)} con USDC`}
                  </button>
                )}

                {!txHash && !matched && !expired && !closed && intent.status === 'open' && (
                  <p className="dialog-hint">
                    Necesitas una pequeña cantidad de ETH en Base para pagar el gas. Este MVP no
                    incluye paymaster ni gas patrocinado.
                  </p>
                )}

                {config.cardPaymentsEnabled &&
                  (tournament.cardPriceCents ?? 0) > 0 &&
                  !matched && (
                    <div className="card-payment">
                      <span className="card-payment-divider">o paga con tarjeta</span>
                      <button
                        type="button"
                        className="button button-ghost button-full"
                        onClick={() => void handleCardPay()}
                        disabled={cardLoading}
                      >
                        {cardLoading
                          ? 'Abriendo Stripe…'
                          : `Pagar con tarjeta · ${formatFiat(
                              tournament.cardPriceCents ?? 0,
                              config.fiatCurrency,
                            )}`}
                      </button>
                      <p className="dialog-hint">
                        Serás redirigido a Stripe Checkout. eightbull no ve ni almacena los datos
                        de tu tarjeta.
                      </p>
                      {cardError && <div className="dialog-message dialog-error">{cardError}</div>}
                    </div>
                  )}

                {payError && <div className="dialog-message dialog-error">{payError}</div>}

                {txHash && (
                  <div className="dialog-message dialog-info">
                    <p>
                      Transacción enviada: <code>{txHash.slice(0, 10)}…</code>
                    </p>
                    <a
                      href={explorerTxUrl(config.chainId, txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      Ver en Basescan
                    </a>
                    {receipt.isSuccess && !matched && (
                      <p>
                        Pago incluido en un bloque. Esperando {config.requiredConfirmations}{' '}
                        confirmaciones e indexación…
                      </p>
                    )}
                    {receipt.isError && (
                      <p className="dialog-error">La transacción falló o fue reemplazada.</p>
                    )}
                  </div>
                )}

                {matched && (
                  <div className="dialog-message dialog-success">
                    Inscripción confirmada. El pago quedó conciliado con tu wallet y el bracket ya
                    puede incluirte.
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <p className="modal-legal">
          eightbull no custodia claves ni firma por ti. Si el pago no coincide exactamente con el
          importe reservado, no se crea la inscripción.
        </p>
      </div>
    </div>
  )
}
