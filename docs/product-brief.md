# Brief de producto — eightbull

Torneos presenciales de billar (8-ball WPA) y dardos (501/Cricket) con entry fees en USDC sobre
Base. El producto digital es la capa de inscripción, verificación de pagos, brackets y liquidación
transparente; el juego ocurre en el local.

## Propuesta de valor

- **Para jugadores:** inscripción en segundos con wallet, prize pool visible y reglas claras.
- **Para locales y clubes:** herramientas de torneo, cobro automático de entry fees y una fuente
  adicional de tráfico recurrentes.
- **Para organizadores:** brackets, estado de pagos y reportes de escrow sin hojas de cálculo.

## Juegos del MVP

1. **8-ball WPA** en mesa de billar.
2. **Dardos 501** con salida doble opcional.
3. **Dardos Cricket** con targets 15–20 y bull.

El núcleo C++ implementa las reglas básicas y se prueba sin red. El render, la wallet y el
matchmaking quedan fuera de `core/`. La mesa 3D jugable usa su propio referee JavaScript (vendor MIT)
como práctica; la autoridad del torneo es el organizador + reglas WPA, no el referee de la mesa.

## Modelo de negocio

- **Pilar principal:** entry fee por torneo. Reparto único 80 % premios, 15 % operaciones, 5 % fondo
  comunitario. El porcentaje se aplica en `internal/prizes` y se expone por API.
- **Suscripción voluntaria:** planes Supporter (5 USDC/mes), Club (15 USDC/mes) y Founder
  (50 USDC/mes), pagados en USDC sobre Base.
- **Pago con tarjeta:** entrada y suscripción en EUR vía Stripe Checkout (opción A). El cobro va a la
  cuenta de la organización; eightbull no convierte a USDC ni almacena datos de tarjeta.
- **Licencia B2B:** 49–199 €/mes por local según volumen, marca y soporte.
- **Coaching con IA (fase posterior):** freemium; no es requisito del MVP y nunca firma pagos.

Los premios se pagan con multisig + hardware wallet. El software no custodia fondos ni firma por el
usuario. El modelo de “el que pierde paga” se implementa como **entrada pagada por adelantado**: el
perdedor pierde su entrada y el ganador recibe una propuesta de premio. No se cobra al perdedor
después del partido.

## Alcance del MVP

- Base Sepolia por defecto; Base mainnet solo con configuración explícita.
- USDC ERC-20 transfer a tesorería; sin contrato propio.
- Payment intent con importe exacto (precio + salt de micro-USDC) para torneos y suscripciones.
- Checkout con tarjeta (Stripe) para torneos y suscripciones, conciliado por webhook firmado.
- Indexer idempotente con `tx_hash` único y `N` confirmaciones.
- API HTTP de lectura + creación de payment intents + suscripciones + liquidación admin.
- MCP read-only con herramientas de verificación, consulta, planes y payouts.
- Frontend React con Reown AppKit; el usuario firma en su wallet.
- Web multiidioma (español, inglés y catalán) con selector, detección del navegador y persistencia local.
- Mesa de 8-ball 3D jugable (motor MIT de Cliff Pyles) como práctica local.
- Migraciones PostgreSQL versionadas y seed de torneos demo.

## Fuera de alcance

- VIVA, el SaaS de vídeo con IA y cualquier otra marca o economía.
- Contratos Solidity propios antes de validar el volumen.
- Multi-chain o Ethereum mainnet/ETH; el MVP se queda en Base + USDC.
- Cobrar al perdedor después del partido sin depósito o autorización firmada.
- Custodia de claves o seeds.
- Pago automático de premios desde el backend.
- Apuestas, cash-out o mercados secundarios.
- KYC/AML completo; antes de operar con dinero real hay que resolver la parte legal por jurisdicción.

## Métricas de éxito iniciales

- Torneos creados y jugadores inscritos por semana.
- Conversión de payment intent → transferencia confirmada.
- Porcentaje de pagos conciliados sin intervención manual.
- Retención de locales y jugadores a 30/60 días.
- Margen operativo después de costes de RPC, hosting, soporte y adquisición.

## Riesgos que no se ignoran

- **Legal y fiscal:** los torneos con entry fee pueden estar regulados según el país. USDC no elimina
  obligaciones de KYC/AML, consumo, juego responsable ni impuestos.
- **Reorgs y pagos:** las confirmaciones reducen el riesgo, pero no eliminan todos los reorgs. El
  escrow y la conciliación deben ser auditables.
- **Adopción:** el flujo wallet-first es fricción para jugadores de bar. La suscripción de club y el
  pago asistido por el local son palancas de adopción.
- **Liquidez del prize pool:** no se promete un prize pool que no esté cubierto por inscripciones
  confirmadas.
