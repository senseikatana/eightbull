/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
export const en = {
    title: "Eight Ball",
    canvasLabel: "A pool table under a hanging lamp. Drag on the cloth to aim, drag the cue back and push through to shoot, or click the cue and scroll back then forward. On a touch screen, tap the cue and swipe. Drag beside the table to look around. Click the cue ball to choose where the tip strikes it. With the keyboard, the left and right arrows aim, holding then releasing Space strokes, and T opens the cue ball, where the arrows move the chalk mark. Up and down lift the cue to jump over balls.",
    status: { lighting: "Hanging the lamp", racking: "Racking the balls" },
    failure: {
        prefix: "The table could not be set up.",
        noGraphics: "This browser offers neither WebGPU nor WebGL 2."
    },
    seats: ["Player 1", "Player 2"],
    groups: { open: "Open table", solids: "Solids", stripes: "Stripes" },
    ballsLeft: (name, count) => `${name}: ${count} to go`,
    pockets: {
        far: "far",
        near: "near",
        left: "left",
        right: "right",
        corner: (place) => `${place} corner`,
        side: (place) => `${place} side pocket`,
        unnamed: "called pocket"
    },
    fouls: {
        scratch: "cue ball in the pocket",
        "no contact": "no ball hit",
        "wrong ball first": "wrong ball hit first",
        "no rail": "nothing reached a rail",
        "soft break": "four balls must reach a rail on the break"
    },
    calls: {
        breakShot: (name) => `${name} to break. Place the cue ball behind the line.`,
        toShoot: (name) => `${name} to shoot`,
        ballInHand: (name) => `${name} has ball in hand. Drag the cue ball anywhere.`,
        kitchen: (name) => `${name}: drag the cue ball behind the line`,
        callPocket: (name) => `${name}: tap a pocket for the 8`,
        pocketCalled: (name, pocket) => `${name} on the 8, ${pocket}`,
        rolling: "",
        potted: (balls) => `Down: ${balls.join(", ")}`,
        foul: (name, reason) => `Foul on ${name}: ${reason}`,
        keeps: (name) => `${name} keeps the table`,
        wins: (name) => `${name} wins`,
        loses: (loser, winner) => `${loser} loses on the 8. ${winner} wins`,
        eightRespotted: "The 8 goes back on its spot"
    },
    controls: {
        hint: "Pull the cue back, then push through the ball",
        hintTouch: "Tap the cue, then swipe to shoot",
        heldWheel: "Scroll back, then forward to shoot",
        heldSwipe: "Swipe to shoot",
        power: (percent) => `Shot power ${percent} percent`,
        overhead: "Table view",
        behindCue: "Cue view",
        rack: "New rack",
        done: "Done",
        group: "Game controls",
        strikeMouse: "Click the ball where the tip strikes. Drag to move around it.",
        strikeTouch: "Tap the ball where the tip strikes. Drag to move around it.",
        soundOn: "Sound on",
        soundOff: "Sound off",
        settings: "Settings",
        blocked: "A ball is in the cue's way. Aim from another side.",
        inHand: "Ctrl + arrows move the cue ball. Shift for fine steps. You can also drag it with the mouse.",
        thinking: (name) => `${name} is thinking`
    },
    settings: {
        title: "Settings",
        done: "Done",
        reset: "Standard rules",
        resetHint: "Puts every rule and assist back to the standard game. Names stay.",
        players: "Players",
        opponent: "Opponent",
        opponentFields: {
            difficulty: {
                label: "Difficulty",
                hint: "The harder it is, the better the opponent plays.",
                options: { easy: "Easy", normal: "Normal", hard: "Hard" }
            }
        },
        rules: "House rules",
        assists: "Assists",
        nameLabel: (seat) => `${seat} name`,
        ruleFields: {
            callEight: {
                label: "Call the pocket for the 8",
                hint: "When off, the 8 wins in any pocket."
            },
            ballInHand: {
                label: "Ball in hand after a foul",
                options: { anywhere: "Anywhere", kitchen: "Behind the line" }
            },
            eightOnBreak: {
                label: "8 down on the break",
                hint: "A scratch on the same break always spots it.",
                options: { spot: "Spotted", win: "Wins" }
            },
            breakRails: {
                label: "Four balls to a rail on the break",
                hint: "When off, any break that does not scratch is legal."
            },
            railAfterContact: {
                label: "A rail after contact",
                hint: "After the first hit, a ball must reach a rail or drop."
            },
            groups: {
                label: "Solids or stripes are set",
                options: { open: "After the break", break: "On the break" }
            },
            breaker: {
                label: "Next break",
                options: { alternate: "Alternate", winner: "Winner", loser: "Loser" }
            }
        },
        assistFields: {
            aimGuide: {
                label: "Aim guide",
                options: { full: "Full", contact: "First contact", off: "Off" }
            },
            placementGuides: {
                label: "Ball in hand guides",
                hint: "The disc under the cue ball, the kitchen on the break and the blocked marker."
            },
            shootingView: {
                label: "Cue view when shooting",
                hint: "When off, the camera stays where it is during a stroke."
            }
        }
    }
};
