import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { EconomicsSection } from './components/EconomicsSection'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HowItWorks } from './components/HowItWorks'
import { PracticeTable } from './components/PracticeTable'
import { RegisterDialog } from './components/RegisterDialog'
import { SubscriptionDialog } from './components/SubscriptionDialog'
import { SubscriptionSection } from './components/SubscriptionSection'
import { TournamentCard } from './components/TournamentCard'
import type { PublicConfig, SubscriptionPlan, Tournament } from './lib/api'
import { getPublicConfig, getSubscriptionPlans, getTournaments } from './lib/api'
import { useI18n } from './lib/i18n'

export default function App() {
  const { t } = useI18n()
  const [selected, setSelected] = useState<Tournament | null>(null)
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null)
  const [showGame, setShowGame] = useState(
    () => new URLSearchParams(window.location.search).get('play') === '1',
  )

  const configQuery = useQuery<PublicConfig>({
    queryKey: ['public-config'],
    queryFn: getPublicConfig,
    staleTime: 60_000,
  })

  const tournamentsQuery = useQuery<Tournament[]>({
    queryKey: ['tournaments'],
    queryFn: getTournaments,
    refetchInterval: 30_000,
  })

  const plansQuery = useQuery<SubscriptionPlan[]>({
    queryKey: ['subscription-plans'],
    queryFn: getSubscriptionPlans,
    staleTime: 60_000,
  })

  const config = configQuery.data ?? null
  const tournaments = tournamentsQuery.data ?? []
  const apiError = configQuery.error ?? tournamentsQuery.error

  return (
    <div className="app">
      <Header onPlay={() => setShowGame(true)} />

      <main>
        <Hero config={config} tournaments={tournaments} onPlay={() => setShowGame(true)} />

        <section className="section" id="torneos">
          <div className="section-heading section-heading-row">
            <div>
              <p className="eyebrow">{t('torneos.eyebrow')}</p>
              <h2>{t('torneos.heading')}</h2>
            </div>
            <span className="section-meta">
              {tournaments.length === 1
                ? t('torneos.metaUno')
                : t('torneos.meta', { count: tournaments.length })}
            </span>
          </div>

          {apiError && (
            <div className="dialog-message dialog-error api-error">
              {t('torneos.apiError', {
                codeServe: 'go run ./cmd/eightbull-core serve',
                codeUrl: 'VITE_API_URL',
                detail: apiError.message,
              })}
            </div>
          )}

          {tournamentsQuery.isPending ? (
            <div className="tournament-grid">
              {[0, 1, 2].map((index) => (
                <div className="tournament-card skeleton" key={index} aria-hidden="true">
                  <span className="skeleton-line skeleton-short" />
                  <span className="skeleton-line skeleton-title" />
                  <span className="skeleton-line" />
                  <span className="skeleton-line skeleton-button" />
                </div>
              ))}
            </div>
          ) : tournaments.length === 0 ? (
            <div className="empty-state">
              <p>{t('torneos.vacio1')}</p>
              <p>{t('torneos.vacio2')}</p>
            </div>
          ) : (
            <div className="tournament-grid">
              {tournaments.map((tournament) => (
                <TournamentCard
                  key={tournament.id}
                  tournament={tournament}
                  economics={config?.economics ?? null}
                  onRegister={setSelected}
                />
              ))}
            </div>
          )}
        </section>

        <HowItWorks />
        <EconomicsSection config={config} economics={config?.economics ?? null} />
        <SubscriptionSection plans={plansQuery.data ?? []} onSubscribe={setSelectedPlan} />
      </main>

      <Footer config={config} />

      {selected && config && (
        <RegisterDialog
          tournament={selected}
          config={config}
          onClose={() => setSelected(null)}
        />
      )}

      {selectedPlan && config && (
        <SubscriptionDialog
          plan={selectedPlan}
          config={config}
          onClose={() => setSelectedPlan(null)}
        />
      )}

      {showGame && <PracticeTable onClose={() => setShowGame(false)} />}
    </div>
  )
}
