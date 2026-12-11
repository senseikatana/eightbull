import { AppKitProvider } from '@reown/appkit/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { WagmiProvider } from 'wagmi'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PaymentResult } from './components/PaymentResult'
import { I18nProvider } from './lib/i18n'
import { appKitOptions, wagmiConfig } from './lib/wallet'
import './styles.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

const root = document.getElementById('root')
if (!root) {
  throw new Error('Falta el nodo #root')
}

const app = appKitOptions ? (
  <AppKitProvider {...appKitOptions}>
    <App />
  </AppKitProvider>
) : (
  <App />
)

const rootView = window.location.pathname.startsWith('/pago/') ? <PaymentResult /> : app

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <ErrorBoundary>{rootView}</ErrorBoundary>
        </QueryClientProvider>
      </WagmiProvider>
    </I18nProvider>
  </StrictMode>,
)
