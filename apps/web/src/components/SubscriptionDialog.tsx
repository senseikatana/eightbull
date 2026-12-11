import { useEffect, useState } from 'react'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import type { PaymentIntent, PublicConfig, Subscription, SubscriptionPlan } from '../lib/api'
import {
  createFiatSubscriptionCheckout,
  createSubscriptionIntent,
  explorerTxUrl,
  getPaymentIntent,
  getSubscription,
} from '../lib/api'
import { erc20Abi } from '../lib/erc20'
import { formatDate, formatFiat, formatUsdc } from '../lib/format'
import { walletConfigured } from '../lib/wallet'
import { ConnectWalletButton } from './ConnectWalletButton'

type SubscriptionDialogProps = {
  plan: SubscriptionPlan
  config: PublicConfig
  onClose: () => void
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'No se pudo completar la operación.'
}

export function SubscriptionDialog({ plan, config, onClose }: SubscriptionDialogProps) {
  const { address, isConnected, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const [intent, setIntent] = useState<PaymentIntent | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [paying, setPaying] = useState(false)
  const [cardLoading, setCardLoading] = useState(false)
  const [cardError, setCardError] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>()
  const [matched, setMatched] = useState(false)
  const [clock, setClock] = useState(() => Date.now())
  const [copied, setCopied] = useState(false)

  const receipt = useWaitForTransactionReceipt({ hash: txHash })

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!isConnected || !address || !config.paymentsEnabled) return
    let cancelled = false
    setCreating(true)
    setIntent(null)
    setSubscription(null)
    setError(null)
    setTxHash(undefined)
    setMatched(false)
    createSubscriptionIntent(plan.code, address)
      .then((next) => {
        if (!cancelled) setIntent(next)
      })
      .catch((problem: unknown) => {
        if (!cancelled) setError(errorMessage(problem))
      })
      .finally(() => {
        if (!cancelled) setCreating(false)
      })
    return () => {
      cancelled = true
    }
  }, [address, config.paymentsEnabled, isConnected, plan.code])

  const intentID = intent?.id
  useEffect(() => {
    if (!receipt.isSuccess || !intentID || matched) return
    let active = true
    const poll = async () => {
      try {
        const next = await getPaymentIntent(intentID)
        if (!active) return
        setIntent(next)
        if (next.status === 'matched') {
          setMatched(true)
          if (address) {
            try {
              setSubscription(await getSubscription(address))
            } catch {
              // La suscripción se indexa junto al intent; si aún no aparece, se reintenta al abrir.
            }
          }
        }
      } catch {
        // El indexer puede tardar; el siguiente poll reintenta.
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 5_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [address, intentID, matched, receipt.isSuccess])

  useEffect(() => {
    if (intent?.status === 'matched') setMatched(true)
  }, [intent?.status])

  const handlePay = async () => {
    if (!intent || !address) return
    setPaying(true)
    setError(null)
    try {
      if (chainId !== config.chainId) {
        await switchChainAsync({ chainId: config.chainId })
      }
      const hash = await writeContractAsync({
        address: config.usdcAddress as `0x${string}`,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [config.treasuryAddress as `0x${string}`, BigInt(intent.amountMicroUsdc)],
      })
      setTxHash(hash)
    } catch (problem) {
      setError(errorMessage(problem))
    } finally {
      setPaying(false)
    }
  }

  const handleCardPay = async () => {
    if (!address) return
    setCardLoading(true)
    setCardError(null)
    try {
      const checkout = await createFiatSubscriptionCheckout(plan.code, address)
      window.location.assign(checkout.checkoutUrl)
    } catch (problem) {
      setCardError(errorMessage(problem))
      setCardLoading(false)
    }
  }

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      setCopied(false)
    }
  }

  const expired = intent ? new Date(intent.expiresAt).getTime() <= clock : false
  const closed = intent ? intent.status === 'cancelled' || intent.status === 'expired' : false
  const busy = creating || paying || receipt.isLoading

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="subscription-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="game-badge game-badge-small">Suscripción</span>
            <h2 id="subscription-title">{plan.name}</h2>
            <p>{plan.description}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>

        {!config.paymentsEnabled && (
          <div className="dialog-message dialog-warning">
            La tesorería no está configurada. Define <code>TREASURY_ADDRESS</code> para habilitar
            suscripciones.
          </div>
        )}

        {config.paymentsEnabled && !isConnected && (
          <div className="dialog-step">
            <p>Conecta tu wallet para pagar la suscripción voluntaria en USDC.</p>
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
            {error && <div className="dialog-message dialog-error">{error}</div>}

            {intent && (
              <div className="payment-box">
                <div className="payment-row">
                  <span>Importe exacto</span>
                  <strong>{formatUsdc(intent.amountMicroUsdc)}</strong>
                </div>
                <div className="payment-row payment-row-small">
                  <span>Plan</span>
                  <span>
                    {plan.name} · {plan.periodDays} días
                  </span>
                </div>
                <div className="payment-row payment-row-small">
                  <span>Tesorería</span>
                  <button
                    type="button"
                    className="copy-button"
                    onClick={() => void copy(intent.treasuryAddress)}
                    title="Copiar dirección"
                  >
                    {copied
                      ? 'Copiado'
                      : `${intent.treasuryAddress.slice(0, 8)}…${intent.treasuryAddress.slice(-6)}`}
                  </button>
                </div>
                <div className="payment-row payment-row-small">
                  <span>Reserva válida hasta</span>
                  <span>{formatDate(intent.expiresAt)}</span>
                </div>

                <p className="payment-note">
                  Envía <strong>exactamente</strong> el importe. La suscripción se activa cuando el
                  indexer confirma la transferencia y la asocia a tu wallet.
                </p>

                {closed && (
                  <div className="dialog-message dialog-error">
                    La reserva caducó o se canceló. Cierra y vuelve a abrir para generar un importe
                    nuevo.
                  </div>
                )}

                {expired && !closed && (
                  <div className="dialog-message dialog-warning">
                    La reserva expiró. Cierra este diálogo y vuelve a abrirlo.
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
                    Necesitas una pequeña cantidad de ETH en Base para el gas.
                  </p>
                )}

                {config.cardPaymentsEnabled && (plan.priceCents ?? 0) > 0 && !matched && (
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
                            plan.priceCents ?? 0,
                            config.fiatCurrency,
                          )}`}
                    </button>
                    <p className="dialog-hint">
                      Serás redirigido a Stripe Checkout. No compartes los datos de tu tarjeta con
                      eightbull.
                    </p>
                    {cardError && <div className="dialog-message dialog-error">{cardError}</div>}
                  </div>
                )}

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
                      <p>Esperando confirmaciones e indexación…</p>
                    )}
                  </div>
                )}

                {matched && (
                  <div className="dialog-message dialog-success">
                    Suscripción confirmada.
                    {subscription && (
                      <>
                        {' '}
                        Activa hasta {formatDate(subscription.validUntil)}.
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <p className="modal-legal">
          Suscripción voluntaria. No es una apuesta ni un contrato de rentabilidad. Puedes
          cancelarla no renovando; el acceso permanece hasta el final del periodo pagado.
        </p>
      </div>
    </div>
  )
}
