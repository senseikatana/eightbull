import { useI18n } from '../lib/i18n'

export function HowItWorks() {
  const { t } = useI18n()

  const steps = [
    { number: '01', title: t('como.paso1.titulo'), body: t('como.paso1.cuerpo') },
    { number: '02', title: t('como.paso2.titulo'), body: t('como.paso2.cuerpo') },
    { number: '03', title: t('como.paso3.titulo'), body: t('como.paso3.cuerpo') },
  ]

  return (
    <section className="section" id="como-funciona">
      <div className="section-heading">
        <p className="eyebrow">{t('como.eyebrow')}</p>
        <h2>{t('como.heading')}</h2>
      </div>

      <div className="steps">
        {steps.map((step) => (
          <article className="step" key={step.number}>
            <span className="step-number">{step.number}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </article>
        ))}
      </div>

      <div className="mvp-note">
        <span className="mvp-dot" aria-hidden="true" />
        <p>{t('como.notaMvp')}</p>
      </div>
    </section>
  )
}
