import { Component, type ErrorInfo, type ReactNode } from 'react'
import { I18nProvider, useI18n } from '../lib/i18n'

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  error: Error | null
}

function FatalScreen({ message }: { message: string }) {
  const { t } = useI18n()
  return (
    <div className="fatal">
      <p className="eyebrow">{t('error.eyebrow')}</p>
      <h1>{t('error.titulo')}</h1>
      <p>{message}</p>
      <button
        type="button"
        className="button button-primary"
        onClick={() => window.location.reload()}
      >
        {t('error.recargar')}
      </button>
    </div>
  )
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('eightbull web error', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <I18nProvider>
          <FatalScreen message={this.state.error.message} />
        </I18nProvider>
      )
    }
    return this.props.children
  }
}
