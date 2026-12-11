const steps = [
  {
    number: '01',
    title: 'Elige torneo',
    body: 'La web muestra entry fee, plazas, fecha y el bote máximo calculado con la política económica publicada por la API.',
  },
  {
    number: '02',
    title: 'Paga con USDC',
    body: 'La API reserva un importe exacto por wallet y torneo. Tu wallet firma la transferencia a la tesorería; eightbull nunca ve tu seed.',
  },
  {
    number: '03',
    title: 'Confirma el indexer',
    body: 'El indexer espera las confirmaciones, inserta el tx_hash una sola vez y crea la inscripción. Sin doble gasto ni duplicados.',
  },
]

export function HowItWorks() {
  return (
    <section className="section" id="como-funciona">
      <div className="section-heading">
        <p className="eyebrow">Cómo funciona</p>
        <h2>De la wallet a la mesa, sin fricción innecesaria.</h2>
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
        <p>
          MVP: Base Sepolia por defecto y transferencia ERC-20 simple. Sin contrato propio, sin
          custodia y sin pagos automáticos de premios.
        </p>
      </div>
    </section>
  )
}
