# ADR 0002 — Pago con tarjeta mediante Stripe Checkout

- Estado: aceptado para el MVP
- Fecha: 2026-12-11
- Contexto: `AGENTS.md`, `docs/architecture.md`, ADR 0001

## Contexto

Se pidió “todo el sistema con Stripe” para pagar torneos y suscripciones con tarjeta. Se evaluaron
dos variantes:

- **Opción B:** usar Stripe Crypto Onramp para entregar USDC en la wallet del jugador. La cobertura
  de USDC en Base para la UE/España no está garantizada por Stripe; dejarla como base del cobro
  haría depender el negocio de un producto regional y cambiante.
- **Opción A:** Stripe Checkout cobra en EUR a la cuenta de la tesorería y la inscripción se
  concilia como cualquier otro pago.

También se comparó **Lemon Squeezy**: es *merchant of record* de productos digitales (≈5 % + 0,50
USD, con recargos por internacional/PayPal/suscripción) y **no** es un on-ramp de cripto. No encaja
para entry fees de torneo y sale más caro que Stripe España (1,5 % + 0,25 € tarjetas EEE) en tickets
pequeños.

## Decisión

1. **Opción A con Stripe Checkout.** Se cobra en fiat a la cuenta de Stripe de la organización. El
   MVP **no** convierte a USDC. La opción B (fiat → USDC a la wallet del jugador) queda para fase 2,
   con un on-ramp no-Stripe (MoonPay, Transak, Coinbase Onramp) si se valida.
2. **Tablas separadas.** `payment_intents` (cripto) y `fiat_payments` (tarjeta) no se mezclan. La
   idempotencia fiat usa `provider_session_id`/`provider_payment_intent_id`, no `tx_hash`.
3. **Solo servidor.** La creación de la sesión y la confirmación viven en el binario Go. El frontend
   solo pide la URL de checkout y hace polling del estado.
4. **Webhook firmado.** `/v1/stripe/webhook` verifica `Stripe-Signature` (HMAC-SHA256,
   `STRIPE_WEBHOOK_SECRET`) con tolerancia de 5 minutos. Es el único camino que marca un pago como
   `paid`; la API de creación no cobra.
5. **Sin datos de tarjeta.** eightbull nunca ve el PAN; el Checkout alojado de Stripe gestiona el
   pago. El backend guarda importe, estado, `session.id` y metadata mínima.
6. **Misma cola de conciliación.** `ConfirmFiatPayment` crea la inscripción o activa la suscripción
   con la misma validación de plazas/duplicados que un pago cripto y es idempotente ante reintentos.
7. **Precio fiat explícito.** `tournaments.card_price_cents` y `subscription_plans.price_cents`
   fijan el importe; no se deriva del entry fee en cada petición. La UI solo muestra el botón de
   tarjeta cuando hay precio y Stripe está configurado.

## Consecuencias

- La entrada queda en fiat en la cuenta de Stripe; el escrow on-chain y los premios en USDC siguen
  siendo la vía cripto. La contabilidad debe separar ambos flujos.
- Sin `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`, la tarjeta queda desactivada y la web solo ofrece
  cripto. `GET /v1/config` publica `cardPaymentsEnabled` para que el frontend se adapte.
- Los reembolsos se ejecutan desde el panel de Stripe; eightbull solo registra el estado
  (`refund_pending`/`refunded`) y el motivo.
- Las disputas (`charge.dispute.created`) se registran como `disputed`, pero el MVP no automatiza la
  defensa.
- Los pagos `pending` reservan plaza hasta que Stripe expira la sesión (evento
  `checkout.session.expired`) o se confirma el pago.

## Alternativas descartadas

- **Stripe Crypto Onramp (opción B) ahora:** dependencia regional para USDC en Base en la UE;
  además el onramp es para el jugador, no para conciliar un ticket de torneo. Se pospone.
- **Lemon Squeezy:** MoR pensado para software/digital; más caro y sin on-ramp.
- **PayPal:** peor idempotencia y UX que Checkout; sin ventaja de coste.
- **Stripe Payment Element propio:** más superficie PCI y de frontend; Checkout alojado cubre el MVP.
- **Derivar el precio fiat del entry fee en tiempo real:** tipos de cambio y redondeos harían la
  contabilidad frágil; se prefiere un precio explícito por torneo/plan.
