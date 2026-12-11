import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { base, baseSepolia } from '@reown/appkit/networks'
import type { AppKitNetwork } from '@reown/appkit/networks'
import type { CreateAppKit } from '@reown/appkit/react'
import { createConfig, http } from 'wagmi'

const projectId = (import.meta.env.VITE_REOWN_PROJECT_ID ?? '').trim()

export const walletConfigured = projectId.length > 0

export const networks: [AppKitNetwork, ...AppKitNetwork[]] = [baseSepolia, base]

const chains = [baseSepolia, base] as const

export const wagmiAdapter = walletConfigured
  ? new WagmiAdapter({
      networks,
      projectId,
      ssr: false,
    })
  : null

export const wagmiConfig =
  wagmiAdapter?.wagmiConfig ??
  createConfig({
    chains,
    transports: {
      [baseSepolia.id]: http(),
      [base.id]: http(),
    },
  })

const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://eightbull.xyz'

export const appKitOptions: CreateAppKit | null = walletConfigured
  ? {
      adapters: wagmiAdapter ? [wagmiAdapter] : [],
      networks,
      defaultNetwork: baseSepolia,
      projectId,
      metadata: {
        name: 'eightbull',
        description: 'Torneos de billar y dardos con entry fees en USDC sobre Base.',
        url: appUrl,
        icons: [`${appUrl}/icon.svg`],
      },
      themeMode: 'dark',
      features: {
        analytics: false,
        email: false,
        socials: false,
      },
    }
  : null
