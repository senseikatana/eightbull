# ADR 0001 — Modelo de pago de eightbull

- Estado: aceptado para el MVP
- Fecha: 2026-12-11
- Contexto: `AGENTS.md` y `docs/architecture.md`

## Contexto

Se pidió integrar varias formas de pago: suscripción voluntaria, “si pierden me pagan y si aciertan
no me pagan”, premios en cripto y la posibilidad de usar Ethereum u otra moneda. También se pidió
usar el proyecto 3D de 8-ball del CodePen como referencia de juego.

## Decisión

1. **Red y moneda:** Base + USDC. No se añade Ethereum mainnet ni ETH en esta fase.
2. **Torneo:** la entrada se paga **por adelantado**. El perdedor pierde su entrada; el ganador
   recibe una propuesta de premio del pool. No se cobra al perdedor después del partido.
3. **Reparto:** 80 % premios, 15 % operaciones, 5 % fondo comunitario, calculado solo en
   `internal/prizes`.
4. **Suscripción:** planes voluntarios Supporter/Club/Founder en USDC, con la misma idempotencia
   `tx_hash` y el mismo importe exacto con salt.
5. **Premios:** el backend solo calcula y registra propuestas. El envío real se firma con multisig +
   hardware wallet y se registra después con el `txHash` externo.
6. **Juego:** se integra el motor 3D MIT de Cliff Pyles como mesa de práctica autoalojada. Su
   referee JavaScript no es la autoridad del torneo; el organizador registra el resultado.

## Consecuencias

- No hay custodia de fondos ni claves en el backend.
- No hay cargo posterior imprevisto al perdedor; la obligación nace al inscribirse.
- Los premios no son instantáneos: requieren una operación multisig externa.
- La suscripción no promete premios ni rentabilidad.
- La mesa 3D es una herramienta de práctica/local, no un oráculo de resultados.
- Para “pago solo si pierdo” sin depósito haría falta un contrato de escrow, una autorización
  EIP-712 o custodia; es fase 2 y requiere revisión legal.
- Para ETH/mainnet haría falta un ADR nuevo, tesorería separada y contabilidad multi-red.

## Alternativas descartadas

- **Cobro posterior al perdedor:** no es posible de forma no custodial con una transferencia ERC-20
  simple; exigiría contrato o autorización firmada.
- **Contrato de escrow propio en el MVP:** viola el invariante de no escribir Solidity antes de
  validar volumen y añade superficie de auditoría.
- **Pago automático de premios:** el backend no tiene claves; hacerlo sería custodia.
- **Ethereum mainnet/ETH ahora:** mayor gas, más configuración y más superficie legal; no aporta al
  piloto de Base.
