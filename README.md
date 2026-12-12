# eightbull

Torneos de billar (8-ball WPA) y dardos (501/Cricket) con entry fees en USDC sobre Base.

eightbull es la capa de inscripción, verificación de pagos, brackets y liquidación transparente.
El juego ocurre en el local. El backend no custodia claves ni firma por el usuario. Por defecto se
usa **Base Sepolia**; Base mainnet requiere configuración explícita.

> VIVA es un proyecto distinto y no forma parte de este repositorio.

## Estado

Scaffold funcional del MVP:

- Núcleo de reglas C++20 con tests (8-ball, 501, Cricket).
- Servicio Go único: API HTTP, indexer idempotente, MCP stdio/HTTP, migraciones.
- PostgreSQL 16 con migraciones versionadas y seed demo.
- Payment intents para **entry fees** y **suscripciones voluntarias**, ambos con importe exacto y `tx_hash` único.
- Liquidación de torneo con propuestas de premio 80/15/5; el envío real es multisig + hardware wallet.
- Frontend React 19 + Vite + Reown AppKit sobre wagmi/viem.
- Mesa de 8-ball 3D jugable, autoalojada bajo `/game/`, basada en el proyecto MIT de Cliff Pyles.
- Scripts de verificación y release determinista.

## Modelo de pago

El MVP usa **USDC sobre Base** y no custodia fondos:

1. **Torneo:** el jugador paga su entry fee por adelantado. Si pierde, pierde la entrada; si gana,
   recibe una propuesta de premio del pool. No existe un cargo posterior al partido ni una orden de
   cobro contra el perdedor: eso requeriría custodia, un contrato de escrow o una autorización
   firmada, y queda fuera del MVP.
2. **Suscripción voluntaria:** el jugador paga un plan mensual (Supporter, Club o Founder) y el
   indexer activa `wallet_subscriptions` cuando confirma la transferencia.
3. **Premios:** el backend solo calcula y registra propuestas. La salida real se firma con multisig
   y hardware wallet; después el operador registra el `txHash` del pago.

No se añade Ethereum mainnet ni ETH en esta fase: rompería el invariante de una sola cadena/USDC y
multiplicaría costes y superficie legal. Si se decide más adelante, debe ser un ADR y una migración
explícita, no un cambio silencioso.

## Arranque rápido

```bash
cp .env.example .env
docker compose up -d postgres
go run ./cmd/eightbull-core migrate
./scripts/seed-demo.sh
go run ./cmd/eightbull-core serve
```

En otra terminal:

```bash
cd apps/web
cp .env.example .env.local
bun install --frozen-lockfile
bun run dev
```

La API queda en `http://localhost:8080`, el MCP HTTP en `http://localhost:8080/mcp` y la web en
`http://localhost:5173`.

Sin `DATABASE_URL`, el servicio arranca con un store en memoria y torneos demo. Sin
`TREASURY_ADDRESS`, la web funciona en modo lectura y no permite crear payment intents. Sin
`VITE_REOWN_PROJECT_ID`, no se puede conectar la wallet; la web sigue mostrando torneos.

### Pago con tarjeta (Stripe)

La entrada y la suscripción también se pueden pagar con tarjeta vía Stripe Checkout (opción A: se
cobra en EUR a la cuenta de la organización, sin convertir a USDC). Rellena `STRIPE_SECRET_KEY` y
`STRIPE_WEBHOOK_SECRET`, apunta el webhook a `/v1/stripe/webhook` y ajusta `PUBLIC_WEB_URL` a la URL
pública de la web para las redirecciones de éxito/cancelación. En local:

```bash
stripe listen --forward-to localhost:8080/v1/stripe/webhook
```

Sin esas claves, `GET /v1/config` publica `cardPaymentsEnabled = false` y la web solo ofrece cripto.
Los precios fiat se fijan en `tournaments.card_price_cents` y `subscription_plans.price_cents`
(migración `0004_fiat_stripe.sql`).

El binario carga `.env` del directorio actual sin sobrescribir variables ya exportadas. Para
desactivarlo, usa `EIGHTBULL_SKIP_DOTENV=1`.

### Indexer

`serve` arranca la API y el MCP. Para que los pagos se confirmen, el indexer debe estar corriendo:

```bash
# Opción A: indexer dentro del mismo proceso
ENABLE_INDEXER=true go run ./cmd/eightbull-core serve

# Opción B: proceso separado
go run ./cmd/eightbull-core index
```

El indexer exige `DATABASE_URL` y `TREASURY_ADDRESS`. Sin indexer, los payment intents se crean
pero las inscripciones no se confirman.

### MCP

Con el servicio arrancado:

```bash
curl -s http://localhost:8080/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

O por stdio:

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | go run ./cmd/eightbull-core mcp
```

### Mesa 3D

La web incluye una mesa de práctica 8-ball servida desde `apps/web/public/game/`. Es el motor MIT
de Cliff Pyles, con física TypeScript portada de pooltool, adaptado para eightbull:

- Se abre desde **Jugar** o **Mesa de práctica**.
- Acepta nombres por query string (`?p1=...&p2=...`).
- El segundo jugador lo controla un oponente automático; tú solo juegas el asiento 1.
- El rival tiene dificultad ajustable (Fácil, Normal, Difícil) en Ajustes.
- Al empezar su turno, el rival orienta el taco hacia la jugada elegida; la espera ocurre con la puntería ya puesta.
- Emite `eightbull:game-ready` y `eightbull:game-over` por `postMessage` al contenedor React.
- PixiJS se carga desde `esm.sh`; para producción conviene vendorizarlo.
- Atribución y licencia en `apps/web/public/game/NOTICE.md`.

El resultado de la mesa es de práctica. Para un torneo, el organizador registra el ganador en el
endpoint admin y el backend genera las propuestas de premio.

#### Controles

Pulsa `Tab` hasta entrar en la mesa: a partir de ahí todo funciona con teclado. Con ratón, el
apuntado y la fuerza son continuos.

| Acción | Teclado | Ratón |
| --- | --- | --- |
| Girar el taco | `←` / `→` | Mover el cursor por el tapete desde la bola |
| Girar el taco fino | `Shift` + `←` / `→` | — |
| Cargar fuerza y golpear | Mantener `Espacio` o `Enter`, soltar para tirar | Arrastrar el taco hacia atrás y empujar |
| Golpear con el efecto ya elegido | `Espacio` o `Enter` (con la marca activa) | — |
| Abrir/cerrar el punto de efecto | `T` | Clic en la bola blanca |
| Mover el punto de efecto | `←` / `→` / `↑` / `↓` | Arrastrar sobre la bola |
| Mover el punto de efecto fino | `Shift` + flechas | — |
| Volver el efecto al centro | `C` | — |
| Levantar la blanca (salto) | `↑` / `↓` | — |
| Levantar la blanca fino | `Shift` + `↑` / `↓` | — |
| Declarar tronera del 8 | `P` (cicla las seis troneras) | Clic en la tronera |
| Colocar la bola en mano | `Ctrl` + flechas (`Shift` para fino) | Arrastrar la blanca |
| Cancelar el efecto o el tiro | `Esc` | — |
| Vista aérea / tras el taco | `V` o el botón de vista | Botón de la barra superior |
| Nueva partida | Botón «Nueva partida» | Botón |
| Sonido | Botón de sonido | Botón |
| Ajustes de reglas | Botón de ajustes | Botón |

Con `callEight` activo (por defecto) no se puede golpear hasta declarar tronera para el 8: con
teclado, `P` recorre las troneras hasta dejar marcada la que quieres.

La barra central se enciende mientras cargas el tiro (manteniendo `Espacio`/`Enter` o arrastrando el
taco) y muestra el porcentaje de fuerza en vivo. Después del golpe se queda unos segundos con la
fuerza real.

Cuando hay bola en mano, `Ctrl` + flechas mueve la blanca y `Shift` reduce el paso. El ratón sigue
funcionando para arrastrarla.

`↑` levanta el taco hasta 20° y `↓` lo baja. Al golpear con el taco levantado, la blanca salta por
encima de las bolas que tiene delante y aterriza unos 21–42 cm más allá, según la elevación. Sirve
cuando hay bolas en la línea o muy poco espacio. El salto no atraviesa bandas: si la blanca llega
a la banda, rebota.

### Admin de torneos

Configura `ADMIN_TOKEN` en `.env`. Sin token, `/v1/admin/*` responde 503.

```bash
# Registrar ganadores (place 1..3) y generar propuestas 80/15/5
curl -s -X POST http://localhost:8080/v1/admin/tournaments/11111111-1111-4111-8111-111111111111/settle \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"winners":[{"place":1,"wallet":"0x..."},{"place":2,"wallet":"0x..."}]}'

# Marcar una propuesta como pagada por multisig (solo registra el txHash externo)
curl -s -X POST http://localhost:8080/v1/admin/payouts/PAYOUT_ID/sent \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"txHash":"0x..."}'
```

### Suscripciones

```bash
curl -s http://localhost:8080/v1/subscription-plans
curl -s -X POST http://localhost:8080/v1/subscription-intents \
  -H 'Content-Type: application/json' \
  -d '{"planCode":"supporter","wallet":"0x..."}'
```

La suscripción se activa cuando el indexer confirma el pago y actualiza `wallet_subscriptions`.

### Compartir con Cloudflare

Para enseñar la web a alguien fuera de tu red:

```bash
./scripts/tunnel.sh 5173
```

Si quieres que la web pública use una API pública, abre un segundo túnel para la API y pon su URL
en `apps/web/.env.local` como `VITE_API_URL`. Las URLs `trycloudflare.com` son temporales; para
producción usa un named tunnel con tu dominio y autenticación.

### Despliegue en Cloudflare

La web se publica como Worker con assets estáticos (`apps/web/wrangler.jsonc`) en
`https://eightbull.senseikatana.com`. Requiere Wrangler autenticado:

```bash
cd apps/web
VITE_API_URL=https://api.eightbull.senseikatana.com bun run build
wrangler deploy
```

La configuración sirve `dist/` y reescribe las rutas desconocidas a `index.html`. El binario Go no
corre en Workers: ahora mismo solo está desplegada la web y la API queda pendiente. Mientras
`api.eightbull.senseikatana.com` no exista, la sección de torneos muestra el aviso de conexión y la
mesa 3D funciona igual.

## Verificación

```bash
./scripts/verify.sh
```

El gate ejecuta formato, lint, typecheck, tests y builds de Go, C++ y web. El release determinista:

```bash
./scripts/Assembly-strict.sh
cd dist && sha256sum -c SHA256SUMS
```

## Documentación

- `AGENTS.md`: reglas operativas.
- `docs/product-brief.md`: alcance de producto.
- `docs/architecture.md`: arquitectura, idempotencia, seguridad y MCP.
- `docs/adr/0001-payment-model.md`: decisión sobre entrada, suscripción, premios y por qué no ETH.
- `docs/adr/0002-stripe-card-payments.md`: pago con tarjeta (Stripe Checkout), opción A y por qué no
  onramp/Lemon Squeezy.
- `docs/business-model.md`: unit economics, costes y riesgos.
- `docs/roadmap.md`: MVP de 4 semanas y siguientes pasos.

## Seguridad

- No custodial: la wallet firma en el cliente.
- `tx_hash` es único en `chain_events`; el indexer solo acredita con confirmaciones.
- Cada pago se asocia a un `payment_intent` por importe exacto (precio + salt de micro-USDC), ya sea
  de torneo o suscripción. Los pagos con tarjeta usan `fiat_payments` y un webhook firmado de Stripe
  como única fuente de confirmación.
- El número de tarjeta nunca toca eightbull: el Checkout alojado de Stripe gestiona el cobro; solo se
  guardan importe, estado y el `session.id` de Stripe.
- MCP es read-only; ninguna tool firma ni envía transacciones.
- Los premios se pagan con multisig + hardware wallet, fuera del software. El backend solo registra
  propuestas y el txHash externo.
- `ADMIN_TOKEN` protege los endpoints de liquidación; no se expone al frontend.
- No commitees `.env`, claves privadas ni seeds.
- Para probar en Base Sepolia necesitas ETH de testnet para gas y USDC de testnet. Sin ETH, la
  transferencia no se puede firmar aunque tengas USDC.
- La mesa 3D es un componente MIT de terceros; su licencia y atribución están en
  `apps/web/public/game/NOTICE.md`.

## Aviso

Los torneos con entry fee pueden estar regulados según la jurisdicción. USDC no elimina obligaciones
de KYC/AML, fiscalidad, consumo ni juego responsable. El modelo de negocio de este repositorio no
garantiza ingresos; requiere validación comercial y legal antes de operar con dinero real.
