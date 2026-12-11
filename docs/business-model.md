# Modelo de negocio — eightbull

Este documento es una hipótesis de trabajo, no una promesa de ingresos. El prize pool **no es
ingreso de eightbull**: es dinero de los jugadores que se reparte. El negocio vive del 15 % de
operaciones, las suscripciones de club y las licencias B2B.

## 1. Qué se vende

| Línea | Quién paga | Precio objetivo | Cuándo |
| --- | --- | --- | --- |
| Entry fee de torneo | Jugador | 5–25 USDC por plaza | MVP |
| Suscripción voluntaria | Jugador o club | 5 / 15 / 50 USDC al mes | MVP |
| Licencia B2B | Bar, academia, cadena | 49–199 €/mes | Validación |
| Coaching con IA | Jugador | 4,99–14,99 €/mes | Fase 2 |
| Patrocinio de torneo | Marca | A negociar | Fase 2 |

El 15 % de operaciones se cobra sobre el pool **confirmado**, no sobre intenciones de pago. Si un
torneo no se llena, el prize pool baja y el ingreso baja con él.

## 2. Unit economics de un torneo

Ejemplo: 64 jugadores × 10 USDC = 640 USDC de pool.

| Concepto | Importe | Nota |
| --- | ---: | --- |
| Pool total | 640,00 USDC | 64 plazas pagadas |
| Premios (80 %) | 512,00 USDC | Podio 50/30/20 |
| Operaciones (15 %) | 96,00 USDC | Ingreso bruto de eightbull |
| Fondo comunitario (5 %) | 32,00 USDC | Separado y auditable |
| Coste variable estimado | 3–8 USDC | Gas, RPC, soporte, conciliación |
| Margen bruto por torneo | 88–93 USDC | Antes de costes fijos y CAC |

El ganador no “paga” al final: su entrada ya está en el pool y recibe una propuesta de premio. El
perdedor pierde la entrada pagada por adelantado. Esto evita custodia, cargos sorpresa y deuda.

Con 20 torneos así al mes: **1.760–1.860 USDC de margen bruto**. Es un negocio de volumen y
recurrencia, no de un único torneo grande.

### Coste real de un pago

- Transferencia USDC en Base: gas L2 muy bajo, pero **el jugador necesita ETH en Base** para pagar
  gas. Esa fricción es real y debe resolverse con paymaster/smart account o con un “gas sponsor” del
  local antes de escalar.
- Si se usa fiat on-ramp, el proveedor cobra comisión. No se debe esconder en el entry fee.
- Tarjeta (Stripe Checkout, opción A): ~1,5 % + 0,25 € por tarjeta EEE, 3,15 % + 0,25 €
  internacional y 20 € por disputa. En tickets de 5–20 € el coste fijo pesa más que el porcentaje;
  el precio fiat (`card_price_cents`) debe absorberlo y no confundirse con el entry fee en USDC.
- La conciliación manual es el coste oculto más caro. El payment intent con salt existe para
  eliminarla.

## 3. Unit economics por local

Hipótesis de licencia: 79 €/mes por local.

| Concepto | €/mes |
| --- | ---: |
| Ingreso | 79,00 |
| Soporte (1 h × 20 €/h) | 20,00 |
| Infraestructura asignada | 5,00 |
| CAC amortizado (300 € / 18 meses) | 16,67 |
| Margen bruto aproximado | 37,33 |

- LTV bruto a 18 meses: ~1.422 €.
- LTV/margen a 18 meses: ~672 €.
- CAC objetivo: ≤ 300 € por local.
- Payback: ~8 meses con solo licencia; baja a 2–4 meses si el local además genera torneos con
  entry fees.

La licencia B2B es la palanca de ingresos recurrentes; el entry fee es la palanca de uso.

## 4. Escenarios (no proyecciones garantizadas)

Supuestos: 15 % de operaciones, licencia media, sin contar patrocinios ni coaching.

| Escenario | Locales | Torneos/local/mes | Jugadores/torneo | Entry fee | Pool/mes | Operaciones/mes | Licencias/mes | Ingreso bruto/mes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Conservador | 10 | 4 | 24 | 8 USDC | 7.680 USDC | 1.152 USDC | 490 € (49 €) | ~1.642 € |
| Base | 30 | 6 | 32 | 10 USDC | 57.600 USDC | 8.640 USDC | 2.370 € (79 €) | ~11.010 € |
| Upside | 100 | 8 | 48 | 12 USDC | 460.800 USDC | 69.120 USDC | 9.900 € (99 €) | ~79.020 € |

Los escenarios no incluyen costes. El escenario conservador puede quedar cerca de break-even con
costes fijos de 1.200–1.500 €/mes. El upside exige un equipo, soporte y adquisición que no existen
en el MVP. Tampoco suman las suscripciones voluntarias (5/15/50 USDC al mes); serían ingreso
adicional si se convierten.

## 5. Costes fijos típicos del MVP

| Concepto | €/mes |
| --- | ---: |
| Hosting API + PostgreSQL gestionado | 40–150 |
| RPC (proxyd/proveedor) | 0–100 |
| Dominio, email, analítica | 20–80 |
| Soporte y operaciones | 300–1.000 |
| Legal/contabilidad (amortizado) | 200–800 |
| Total | 560–2.130 |

Break-even conservador: ~1.500 €/mes. Con el escenario conservador se cubre; con el base hay margen
para reinvertir en adquisición.

## 6. Adquisición

Canales, en orden de coste/beneficio:

1. **Venta directa a locales.** Una demo de 15 minutos, un torneo piloto y un reporte de liquidación.
2. **Organizadores locales.** Comisión o licencia; ellos aportan jugadores.
3. **Contenido y resultados.** Brackets, clips y rankings generan recurrencia.
4. **Alianzas con federaciones/clubes.** Más lentas, pero dan credibilidad.

Métricas que importan:

- Activación: local que crea y liquida su primer torneo en 14 días.
- Frecuencia: torneos por local y mes.
- Fill rate: plazas pagadas / plazas ofertadas.
- Conversión de payment intent → pago confirmado.
- Retención de jugadores y locales a 30/60/90 días.
- CAC y payback por local.

## 7. Riesgos y costes no obvios

- **Legal:** el entry fee con premio puede considerarse juego regulado según jurisdicción, incluso
  si el juego es de habilidad. Hace falta revisión local antes de mainnet.
- **KYC/AML:** los umbrales y obligaciones dependen del país y del volumen. USDC no las elimina.
- **Fiscalidad:** IVA, retenciones, premios y obligaciones de información.
- **Custodia:** la tesorería debe ser multisig con hardware wallets. Una wallet personal es un
  riesgo inaceptable.
- **Reorgs:** las confirmaciones reducen el riesgo, no lo eliminan. El escrow debe reconciliarse.
- **Liquidez:** no se promete un prize pool que no esté cubierto por inscripciones confirmadas.
- **Adopción wallet-first:** el jugador de bar promedio no tiene wallet. El local puede actuar como
  facilitador y la fase 2 debe incluir smart accounts/paymaster.
- **Dependencia de RPC:** un proveedor caído detiene inscripciones. Configurar proxyd y fallback.

## 8. Qué haría que esto funcione

1. Un local recurrente que llena torneos todas las semanas.
2. Un flujo de pago que un jugador no técnico complete sin ayuda.
3. Conciliación automática que no requiera revisar transfers a mano.
4. Una liquidación de premios auditable y rápida.
5. Un coste de adquisición bajo por local.

Si falta cualquiera de las cinco, el modelo se queda en una demo técnica.

## 9. Decisión de alcance

El MVP no incluye contratos propios, multi-chain, pagos automáticos de premios ni coaching con IA.
Meter esas piezas antes de validar la demanda aumenta el coste y el riesgo legal sin demostrar que
alguien paga por el producto.

Tampoco incluye Ethereum mainnet ni ETH: el coste de gas y la superficie de cumplimiento son
mayores. Si se quiere añadir, debe ser un proyecto separado con su propio modelo de amenazas,
tesorería y contabilidad.

La mesa 3D es una herramienta de práctica y de local. No convierte por sí sola el juego en una
apuesta online; el resultado de un torneo lo registra el organizador y los premios se liquidan por
multisig.
