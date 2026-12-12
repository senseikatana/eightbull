# Arquitectura — eightbull

Documento de referencia técnica del MVP. Si hay conflicto con `AGENTS.md`, manda `AGENTS.md` para
las reglas operativas y este documento para el diseño.

## Principios

1. **La cadena es la fuente de verdad del pago.** El backend no acepta capturas de pantalla ni
   webhooks de terceros como prueba de pago.
2. **Idempotencia por `tx_hash`.** Una transacción produce como máximo una fila en `chain_events` y
   como máximo una inscripción.
3. **No custodial.** La wallet firma en el cliente; el servidor solo verifica direcciones, importes
   y confirmaciones. Nunca almacena seeds ni claves privadas.
4. **Una sola cadena.** Base mainnet o Base Sepolia. USDC únicamente.
5. **MCP read-only.** Ninguna tool puede firmar, transferir ni aprobar pagos.
6. **Una sola política económica.** El reparto 80/15/5 vive en `internal/prizes`.

## Vista de componentes

```text
┌──────────────┐      firma       ┌──────────────────────┐
│  apps/web    │ ───────────────▶ │  Wallet del jugador  │
│  React 19    │                  │  Reown AppKit/wagmi  │
└──────┬───────┘                  └──────────┬───────────┘
       │ HTTP                                │ USDC Transfer
       ▼                                     ▼
┌──────────────────────────────────────────────────────────┐
│                    cmd/eightbull-core                    │
│  ┌──────────┐  ┌───────────┐  ┌────────┐  ┌───────────┐  │
│  │ API HTTP │  │  Indexer  │  │  MCP   │  │ Migrator  │  │
│  └────┬─────┘  └─────┬─────┘  └───┬────┘  └─────┬─────┘  │
│       └──────────────┴────────────┴─────────────┘        │
│                          │                               │
│                    store.Store                           │
└──────────────────────────┬───────────────────────────────┘
                           ▼
                 PostgreSQL 16 (Docker)

RPC: Base proxyd / RPC público
  - WebSocket: señal de baja latencia para logs Transfer
  - HTTP eth_getLogs: catch-up, cursor y confirmaciones
```

El binario Go es único. Los comandos son `serve`, `index`, `mcp`, `migrate` y `version`.
`serve` no inicia el indexer por defecto: usa `ENABLE_INDEXER=true` o el comando `index` en un
proceso separado. Sin indexer, los intents se crean pero no se confirman inscripciones.

El núcleo C++ se compila como librería estática y se prueba con CTest. En este MVP el servicio Go no
ejecuta las reglas del juego: almacena torneos, pagos y brackets. La integración launcher/JWT y el
render quedan para la siguiente fase.

## Flujo de pago

`payment_intents` tiene dos tipos: `tournament` y `subscription`. Ambos usan el mismo importe exacto
(`precio + salt`) y la misma clave de idempotencia.

### Torneo

1. La web pide `POST /v1/payment-intents` con `{tournamentId, wallet}`.
2. El backend bloquea el torneo, comprueba plazas y crea un `payment_intent` con:
   - `amount_micro_usdc = entry_fee + salt`, con `salt` entre 1 y 999.
   - `expires_at = now + 30 min`.
3. La web muestra el importe exacto y la tesorería. El jugador firma `transfer(treasury, amount)`.
4. El indexer busca logs `Transfer` con `to = treasury` y `token = USDC`.
5. Cuando el bloque tiene `REQUIRED_CONFIRMATIONS`, el indexer llama a `ConfirmEvent`.
6. `ConfirmEvent`:
   - inserta el evento con `ON CONFLICT (tx_hash) DO NOTHING`;
   - si no insertó y el evento existente ya está conciliado, lo devuelve sin volver a acreditar;
   - si no insertó pero el evento está `unmatched`, reintenta la conciliación usando el timestamp
     de primera observación del evento (no un intent creado después);
   - busca un intent abierto con `wallet = from`, `amount = amount`, creado antes del evento y
     todavía vigente;
   - si es de torneo, bloquea el torneo, comprueba plazas/duplicados y crea la inscripción;
   - si es de suscripción, valida el plan y hace upsert en `wallet_subscriptions` extendiendo
     `valid_until` desde la fecha vigente o desde ahora.
7. La web hace polling de `GET /v1/payment-intents/{id}` hasta ver `matched`.

### Suscripción voluntaria

1. La web pide `GET /v1/subscription-plans`.
2. El jugador elige plan y la web pide `POST /v1/subscription-intents`.
3. El flujo de pago es idéntico al de torneo, con `kind = 'subscription'` y `plan_code`.
4. Al confirmar, el indexer actualiza `wallet_subscriptions` con el tier y `valid_until`.
5. Renovar el mismo plan genera otro intent; el periodo se extiende, no se solapa.

El salt evita que dos jugadores paguen exactamente lo mismo en la misma ventana y permite conciliar
sin memo on-chain ni contrato propio. El índice único parcial
`(wallet, amount_micro_usdc) WHERE status = 'open'` impide colisiones. La conciliación acepta un
margen de 10 minutos después de `expires_at` para cubrir el lag del indexer, pero nunca acepta un
intent creado después de la primera observación del pago.

## Pago con tarjeta (Stripe, opción A)

Stripe Checkout cobra en EUR a la cuenta de la tesorería. **No** convierte a USDC: la entrada queda
en fiat y los premios se siguen pagando en USDC con multisig. Es la única integración de tarjeta
soportada por el MVP; `fiat_payments` y `payment_intents` son tablas distintas y no se mezclan.

### Flujo de torneo

1. La web pide `POST /v1/fiat/tournament-checkout` con `{tournamentId, wallet}`.
2. El backend bloquea el torneo, comprueba plazas/duplicados y crea un `fiat_payment`
   (`kind = 'tournament'`, `amount_cents = tournaments.card_price_cents`). Si ya existe uno
   `pending` para esa wallet y torneo, reutiliza su checkout.
3. El backend crea la sesión con la API de Stripe (`mode=payment`, `client_reference_id` y
   `metadata[fiat_payment_id]`) y persiste `provider_session_id` y `checkout_url`.
4. La web redirige a la URL de Stripe Checkout. La tarjeta se introduce en el dominio de Stripe.
5. Stripe llama a `POST /v1/stripe/webhook`. El servidor valida `Stripe-Signature` (HMAC-SHA256,
   tolerancia de 5 minutos) y, si `checkout.session.completed` trae `payment_status = paid`,
   llama a `ConfirmFiatPayment`.
6. `ConfirmFiatPayment` bloquea el pago por `provider_session_id`, comprueba plazas/duplicados y
   crea la inscripción (`payment_method = 'fiat'`, `fiat_payment_id`). Es idempotente: un segundo
   webhook con el mismo `session.id` devuelve el pago ya `paid` sin duplicar la inscripción.
7. La web vuelve a `/pago/exito?fiat={id}` y hace polling de `GET /v1/fiat/payments/{id}`.

El mismo flujo con `POST /v1/fiat/subscription-checkout` y `{planCode, wallet}` activa
`wallet_subscriptions` con `payment_method = 'fiat'` y extiende `valid_until` desde la fecha vigente.

Estados: `pending → paid`, o `failed`/`expired` si Stripe falla o la sesión caduca. Si al confirmar
el torneo ya no admite plazas o la wallet ya estaba inscrita, el pago pasa a `refund_pending` y se
devuelve el motivo; el reembolso se hace desde el panel de Stripe. `charge.refunded` y
`charge.dispute.created` actualizan el pago a `refunded`/`disputed`.

### Configuración

| Variable | Uso |
| --- | --- |
| `STRIPE_SECRET_KEY` | Clave secreta (`sk_...`). Sin ella, el pago con tarjeta queda desactivado. |
| `STRIPE_WEBHOOK_SECRET` | Secreto `whsec_...` del endpoint de webhook. Obligatorio para aceptar webhooks. |
| `STRIPE_CURRENCY` | Moneda de cobro (ISO-4217, por defecto `eur`). |
| `PUBLIC_WEB_URL` | Base de las URLs de éxito/cancelación (`/pago/exito`, `/pago/cancelado`). |

`GET /v1/config` publica `cardPaymentsEnabled` y `fiatCurrency`; la web solo muestra el botón de
tarjeta cuando hay precio fiat (`cardPriceCents`/`priceCents > 0`) y Stripe está configurado.

## Idempotencia y confirmaciones

- `chain_events.tx_hash` es `UNIQUE`.
- `registrations.tx_hash` también es `UNIQUE` y referencia al evento.
- `payment_intents.matched_tx_hash` es `UNIQUE`.
- El cursor del indexer se guarda en `indexer_state` (`logs_cursor`).
- Si `INDEXER_START_BLOCK=0` y no hay cursor, el indexer cubre los últimos ~30 minutos de bloques
  (900 bloques en Base) para no escanear desde génesis ni perder pagos recientes. Para backfill hay
  que fijar un bloque inicial explícito.
- Si el proceso cae después de insertar el evento y antes de avanzar el cursor, al reiniciar vuelve
  a leer el bloque. `ON CONFLICT DO NOTHING` evita duplicados; si el evento quedó `unmatched`, el
  reintento intenta conciliarlo con intents creados antes de la primera observación del pago.
- `REQUIRED_CONFIRMATIONS` por defecto es 12. Un bloque es seguro cuando
  `head - block + 1 >= REQUIRED_CONFIRMATIONS`.
- El WebSocket solo despierta al indexer; la fuente de verdad es `eth_getLogs` vía HTTP. Si el
  socket se corta, el polling sigue avanzando.
- Limitación conocida: un reorg más profundo que `REQUIRED_CONFIRMATIONS` requiere reconciliación
  manual. La tool `audit_reorg_confirmations` ayuda a detectarlo, pero no lo revierte.

## RPC engine y WAL del indexer

Todo acceso a Base pasa por `internal/rpc.Engine` (invariante 18). Solo expone lectura:
`eth_chainId`, `eth_blockNumber`, `eth_getLogs`, `eth_getTransactionReceipt` y
`eth_getBlockByNumber`. Cualquier otro método (envío, firma) devuelve `ErrMethodNotAllowed` antes de
salir a la red.

- **Failover:** los endpoints HTTP se ordenan por salud. Un fallo pone el endpoint en cooldown
  (`30s` por defecto) y la lectura pasa al siguiente. Hay `MaxAttempts` intentos por llamada.
- **Cadena:** cada endpoint responde `eth_chainId` antes de usarse. Si no coincide con `CHAIN_ID`
  queda deshabilitado; nunca se usa para leer.
- **WebSocket:** solo despierta al indexer. Sus mensajes no se confían: los datos siempre se releen
  por HTTP.

Verificación antes de acreditar (`Engine.VerifyTransfer`): receipt con status `1`, exactamente una
transferencia del token en la transacción, destino igual a la tesorería, y bloque del receipt igual
al bloque canónico. Un rechazo definitivo (`ErrRejected`) descarta el evento. Un error de red se
reintenta y no avanza el cursor.

WAL (`indexer_wal`, migración `0005`): para cada rango se persiste la intención `pending` antes de
consultar el RPC. El orden es: `BeginScan` → aplicar eventos con `ConfirmEvent` → `SetCursor` →
`CompleteScan`. Si el proceso cae en medio, el siguiente `Sync` reejecuta los rangos `pending` antes
de avanzar. Como `ConfirmEvent` es idempotente por `tx_hash`, la repetición no duplica nada. El RPC y
la base no comparten transacción: el boundary es *at-least-once* con aplicación idempotente.

Los rangos se trocean con `MaxBlockRange` tanto en los escaneos nuevos como en los recuperados.
`BASE_HTTP_FALLBACK_URLS` añade endpoints de respaldo separados por comas.

## Esquema PostgreSQL

| Tabla | Responsabilidad |
| --- | --- |
| `chain_events` | Transfer normalizado, `tx_hash` único, estado e intent asociado. |
| `tournaments` | Torneo, juego, entry fee, plazas, estado y fecha. |
| `subscription_plans` | Planes voluntarios (Supporter, Club, Founder), precio y periodo. |
| `payment_intents` | Importe exacto reservado por wallet; `kind` torneo/suscripción. |
| `fiat_payments` | Checkout de Stripe (tarjeta) para torneo/suscripción; idempotencia por `provider_session_id`. |
| `registrations` | Inscripción confirmada; única por torneo y wallet. Pago cripto o fiat. |
| `wallet_subscriptions` | Tier de suscripción de club, con `tx_hash` o `fiat_payment_id`. |
| `prize_payouts` | Propuestas de premio; `sent` exige operación multisig externa. |
| `indexer_state` | Cursor de bloques procesados. |
| `indexer_wal` | Intenciones de escaneo de rangos (`pending`/`done`) para recuperarse tras un fallo. |
| `schema_migrations` | Versiones aplicadas por el migrator. |

Migraciones en `db/migrations/*.sql`, embebidas con `//go:embed`. Seed demo en
`db/seeds/demo.sql` (no se aplica automáticamente).

## API HTTP

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/healthz` | Healthcheck con ping a la base. |
| `GET` | `/v1/config` | Chain ID, USDC, tesorería, confirmaciones, política 80/15/5 y estado de tarjeta. |
| `GET` | `/v1/tournaments` | Torneos con plazas ocupadas. |
| `GET` | `/v1/tournaments/{id}` | Detalle de torneo. |
| `GET` | `/v1/tournaments/{id}/bracket` | Inscripciones confirmadas. |
| `GET` | `/v1/subscription-plans` | Planes voluntarios activos. |
| `GET` | `/v1/events/{txHash}` | Evento, confirmaciones y flag `safe`. |
| `GET` | `/v1/wallets/{wallet}/subscription` | Tier de suscripción. |
| `GET` | `/v1/escrow` | Saldo confirmado, pendiente y pagado. |
| `GET` | `/v1/policy/economics` | Política económica. |
| `POST` | `/v1/payment-intents` | Crea o reutiliza un intent de torneo. |
| `POST` | `/v1/subscription-intents` | Crea o reutiliza un intent de suscripción. |
| `GET` | `/v1/payment-intents/{id}` | Estado del intent (torneo o suscripción). |
| `POST` | `/v1/fiat/tournament-checkout` | Crea la sesión de Stripe Checkout para una inscripción. |
| `POST` | `/v1/fiat/subscription-checkout` | Crea la sesión de Stripe Checkout para una suscripción. |
| `GET` | `/v1/fiat/payments/{id}` | Estado del pago con tarjeta. |
| `POST` | `/v1/stripe/webhook` | Webhook firmado de Stripe (único que confirma un pago fiat). |
| `POST` | `/v1/admin/tournaments/{id}/settle` | Registra ganadores y propone premios (Bearer `ADMIN_TOKEN`). |
| `GET` | `/v1/admin/tournaments/{id}/payouts` | Consulta propuestas de premio (admin). |
| `POST` | `/v1/admin/payouts/{id}/sent` | Registra el `txHash` de una salida multisig (admin). |
| `POST` | `/mcp` | MCP Streamable HTTP (JSON). |

La API no firma transacciones. La liquidación de premios requiere un panel administrativo
autenticado y, para el envío real, multisig fuera del software.

## MCP

Transportes:

- `eightbull-core mcp`: JSON-RPC por stdio, una línea por mensaje.
- `POST /mcp`: JSON-RPC por HTTP. Devuelve `application/json`; los clientes que exigen SSE puro
  necesitan un proxy compatible.

Tools:

| Tool | Entrada | Uso |
| --- | --- | --- |
| `verify_tx_idempotency` | `txHash` | Existencia, estado y seguridad del evento. |
| `get_tournament_bracket_status` | `tournamentId` | Torneo e inscripciones. |
| `query_wallet_subscription_tier` | `wallet` | Tier y vigencia. |
| `estimate_l2_gas_and_payout` | `entryFeeMicroUsdc`, `players` | Reparto y gas estimado. |
| `audit_reorg_confirmations` | `txHash` | Confirmaciones vs umbral. |
| `list_subscription_plans` | — | Planes voluntarios activos. |
| `get_tournament_payouts` | `tournamentId` | Propuestas y estado de premios. |

Resources:

- `chain://base/escrow-balance`
- `db://tournaments/active-brackets`

Guardrails:

- No hay tools de escritura.
- No hay claves ni seeds en el proceso MCP.
- Los pagos de premios están fuera del alcance del agente y del backend.

## Frontend

- React 19 + Vite + TypeScript.
- Reown AppKit v2 sobre wagmi/viem.
- Sin project ID, la app arranca en modo lectura y muestra la configuración faltante.
- El usuario firma `transfer` de USDC; la web nunca pide la seed.
- La política 80/15/5 y la tesorería vienen de `/v1/config`, no están hardcodeadas.
- El polling del intent se detiene al ver `matched`.
- Suscripciones: planes desde `/v1/subscription-plans` y pago por `/v1/subscription-intents`.
- Mesa 3D: `apps/web/public/game/` contiene el build MIT de Cliff Pyles. Se abre en un iframe a
  pantalla completa y emite `game-ready`/`game-over` por `postMessage`. El resultado es de práctica;
  no se envía solo a un torneo. PixiJS se carga desde `esm.sh`; para producción hay que vendorizarlo.
- La mesa 3D usa su propio referee en JavaScript y **no es la autoridad del torneo**. El núcleo C++
  sigue siendo la referencia de reglas para el launcher; el organizador registra el resultado.
- La atribución y la licencia están en `apps/web/public/game/NOTICE.md`.

### Multiidioma

- La web soporta **español (por defecto), inglés y catalán**. El selector `ES / EN / CA` vive en la
  cabecera y el idioma se persiste en `localStorage` bajo `i18n.language`.
- En la primera visita se detecta el idioma con `navigator.language`; si no es `es`, `en` o `ca`, se
  usa español. Cambiar de idioma actualiza `<html lang>`, el título y la meta description.
- Los textos de UI están en `apps/web/src/lib/translations.ts`; los datos del servidor (nombres de
  torneos, planes, tiers) no se traducen. Importes y fechas se formatean con el locale activo
  (`es-ES`, `en-GB`, `ca-ES`).
- La mesa 3D vendorizada lee el mismo `i18n.language`; tiene catálogos propio en
  `apps/web/public/game/app/locales/{es,en,ca}.eightbull.js`.
- El tono de las copias mantiene la competición: torneos con pique, bracket, podio y bote visible,
  preparado para carteles de combates o torneos reales sin cambiar la lógica de pagos.

## Operación

```bash
cp .env.example .env
docker compose up -d postgres
go run ./cmd/eightbull-core migrate
./scripts/seed-demo.sh
go run ./cmd/eightbull-core serve
```

El binario carga `.env` del directorio actual sin sobrescribir variables ya exportadas. Para
desactivarlo: `EIGHTBULL_SKIP_DOTENV=1`. `HTTP_ADDR` por defecto es `127.0.0.1:8080`; en producción
se pone `:8080` detrás del reverse proxy.

Configura `ADMIN_TOKEN` para habilitar `/v1/admin/*`. Sin token, la liquidación y el registro de
pagos multisig quedan deshabilitados (503).

Para indexar en un proceso separado:

```bash
go run ./cmd/eightbull-core index
```

Para release:

```bash
./scripts/Assembly-strict.sh
```

## Seguridad y límites

- `TREASURY_ADDRESS` debe ser una multisig operada por hardware wallets, no una wallet personal.
- El backend no tiene claves privadas. Si se compromete, no puede mover fondos.
- `ADMIN_TOKEN` es obligatorio para liquidar torneos; no se expone al frontend ni se commitea.
- Los logs no deben imprimir `.env`, seeds, tokens ni cabeceras de autorización.
- El backend solo propone premios. El envío real se firma con multisig y se registra después con
  el `txHash` externo. No hay custodia ni pago automático.
- Nunca se cobra a un perdedor después del partido: la entrada se paga por adelantado. Un modelo de
  “paga solo si pierdes” sin depósito requeriría contrato de escrow, firma EIP-712 o custodia, y no
  está en este MVP.
- La suscripción es voluntaria y no promete premios ni rentabilidad.
- Rate limiting de la API y del MCP HTTP queda pendiente para producción; el despliegue actual
  asume un reverse proxy con límites.
- El MVP limita a 3 intents abiertos por wallet y 30 solicitudes de payment intent por minuto e IP.
  Es una defensa básica en memoria; un despliegue serio necesita rate limiting distribuido y WAF.
  Detrás de un reverse proxy hay que preservar la IP real en `RemoteAddr`; no se confía en
  `X-Forwarded-For` por defecto.
- Antes de mainnet: revisión legal por jurisdicción, KYC/AML si aplica, términos de torneo,
  política de reembolsos y juego responsable.
- No se promete prize pool sobre intents abiertos: solo sobre eventos confirmados.
- Crear un payment intent no requiere firma de wallet; es una reserva sin fondos. Un atacante
  podría reservar plazas con direcciones ajenas. El límite por wallet/IP reduce el abuso; para
  producción conviene exigir una firma EIP-712 o una sesión autenticada.
- Los pagos no conciliados o rechazados quedan en la tesorería y requieren un proceso de reembolso
  manual. El MVP no ejecuta refunds automáticos.
- TLS y rate limiting distribuido deben terminar en el reverse proxy/WAF de producción; este
  binario no implementa TLS.
