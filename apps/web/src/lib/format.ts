import type { Game } from './api'

export function formatUsdc(microUsdc: number, options?: { compact?: boolean }): string {
  const value = microUsdc / 1_000_000
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: options?.compact ? 0 : 2,
    maximumFractionDigits: options?.compact ? 0 : 6,
  }).format(value)
}

export function formatFiat(cents: number, currency: string): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))
}

export function formatPercent(basisPoints: number): string {
  return `${(basisPoints / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`
}

export function gameLabel(game: Game): string {
  switch (game) {
    case 'eight_ball':
      return '8-ball WPA'
    case 'darts_501':
      return 'Dardos 501'
    case 'darts_cricket':
      return 'Cricket'
  }
}

export function gameIcon(game: Game): string {
  return game === 'eight_ball' ? '🎱' : '🎯'
}

export function truncateAddress(address?: string): string {
  if (!address) return ''
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function chainLabel(chainId: number): string {
  return chainId === 8453 ? 'Base' : 'Base Sepolia'
}

export function maxPrizePool(tournament: { entryFeeMicroUsdc: number; maxPlayers: number }, prizeBasisPoints: number): number {
  return Math.round((tournament.entryFeeMicroUsdc * tournament.maxPlayers * prizeBasisPoints) / 10_000)
}
