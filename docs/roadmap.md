# Roadmap — eightbull

## Semana 1 — Fundaciones (hecho en este scaffold)

- [x] Núcleo C++20 con reglas de 8-ball, 501 y Cricket, sin red.
- [x] Binario Go único: `serve`, `index`, `mcp`, `migrate`, `version`.
- [x] Esquema PostgreSQL con `tx_hash` único, payment intents y ledger de premios.
- [x] Indexer con confirmaciones, cursor persistido y `ON CONFLICT DO NOTHING`.
- [x] RPC Base: `eth_getLogs` + hints WebSocket.
- [x] MCP read-only con 5 tools y 2 resources.
- [x] API HTTP de lectura + creación de payment intents.
- [x] Payment intents para entry fees y suscripciones voluntarias.
- [x] Liquidación de torneo con propuestas 80/15/5 y registro de txHash multisig.
- [x] Frontend React 19 con Reown AppKit, suscripciones y flujo de pago USDC.
- [x] Pago con tarjeta vía Stripe Checkout (opción A) con webhook firmado y conciliación idempotente.
- [x] Mesa de 8-ball 3D MIT autoalojada y puente `postMessage`.
- [x] Scripts `verify.sh` y `Assembly-strict.sh`.
- [x] Tests unitarios Go y C++; build de web.

## Semana 2 — Piloto testnet

- [ ] Desplegar API + PostgreSQL en un entorno de staging.
- [ ] Configurar `proxyd` y un RPC de respaldo.
- [ ] Multisig de tesorería en Base Sepolia con hardware wallet.
- [ ] 3 locales piloto y 50–100 jugadores.
- [ ] Probar el flujo completo con USDC de testnet y gas patrocinado o explicado.
- [ ] Probar suscripciones y renovación con varias wallets.
- [ ] Probar liquidación de un torneo y salida multisig de premios.
- [ ] Medir conversión payment intent → inscripción y tiempo de conciliación.
- [ ] Panel administrativo mínimo para crear torneos y ver escrow (autenticado).
- [x] Rate limiting básico de payment intents (3/wallet, 30/min/IP) y logs sin secretos.
- [ ] Rate limiting distribuido, WAF y protección anti-abuso para mainnet.

## Semana 3 — Mainnet controlado

- [ ] Revisión legal de la jurisdicción del piloto.
- [ ] Términos de torneo, política de reembolsos y juego responsable.
- [ ] Tesorería mainnet con multisig + hardware wallet.
- [ ] Límites de exposición y procedimiento de incidentes.
- [ ] Primer torneo mainnet con entry fee pequeño y prize pool acotado.
- [ ] Conciliación manual de respaldo y auditoría de cada payout.
- [ ] No escribir contratos propios todavía.

## Semana 4 — Validación comercial

- [ ] 50 locales contactados, 10 activados, 500 jugadores registrados.
- [ ] Suscripción de club o licencia B2B con al menos 3 locales.
- [ ] Reporte de unit economics reales: margen por torneo, CAC, retención.
- [ ] Decidir si se financia el siguiente ciclo o se ajusta el modelo.
- [ ] Publicar métricas internas y aprendizajes.

## Fase 2 — Después de validar

- Completar reglas WPA (tiros cantados, safeties, bola en mano) y tests de mesa.
- Smart accounts + paymaster para eliminar la fricción de gas.
- Plugin TUI de OpenCode para consultar torneos y estado del indexer.
- Contrato de escrow/payouts con multisig y límites, solo si el volumen lo justifica.
- Suscripciones de club on-chain o con facturación fiat.
- Coaching con IA sobre el core de reglas.
- Rankings, ligas y temporadas.
- Expansión a una segunda ciudad/país con revisión legal local.

## No hacer todavía

- Multi-chain.
- Contratos propios sin volumen validado.
- Pagos automáticos de premios desde el backend.
- Custodia de claves o seeds.
- KYC completo antes de saber si el negocio existe.
- Prometer prize pools no cubiertos por inscripciones confirmadas.
