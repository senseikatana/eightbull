/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 * Traducció al català mantinguda per eightbull.
 */
export const ca = {
    title: "Eight Ball",
    canvasLabel: "Una taula de billar sota un llum penjant. Arrossega sobre el feltre per apuntar, estira el tac enrere i empeny per colpejar, o prem el tac i fes servir la roda. En pantalla tàctil, toca el tac i llisca. Arrossega al costat de la taula per mirar al voltant. Prem la bola blanca per triar on toca la punta. Amb teclat, les fletxes esquerra i dreta apunten, mantenir i deixar anar Espai colpeja, i T obre la bola blanca; amunt i avall eleven el tac per saltar per sobre de les boles.",
    status: { lighting: "Penjant el llum", racking: "Col·locant les boles" },
    failure: {
        prefix: "No s'ha pogut muntar la taula.",
        noGraphics: "Aquest navegador no ofereix WebGPU ni WebGL 2."
    },
    seats: ["Jugador 1", "Jugador 2"],
    groups: { open: "Taula oberta", solids: "Llices", stripes: "Ratllades" },
    ballsLeft: (name, count) => `${name}: queden ${count}`,
    pockets: {
        far: "llunyana",
        near: "propera",
        left: "esquerra",
        right: "dreta",
        corner: (place) => `racó ${place}`,
        side: (place) => `banda ${place}`,
        unnamed: "butxaca cantada"
    },
    fouls: {
        scratch: "bola blanca a la butxaca",
        "no contact": "no s'ha tocat cap bola",
        "wrong ball first": "s'ha tocat primer la bola equivocada",
        "no rail": "res no ha tocat una banda",
        "soft break": "al break han d'arribar quatre boles a banda"
    },
    calls: {
        breakShot: (name) => `${name} trenca. Col·loca la bola blanca darrere la línia.`,
        toShoot: (name) => `Tira ${name}`,
        ballInHand: (name) => `${name} té bola en mà. Arrossega la bola blanca on vulguis.`,
        kitchen: (name) => `${name}: arrossega la bola blanca darrere la línia`,
        callPocket: (name) => `${name}: toca una butxaca per al 8`,
        pocketCalled: (name, pocket) => `${name} al 8, ${pocket}`,
        rolling: "",
        potted: (balls) => `Entren: ${balls.join(", ")}`,
        foul: (name, reason) => `Falta de ${name}: ${reason}`,
        keeps: (name) => `${name} continua a la taula`,
        wins: (name) => `Guanya ${name}`,
        loses: (loser, winner) => `${loser} perd al 8. Guanya ${winner}`,
        eightRespotted: "El 8 torna al seu punt"
    },
    controls: {
        hint: "Estira el tac enrere i empeny a través de la bola",
        hintTouch: "Toca el tac i llisca per colpejar",
        heldWheel: "Roda enrere i després endavant per colpejar",
        heldSwipe: "Llisca per colpejar",
        power: (percent) => `Força del tret ${percent} per cent`,
        overhead: "Vista de taula",
        behindCue: "Vista del tac",
        rack: "Nova partida",
        done: "A punt",
        group: "Controls del joc",
        strikeMouse: "Prem la bola on toca la punta. Arrossega per moure-la.",
        strikeTouch: "Toca la bola on toca la punta. Arrossega per moure-la.",
        soundOn: "So activat",
        soundOff: "So desactivat",
        settings: "Ajustos",
        blocked: "Una bola bloqueja el tac. Apunta des d'un altre costat.",
        inHand: "Ctrl + fletxes mouen la blanca. Shift per a passos fins. També la pots arrossegar amb el ratolí.",
        thinking: (name) => `${name} pensa`
    },
    settings: {
        title: "Ajustos",
        done: "A punt",
        reset: "Regles estàndard",
        resetHint: "Retorna regles i ajudes al joc estàndard. Els noms es mantenen.",
        players: "Jugadors",
        opponent: "Rival",
        opponentFields: {
            difficulty: {
                label: "Dificultat",
                hint: "Com més difícil, millor juga el rival.",
                options: { easy: "Fàcil", normal: "Normal", hard: "Difícil" }
            }
        },
        rules: "Regles de la casa",
        assists: "Ajudes",
        nameLabel: (seat) => `Nom de ${seat}`,
        ruleFields: {
            callEight: {
                label: "Cantar butxaca per al 8",
                hint: "Si es desactiva, el 8 guanya a qualsevol butxaca."
            },
            ballInHand: {
                label: "Bola en mà després d'una falta",
                options: { anywhere: "On vulguis", kitchen: "Darrere la línia" }
            },
            eightOnBreak: {
                label: "8 al break",
                hint: "Una bola blanca al mateix break sempre el torna al punt.",
                options: { spot: "Al punt", win: "Guanya" }
            },
            breakRails: {
                label: "Quatre boles a banda al break",
                hint: "Si es desactiva, qualsevol break sense blanca és legal."
            },
            railAfterContact: {
                label: "Banda després del contacte",
                hint: "Després del primer cop, una bola ha de tocar banda o entrar."
            },
            groups: {
                label: "Llices o ratllades s'assignen",
                options: { open: "Després del break", break: "Al break" }
            },
            breaker: {
                label: "Següent break",
                options: { alternate: "Alterns", winner: "Guanyador", loser: "Perdedor" }
            }
        },
        assistFields: {
            aimGuide: {
                label: "Guia de punteria",
                options: { full: "Completa", contact: "Primer contacte", off: "Apagada" }
            },
            placementGuides: {
                label: "Guies de bola en mà",
                hint: "El disc sota la bola blanca, la cuina al break i el marcador de bloqueig."
            },
            shootingView: {
                label: "Vista del tac en colpejar",
                hint: "Si es desactiva, la càmera no es mou durant el cop."
            }
        }
    }
};
