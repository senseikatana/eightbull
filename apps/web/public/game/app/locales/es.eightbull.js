/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 * Traducción al español mantenida por eightbull.
 */
export const es = {
    title: "Eight Ball",
    canvasLabel: "Una mesa de billar bajo una lámpara colgante. Arrastra sobre el paño para apuntar, tira del taco hacia atrás y empuja para golpear, o pulsa el taco y usa la rueda. En pantalla táctil, toca el taco y desliza. Arrastra junto a la mesa para mirar alrededor. Pulsa la bola blanca para elegir dónde golpea la punta. Con teclado, las flechas izquierda y derecha apuntan, mantener y soltar Espacio golpea, y T abre la bola blanca; arriba y abajo levantan el taco para saltar por encima de las bolas.",
    status: { lighting: "Colgando la lámpara", racking: "Colocando las bolas" },
    failure: {
        prefix: "No se pudo montar la mesa.",
        noGraphics: "Este navegador no ofrece WebGPU ni WebGL 2."
    },
    seats: ["Jugador 1", "Jugador 2"],
    groups: { open: "Mesa abierta", solids: "Lisas", stripes: "Rayadas" },
    ballsLeft: (name, count) => `${name}: quedan ${count}`,
    pockets: {
        far: "lejana",
        near: "cercana",
        left: "izquierda",
        right: "derecha",
        corner: (place) => `esquina ${place}`,
        side: (place) => `banda ${place}`,
        unnamed: "tronera cantada"
    },
    fouls: {
        scratch: "bola blanca en la tronera",
        "no contact": "no se golpeó ninguna bola",
        "wrong ball first": "se golpeó primero la bola equivocada",
        "no rail": "nada tocó una banda",
        "soft break": "en el break deben llegar cuatro bolas a banda"
    },
    calls: {
        breakShot: (name) => `${name} rompe. Coloca la bola blanca detrás de la línea.`,
        toShoot: (name) => `Tira ${name}`,
        ballInHand: (name) => `${name} tiene bola en mano. Arrastra la bola blanca donde quieras.`,
        kitchen: (name) => `${name}: arrastra la bola blanca detrás de la línea`,
        callPocket: (name) => `${name}: toca una tronera para el 8`,
        pocketCalled: (name, pocket) => `${name} al 8, ${pocket}`,
        rolling: "",
        potted: (balls) => `Entran: ${balls.join(", ")}`,
        foul: (name, reason) => `Falta de ${name}: ${reason}`,
        keeps: (name) => `${name} sigue en la mesa`,
        wins: (name) => `Gana ${name}`,
        loses: (loser, winner) => `${loser} pierde en el 8. Gana ${winner}`,
        eightRespotted: "El 8 vuelve a su punto"
    },
    controls: {
        hint: "Tira del taco hacia atrás y empuja a través de la bola",
        hintTouch: "Toca el taco y desliza para golpear",
        heldWheel: "Rueda atrás y luego adelante para golpear",
        heldSwipe: "Desliza para golpear",
        power: (percent) => `Fuerza del tiro ${percent} por ciento`,
        overhead: "Vista de mesa",
        behindCue: "Vista del taco",
        rack: "Nueva partida",
        done: "Listo",
        group: "Controles del juego",
        strikeMouse: "Pulsa la bola donde golpea la punta. Arrastra para moverla.",
        strikeTouch: "Toca la bola donde golpea la punta. Arrastra para moverla.",
        soundOn: "Sonido activado",
        soundOff: "Sonido desactivado",
        settings: "Ajustes",
        blocked: "Una bola bloquea el taco. Apunta desde otro lado.",
        inHand: "Ctrl + flechas mueve la blanca. Shift para pasos finos. También puedes arrastrarla con el ratón.",
        thinking: (name) => `${name} piensa`
    },
    settings: {
        title: "Ajustes",
        done: "Listo",
        reset: "Reglas estándar",
        resetHint: "Devuelve reglas y ayudas al juego estándar. Los nombres se mantienen.",
        players: "Jugadores",
        opponent: "Rival",
        opponentFields: {
            difficulty: {
                label: "Dificultad",
                hint: "Cuanto más difícil, mejor juega el rival.",
                options: { easy: "Fácil", normal: "Normal", hard: "Difícil" }
            }
        },
        rules: "Reglas de la casa",
        assists: "Ayudas",
        nameLabel: (seat) => `Nombre de ${seat}`,
        ruleFields: {
            callEight: {
                label: "Cantar tronera para el 8",
                hint: "Si se desactiva, el 8 gana en cualquier tronera."
            },
            ballInHand: {
                label: "Bola en mano tras una falta",
                options: { anywhere: "Donde sea", kitchen: "Detrás de la línea" }
            },
            eightOnBreak: {
                label: "8 en el break",
                hint: "Una bola blanca en el mismo break siempre lo devuelve al punto.",
                options: { spot: "Al punto", win: "Gana" }
            },
            breakRails: {
                label: "Cuatro bolas a banda en el break",
                hint: "Si se desactiva, cualquier break sin blanca es legal."
            },
            railAfterContact: {
                label: "Banda después del contacto",
                hint: "Tras el primer golpe, una bola debe tocar banda o entrar."
            },
            groups: {
                label: "Lisas o rayadas se asignan",
                options: { open: "Tras el break", break: "En el break" }
            },
            breaker: {
                label: "Siguiente break",
                options: { alternate: "Alternos", winner: "Ganador", loser: "Perdedor" }
            }
        },
        assistFields: {
            aimGuide: {
                label: "Guía de puntería",
                options: { full: "Completa", contact: "Primer contacto", off: "Apagada" }
            },
            placementGuides: {
                label: "Guías de bola en mano",
                hint: "El disco bajo la bola blanca, la cocina en el break y el marcador de bloqueo."
            },
            shootingView: {
                label: "Vista del taco al golpear",
                hint: "Si se desactiva, la cámara no se mueve durante el golpe."
            }
        }
    }
};
