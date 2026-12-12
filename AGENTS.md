# eightbull

Torneos de billar (8-ball WPA) y dardos (501/Cricket) con entry fees en USDC sobre Base.
Repo con scaffold inicial del MVP. Este archivo es la fuente de verdad operativa; la arquitectura
detallada vive en `docs/architecture.md` y el alcance de producto en `docs/product-brief.md`.

> **VIVA es otro proyecto.** No forma parte de eightbull. No se mezclan marcas, tesorería, wallets,
> migraciones, roadmap ni variables de entorno con VIVA ni con el SaaS de vídeo con IA. El material
> separado quedó fuera de este repositorio, en `../viva/`.

## Idioma

- Respuestas, documentación y comentarios: **español**. Identificadores de código: **inglés**.
- Comentarios solo donde expliquen una decisión no obvia.
- La web es multiidioma: **español (por defecto), inglés y catalán**. Selector `ES / EN / CA` en la
  cabecera, detección con `navigator.language` y persistencia en `localStorage` (`i18n.language`).
  Los textos viven en `apps/web/src/lib/translations.ts`; los datos del servidor no se traducen.
  La mesa 3D comparte la misma clave y tiene catálogos en `apps/web/public/game/app/locales/`.

## Stack canónico

| Capa | Tecnología | Ruta |
| --- | --- | --- |
| Núcleo del juego | C++20 + CMake, sin I/O ni red | `core/` |
| Servicio core (RPC + indexer + MCP + API) | Go 1.27, binario estático único | `cmd/eightbull-core/`, `internal/` |
| MCP | Mismo binario Go, transporte stdio + HTTP | `internal/mcp/` |
| Web + wallet | React 19 + Vite + TypeScript, Reown AppKit sobre wagmi/viem | `apps/web/` |
| Mesa 3D jugable (vendor MIT) | TypeScript + PixiJS compilado, física portada de pooltool | `apps/web/public/game/` |
| Persistencia | PostgreSQL 16 en Docker, migraciones SQL versionadas | `db/migrations/` |
| Scripts | Bash estricto | `scripts/` |
| Plugin TUI OpenCode (opcional) | TypeScript + `@opentui/solid` | `apps/opencode-plugin/` |

Un solo binario Go para RPC + indexer + MCP: build estático reproducible, sin runtime Node en
producción. TypeScript queda donde su ecosistema manda (web, wallet, mesa 3D, plugin). Sin
Nx/Turborepo: directorios planos y scripts explícitos.

## Invariantes

1. `tx_hash` es la clave de idempotencia: `UNIQUE` en `chain_events`, el indexer inserta con
   `ON CONFLICT DO NOTHING` y solo acredita con `confirmations >= REQUIRED_CONFIRMATIONS`. Nunca dos
   filas por transacción. La tabla de eventos guarda **como máximo un `Transfer` por `tx_hash`**;
   una transacción con varios transfers no se usa como pago de inscripción.
2. No custodial: el backend jamás firma por el usuario ni almacena seeds. Reown AppKit firma en
   cliente; el servidor solo verifica y registra.
3. MVP sin contratos propios: hasta la semana 3 se valida una transferencia ERC-20 simple a la
   tesorería. No escribir Solidity antes de eso.
4. Una sola cadena (Base, USDC). Nada de multi-chain ni abstracciones de red genéricas en el MVP.
   `CHAIN_ID` selecciona Base mainnet (8453) o Base Sepolia (84532) para desarrollo.
5. El reparto 80/15/5 vive en un único sitio (`internal/prizes`), no repetido en handlers, SQL y
   frontend. El frontend consume la política desde la API.
6. `ENABLE_CRYPTO_ARENA` es la única frontera permitida entre `core/` y red/crypto. `core/` debe
   compilar y pasar tests con el flag apagado; nada de `#include` de red dentro del core.
7. MCP es read-only por defecto: ninguna tool firma ni envía transacciones. Los pagos de premios
   exigen multisig + hardware wallet, fuera del alcance de cualquier agente.
8. Secretos solo por variables de entorno. `.env` nunca se commitea; los logs redactan claves,
   seeds y tokens. `ADMIN_TOKEN` no se expone al frontend ni se registra en logs.
9. La asociación pago → torneo se hace con **payment intents**: el servidor genera un importe exacto
   (entry fee + salt de micro-USDC) por wallet y torneo, y el indexer solo acredita si el `from`,
   el importe y el token coinciden. No se adivina el torneo por el importe redondo.
10. La API HTTP y el MCP exponen datos; no crean ni firman pagos. Crear un payment intent no mueve
    fondos: solo reserva un importe y una ventana de 30 minutos.
11. Los payment intents tienen límites anti-abuso: máximo 3 abiertos por wallet y 30 solicitudes
    por minuto por IP en la API. Son defensas de MVP; producción necesita proxy/WAF y límites
    distribuidos.
12. Los pagos se clasifican como `tournament` o `subscription` y comparten la misma tabla de
    intents, el mismo importe exacto y la misma idempotencia por `tx_hash`. Las suscripciones
    actualizan `wallet_subscriptions` al confirmarse.
13. El backend solo **propone** premios. El envío real exige multisig + hardware wallet y se
    registra después con el `txHash` externo. Nunca se cobra a un perdedor después del partido:
    la entrada se paga por adelantado o no se juega.
14. El pago con tarjeta es **opción A**: Stripe Checkout cobra en EUR a la cuenta de la tesorería y
    no convierte a USDC. La inscripción/suscripción se concilia igual que un pago cripto, pero la
    clave de idempotencia es el `checkout.session.id`/`payment_intent.id` de Stripe. eightbull nunca
    recibe ni almacena el número de tarjeta; se apoya en el Checkout alojado de Stripe.
15. El webhook `/v1/stripe/webhook` exige firma `Stripe-Signature` válida (HMAC con
    `STRIPE_WEBHOOK_SECRET`, tolerancia de 5 minutos) y es el único camino que marca un
    `fiat_payment` como `paid`. La API de creación de checkout solo reserva el importe; no cobra.
    Sin `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` la UI oculta el pago con tarjeta.
16. **Frontera de firma.** Solo Reown AppKit (wagmi, en cliente) firma. El backend, el indexer, el
    MCP, el bot de Telegram, la mesa 3D y los scripts **nunca** contienen lógica de firma crypto:
    prohibido guardar claves privadas, seeds o mnemonics; usar `eth_sign*`, `eth_sendTransaction`,
    `eth_sendRawTransaction`; construir o firmar transacciones (RLP, EIP-1559) o mensajes de pago
    (EIP-712); y usar librerías de firma (`viem` `signTransaction`, wallets de `ethers`) en servidor.
    Si una tarea parece necesitar firmar en servidor, se para y se pregunta.
17. **Verificación on-chain antes de acreditar.** Un pago se acredita solo cuando el RPC de **Base**
    (L2, no Ethereum L1) confirma que la wallet del intent envió USDC a la tesorería: log `Transfer`
    del token, `from` = wallet del intent, `to` = tesorería, importe exacto, receipt con status `1`,
    una única transferencia USDC en la transacción, `blockHash` del receipt igual al bloque canónico
    y `confirmations >= REQUIRED_CONFIRMATIONS`. Lo que diga el cliente (hash, "firma completada",
    capturas, webhooks de terceros para pagos cripto) nunca es prueba.
18. **RPC engine como única puerta a la cadena.** Todo acceso a Base pasa por `internal/rpc`
    (`Engine`): varios endpoints con failover, timeouts, reintentos con backoff y cooldown por
    endpoint. Cada endpoint debe responder `eth_chainId == CHAIN_ID` antes de usarse; un endpoint de
    otra cadena se rechaza. Solo se permiten métodos de lectura de una allowlist
    (`eth_chainId`, `eth_blockNumber`, `eth_getLogs`, `eth_getTransactionReceipt`,
    `eth_getBlockByNumber`, `eth_subscribe` de logs); cualquier otro método devuelve error antes de
    salir a la red. Ningún paquete llama al RPC sin pasar por el engine.
19. **WAL del indexer.** Antes de consultar el RPC por un rango de bloques se persiste una intención
    en `indexer_wal` (`pending`). Tras aplicar los eventos, avanzar el cursor y marcar la intención
    `done`. Al arrancar se reejecutan las intenciones `pending`. La base de datos y el RPC no
    comparten transacción: el boundary es *at-least-once* con aplicación idempotente por `tx_hash`.
    Ningún evento entra en la base sin pasar por `ConfirmEvent`.
20. **Bot de Telegram ("Boinkers") y web3.** El bot no firma, no custodia y no guarda claves. Solo
    enlaza a la web o a una Mini App donde Reown firma. Su confirmación de pago llega por el mismo
    camino verificado de la invariante 17. Pendiente de especificación: nombre oficial, comandos,
    si es Mini App o bot de chat, y el alcance de "web3.0" (ver `docs/roadmap.md`).

## Comandos canónicos

| Acción | Comando |
| --- | --- |
| Postgres local | `docker compose up -d postgres` |
| Migraciones | `go run ./cmd/eightbull-core migrate` |
| Servicio + API + MCP HTTP | `go run ./cmd/eightbull-core serve` |
| Indexer en proceso aparte | `go run ./cmd/eightbull-core index` |
| MCP por stdio | `go run ./cmd/eightbull-core mcp` |
| Gate de verificación | `./scripts/verify.sh` (format → lint → typecheck → test → build) |
| Todos los tests Go | `go test ./...` |
| Un solo test | `go test ./internal/indexer -run TestIdempotency` |
| Engine RPC (failover, chainId, allowlist, verificación) | `go test ./internal/rpc -run TestEngine` |
| WAL y recuperación del indexer | `go test ./internal/indexer -run 'TestWAL\|TestRejected\|TestTransient'` |
| Integración Postgres (WAL, pagos) | `EIGHTBULL_TEST_DATABASE_URL=postgres://…/eightbull_test go test ./internal/store -run Integration` |
| Release + checksum | `./scripts/Assembly-strict.sh` |
| Webhook Stripe en local | `stripe listen --forward-to localhost:8080/v1/stripe/webhook` |

No improvises variantes (`pnpm`, `npm`, `make`) mientras estos no existan: si faltan, créalos con
esos nombres. El frontend usa Bun 1.4+ y `bun.lock`; no se commitea `node_modules/`.

## Reglas de build

- Todo script bash: `set -Eeuo pipefail`, `IFS=$'\n\t'`, aborta si `EUID -eq 0`, verifica
  dependencias y emite `SHA256SUMS` de los artefactos que produce.
- Release Go: `CGO_ENABLED=0 go build -trimpath -buildvcs=false -ldflags="-s -w"` con
  `SOURCE_DATE_EPOCH` fijo.
- `Assembly-strict.sh` es solo para release; el loop de desarrollo usa `verify.sh`.
- Dependencias Go vendorizadas en `vendor/` para que `go test ./...` funcione sin escribir en el
  módulo global. Si hace falta actualizar dependencias: `go get ... && go mod tidy && go mod vendor`.

## Flujo de datos

1. El jugador conecta su wallet con Reown AppKit y pide un payment intent para un torneo.
2. La API devuelve un importe exacto en micro-USDC (entry fee + salt) y la tesorería.
3. El jugador firma en cliente una transferencia ERC-20 USDC a la tesorería.
4. El RPC engine (`internal/rpc`) sigue los logs `Transfer` de USDC hacia la tesorería: HTTP
   `eth_getLogs` es la fuente de verdad y el WebSocket solo despierta al indexer. Antes de acreditar,
   verifica el receipt y el bloque canónico (invariante 17). Emite eventos normalizados
   `{txHash, from, to, amount, token, blockNumber, confirmations}` sin lógica de negocio.
5. El indexer persiste la intención del rango en `indexer_wal` antes de consultar el RPC, espera `N`
   confirmaciones, inserta el evento con `tx_hash` `UNIQUE` y, si el pago coincide con un payment
   intent abierto, crea la inscripción o activa la suscripción. Avanza el cursor y completa la
   intención. Tras un fallo, al arrancar reejecuta los rangos pendientes. Reintentos y reorgs no
   duplican filas, inscripciones ni periodos.
6. El servicio expone estado por HTTP y MCP (torneos, brackets, tier, escrow, política 80/15/5).
7. El launcher del juego emitirá un JWT solo si el `txHash` está confirmado; el binario lo valida
   local. Esto queda fuera del MVP inicial.
8. Alternativa con tarjeta (opción A): la web pide `POST /v1/fiat/tournament-checkout` (o
   `.../subscription-checkout`); el servidor reserva un `fiat_payment` y devuelve la URL de Stripe
   Checkout. Stripe cobra en EUR y envía un webhook firmado; `ConfirmFiatPayment` crea la
   inscripción o activa la suscripción con el mismo esquema de idempotencia que un pago cripto.

## Trampas conocidas

- Los plugins de runtime `tui` de OpenCode se declaran en `~/.config/opencode/tui.json` (clave
  `plugin`), no en `opencode.jsonc`. El loader V2 espera `export default { id, tui }`; un módulo con
  forma V1 falla como `Invalid V2 TUI plugin module`.
- `psql`, `sqlc` y `golangci-lint` no están instalados en esta máquina. Usa Docker para la base y
  `go run <tool>@latest` para herramientas Go. El runner de migraciones ya está en el binario.
- Disponible en el host: Go 1.27.4, CMake 4.5, GCC 16.2, Docker 29.9, Bun 1.4.5. No hay runtime de
  PostgreSQL nativo.
- El `GOPATH` del sistema (`/opt/dev-tools/go`) puede no ser escribible. Las dependencias están
  vendorizadas; si necesitas descargar módulos, exporta
  `GOPATH=$HOME/go GOMODCACHE=$HOME/go/pkg/mod`.
- Base Sepolia se usa por defecto. No pongas una tesorería de mainnet en `.env` de desarrollo ni
  pegues claves privadas en el repositorio.
- Los tests de integración escriben en la base que indiques. Usa una base dedicada
  (`eightbull_test` en el contenedor local) y nunca la de desarrollo: crea la base con
  `docker exec eightbull-postgres psql -U eightbull -d eightbull -c 'CREATE DATABASE eightbull_test;'`.
- La cadena es Base (L2). Los endpoints de Ethereum L1 no sirven para USDC de Base ni para
  `CHAIN_ID`; el engine los rechaza por `eth_chainId`.
