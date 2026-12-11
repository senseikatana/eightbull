import { Component, type ErrorInfo, type ReactNode } from 'react'

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  error: Error | null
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
        <div className="fatal">
          <p className="eyebrow">Error de interfaz</p>
          <h1>Algo falló al cargar la web.</h1>
          <p>{this.state.error.message}</p>
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
            Recargar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
