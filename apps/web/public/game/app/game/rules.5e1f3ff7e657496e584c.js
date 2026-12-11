/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
/* ------------------------------------------------------------
   Balls and game
------------------------------------------------------------ */
export const CUE = "cue";
export const EIGHT = "8";
export const SOLIDS = ["1", "2", "3", "4", "5", "6", "7"];
export const STRIPES = ["9", "10", "11", "12", "13", "14", "15"];
export const FOULS = [
    "scratch",
    "no contact",
    "wrong ball first",
    "no rail",
    "soft break"
];
export const STANDARD_RULES = {
    callEight: true,
    ballInHand: "anywhere",
    eightOnBreak: "spot",
    breakRails: true,
    railAfterContact: true,
    groups: "open",
    breaker: "alternate"
};
const BREAK_RAILS = 4;
export const newGame = (breaker = 0) => ({
    shooter: breaker,
    breaker,
    groups: ["open", "open"],
    breaking: true,
    inHand: "kitchen",
    down: [],
    winner: undefined
});
/* ------------------------------------------------------------
   Reading a shot
------------------------------------------------------------ */
export const other = (seat) => (seat === 0 ? 1 : 0);
const groupOf = (ball) => {
    if (SOLIDS.includes(ball))
        return "solids";
    if (STRIPES.includes(ball))
        return "stripes";
    return undefined;
};
const ballsOf = (group) => group === "solids" ? SOLIDS : group === "stripes" ? STRIPES : [];
const cleared = (group, down) => group !== "open" && ballsOf(group).every((ball) => down.includes(ball));
export const nextBreaker = (game, rules) => {
    const last = game.breaker ?? 0;
    if (game.winner === undefined || rules.breaker === "alternate") {
        return other(last);
    }
    return rules.breaker === "winner" ? game.winner : other(game.winner);
};
export const needsCall = (game, rules) => rules.callEight && targetsFor(game).includes(EIGHT);
export const targetsFor = (game) => {
    const group = game.groups[game.shooter];
    if (group === "open")
        return [...SOLIDS, ...STRIPES];
    return cleared(group, game.down)
        ? [EIGHT]
        : ballsOf(group).filter((ball) => !game.down.includes(ball));
};
const touchesRail = (event) => event.kind === "cushion" || event.kind === "jaw";
const read = (frames) => {
    const events = frames.map((frame) => frame.event);
    const contact = events.find((event) => event.kind === "ball" && (event.ball === CUE || event.other === CUE));
    const pockets = events.filter((event) => event.kind === "pocket");
    const eight = pockets.find((event) => event.ball === EIGHT);
    return {
        scratched: pockets.some((event) => event.ball === CUE),
        firstHit: contact?.kind === "ball"
            ? contact.ball === CUE
                ? contact.other
                : contact.ball
            : undefined,
        railAfterHit: contact !== undefined &&
            events.some((event) => touchesRail(event) && event.time >= contact.time),
        potted: pockets.map((event) => event.ball).filter((ball) => ball !== CUE),
        eightPocket: eight?.kind === "pocket" ? eight.pocket : undefined,
        railed: new Set(events
            .filter((event) => touchesRail(event) && event.ball !== CUE)
            .map((event) => event.ball)).size
    };
};
/* ------------------------------------------------------------
   Fouls
------------------------------------------------------------ */
const breakFoul = (reading, rules) => {
    if (reading.scratched)
        return "scratch";
    return !rules.breakRails ||
        reading.potted.length > 0 ||
        reading.railed >= BREAK_RAILS
        ? undefined
        : "soft break";
};
const playFoul = (reading, game, rules) => {
    if (reading.scratched)
        return "scratch";
    if (reading.firstHit === undefined)
        return "no contact";
    if (!targetsFor(game).includes(reading.firstHit))
        return "wrong ball first";
    return !rules.railAfterContact ||
        reading.railAfterHit ||
        reading.potted.length > 0
        ? undefined
        : "no rail";
};
/* ------------------------------------------------------------
   Verdict
------------------------------------------------------------ */
const handOver = (game, foul, rules) => ({
    ...game,
    shooter: other(game.shooter),
    breaking: false,
    inHand: foul ? rules.ballInHand : "none"
});
const afterBreak = (game, reading, rules) => {
    const foul = breakFoul(reading, rules);
    const eightDown = reading.potted.includes(EIGHT);
    if (eightDown && !reading.scratched && rules.eightOnBreak === "win") {
        return {
            foul: undefined,
            potted: reading.potted,
            respot: [],
            keepsTable: false,
            game: {
                ...game,
                down: [...game.down, ...reading.potted],
                breaking: false,
                inHand: "none",
                winner: game.shooter
            }
        };
    }
    const respot = eightDown ? [EIGHT] : [];
    const down = [
        ...game.down,
        ...reading.potted.filter((ball) => ball !== EIGHT)
    ];
    const keepsTable = !foul && reading.potted.length > 0;
    const groups = !foul && rules.groups === "break" ? claimed(game, reading) : game.groups;
    const settled = {
        ...game,
        groups,
        down,
        breaking: false,
        inHand: "none"
    };
    return {
        foul,
        potted: reading.potted,
        respot,
        keepsTable,
        game: keepsTable ? settled : handOver(settled, foul, rules)
    };
};
const afterEight = (game, reading, foul, calledPocket, rules) => {
    const onEight = targetsFor(game).includes(EIGHT);
    const won = onEight &&
        !foul &&
        (!rules.callEight ||
            (calledPocket !== undefined && reading.eightPocket === calledPocket));
    return {
        foul,
        potted: reading.potted,
        respot: [],
        keepsTable: false,
        game: {
            ...game,
            down: [...game.down, ...reading.potted],
            breaking: false,
            inHand: "none",
            winner: won ? game.shooter : other(game.shooter)
        }
    };
};
const claimed = (game, reading) => {
    const mine = game.groups[game.shooter];
    const first = reading.potted
        .map(groupOf)
        .find((group) => group !== undefined);
    if (mine !== "open" || first === undefined)
        return game.groups;
    const theirs = first === "solids" ? "stripes" : "solids";
    return game.shooter === 0 ? [first, theirs] : [theirs, first];
};
export const judge = (game, frames, calledPocket, rules = STANDARD_RULES) => {
    const reading = read(frames);
    if (game.breaking)
        return afterBreak(game, reading, rules);
    const foul = playFoul(reading, game, rules);
    if (reading.potted.includes(EIGHT)) {
        return afterEight(game, reading, foul, calledPocket, rules);
    }
    const groups = foul ? game.groups : claimed(game, reading);
    const mine = groups[game.shooter];
    const scored = mine !== "open" && reading.potted.some((ball) => groupOf(ball) === mine);
    const keepsTable = !foul && scored;
    const settled = {
        ...game,
        groups,
        down: [...game.down, ...reading.potted],
        breaking: false,
        inHand: "none"
    };
    return {
        foul,
        potted: reading.potted,
        respot: [],
        keepsTable,
        game: keepsTable ? settled : handOver(settled, foul, rules)
    };
};
