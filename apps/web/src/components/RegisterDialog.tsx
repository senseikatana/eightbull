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
import { useI18n } from '../lib/i18n'
import { formatDate, formatFiat, formatUsdc, gameLabel } from '../lib/format'
import { walletConfigured } from '../lib/wallet'
import { ConnectWalletButton } from './ConnectWalletButton'

type RegisterDialogProps = {
  tournament: Tournament
  config: PublicConfig
  onClose: () => void
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export function RegisterDialog({ tournament, config, onClose }: RegisterDialogProps) {
  const { t, locale } = useI18n()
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
        if (!cancelled) setIntentError(errorMessage(error, t('pago.errorGenerico')))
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
      setPayError(errorMessage(error, t('pago.errorGenerico')))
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
      setCardError(errorMessage(error, t('pago.errorGenerico')))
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
            <span className="game-badge game-badge-small">{gameLabel(tournament.game, locale)}</span>
            <h2 id="register-title">{tournament.name}</h2>
            <p>{formatDate(tournament.startsAt, locale)}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t('pago.cerrar')}>
            ×
          </button>
        </div>

        {!config.paymentsEnabled && (
          <div className="dialog-message dialog-warning">
            {t('pago.tesoreríaNoConfigurada', { code: 'TREASURY_ADDRESS' })}
          </div>
        )}

        {config.paymentsEnabled && !isConnected && (
          <div className="dialog-step">
            <p>{t('pago.conectaWallet')}</p>
            {walletConfigured ? (
              <ConnectWalletButton />
            ) : (
              <button type="button" className="button button-primary button-full" disabled>
                {t('wallet.sinConfigurar')}
              </button>
            )}
            {!walletConfigured && (
              <p className="dialog-hint">
                {t('pago.faltaProjectId', { code: 'VITE_REOWN_PROJECT_ID' })}
              </p>
            )}
          </div>
        )}

        {config.paymentsEnabled && isConnected && (
          <>
            {creating && <p className="dialog-hint">{t('pago.reservando')}</p>}
            {intentError && <div className="dialog-message dialog-error">{intentError}</div>}

            {intent && (
              <div className="payment-box">
                <div className="payment-row">
                  <span>{t('pago.importeExacto')}</span>
                  <strong>{formatUsdc(intent.amountMicroUsdc, undefined, locale)}</strong>
                </div>
                <div className="payment-row payment-row-small">
                  <span>{t('pago.microUsdc')}</span>
                  <code>{intent.amountMicroUsdc}</code>
                </div>
                <div className="payment-row payment-row-small">
                  <span>{t('pago.tesorería')}</span>
                  <button
                    type="button"
                    className="copy-button"
                    onClick={() => void copy(intent.treasuryAddress)}
                    title={t('pago.copiarDireccion')}
                  >
                    {copied === intent.treasuryAddress
                      ? t('pago.copiado')
                      : `${intent.treasuryAddress.slice(0, 8)}…${intent.treasuryAddress.slice(-6)}`}
                  </button>
                </div>
                <div className="payment-row payment-row-small">
                  <span>{t('pago.reservaHasta')}</span>
                  <span>{formatDate(intent.expiresAt, locale)}</span>
                </div>

                <p className="payment-note">
                  {t('pago.notaAntes')} <strong>{t('pago.notaExacto')}</strong>{' '}
                  {t('pago.notaDespues')}
                </p>

                {closed && (
                  <div className="dialog-message dialog-error">{t('pago.cerrada')}</div>
                )}

                {expired && !closed && (
                  <div className="dialog-message dialog-warning">{t('pago.expirada')}</div>
                )}

                {!txHash && !matched && !expired && !closed && intent.status === 'open' && (
                  <button
                    type="button"
                    className="button button-primary button-full"
                    onClick={() => void handlePay()}
                    disabled={busy}
                  >
                    {paying
                      ? t('pago.firmando')
                      : t('pago.pagarUsdc', {
                          amount: formatUsdc(intent.amountMicroUsdc, undefined, locale),
                        })}
                  </button>
                )}

                {!txHash && !matched && !expired && !closed && intent.status === 'open' && (
                  <p className="dialog-hint">{t('pago.gasHint')}</p>
                )}

                {config.cardPaymentsEnabled &&
                  (tournament.cardPriceCents ?? 0) > 0 &&
                  !matched && (
                    <div className="card-payment">
                      <span className="card-payment-divider">{t('pago.oConTarjeta')}</span>
                      <button
                        type="button"
                        className="button button-ghost button-full"
                        onClick={() => void handleCardPay()}
                        disabled={cardLoading}
                      >
                        {cardLoading
                          ? t('pago.abriendoStripe')
                          : t('pago.pagarTarjeta', {
                              amount: formatFiat(
                                tournament.cardPriceCents ?? 0,
                                config.fiatCurrency,
                                locale,
                              ),
                            })}
                      </button>
                      <p className="dialog-hint">{t('pago.tarjetaHint')}</p>
                      {cardError && <div className="dialog-message dialog-error">{cardError}</div>}
                    </div>
                  )}

                {payError && <div className="dialog-message dialog-error">{payError}</div>}

                {txHash && (
                  <div className="dialog-message dialog-info">
                    <p>
                      {t('pago.txEnviada')} <code>{txHash.slice(0, 10)}…</code>
                    </p>
                    <a
                      href={explorerTxUrl(config.chainId, txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      {t('pago.verBasescan')}
                    </a>
                    {receipt.isSuccess && !matched && (
                      <p>
                        {t('pago.esperando', { count: config.requiredConfirmations })}
                      </p>
                    )}
                    {receipt.isError && (
                      <p className="dialog-error">{t('pago.txFallida')}</p>
                    )}
                  </div>
                )}

                {matched && (
                  <div className="dialog-message dialog-success">{t('pago.inscripcionOk')}</div>
                )}
              </div>
            )}
          </>
        )}

        <p className="modal-legal">{t('pago.legal')}</p>
      </div>
    </div>
  )
}
