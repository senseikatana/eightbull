# Eight Ball — aviso de terceros

Este directorio contiene una versión autoalojada del proyecto **Eight Ball** de Cliff Pyles:

- Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
- Autor: Cliff Pyles
- Licencia: MIT
- Copyright: © 2026 Cliff Pyles

## Cambios realizados por eightbull

- Rutas `/app/` y `/sounds/` reescritas para servirse bajo `/game/`.
- Fuentes Barlow Condensed y sonidos descargados para uso local.
- Se añadió un puente `postMessage` para exponer `game-over` y `game-ready` al contenedor React.
- Se aceptan nombres de jugador por query string (`p1`, `p2`).
- `Shift` + flechas afina el giro del taco y el punto de impacto (`aim.fineKeyTurn`, `shot.fineTipStep`).
- Las flechas giran el taco de forma continua mientras se mantienen (`aim.keyRate`, `aim.fineKeyRate` con `Shift`, rampa `aim.keyRamp`), sin depender de la repetición del sistema.
- Los atajos de teclado escuchan en `window` (no solo en el canvas), así la mesa responde a teclado sin clic previo tras entrar con Tab. `Espacio` o `Enter` mantienen para cargar fuerza y sueltan para golpear.
- Se añadió una traducción al español (`locales/es.eightbull.js`).
- Oponente automático en el asiento 2 (`opponent.*.js`): elige bola y tronera con geometría de bola fantasma, coloca la blanca cuando hay bola en mano y golpea con efecto centrado. Los controles humanos quedan bloqueados en su turno. Se desactiva con `config.opponent.enabled`.
- El oponente espera antes de tirar (`config.opponent.think` + `thinkJitter`) y la barra central muestra un aviso animado de que está pensando.
- El oponente decide y orienta el taco al empezar su turno; la espera transcurre con la puntería y la guía ya visibles.
- El oponente tiene tres dificultades (`settings.opponent`: `easy`, `normal`, `hard`) con error de puntería, error de fuerza y selección de jugada propios.
- La barra central muestra la fuerza en vivo mientras se carga el tiro y mantiene la fuerza real unos segundos después del golpe.
- Regla por defecto: rompe el ganador de la partida anterior (`rules.breaker: "winner"`).
- `P` declara la tronera del 8 ciclando las seis; `C` devuelve el efecto al centro; `V` cambia la vista; `Espacio`/`Enter` golpean también con la marca de efecto activa.
- `↑`/`↓` levantan el taco hasta `shot.maxLift` y la blanca salta por encima de las bolas delanteras (`shot.hopLift`, `shot.hopRange`, `shot.hopHeight`). El simulador omite los contactos de la blanca mientras está en el aire y añade un evento `land`.
- Con bola en mano, `Ctrl` + flechas mueven la blanca por el paño (`config.placement.keyRate`, `keyFine`, `keyRamp`); el ratón sigue funcionando.
- Se eliminaron helpers y hojas de estilo externas de CodePen.

El motor de física es un port TypeScript del proyecto pooltool. eightbull no reclama autoría
sobre el motor original. La integración de pagos y torneos sí es de eightbull.

## Licencia MIT

Copyright (c) 2026 Cliff Pyles

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
