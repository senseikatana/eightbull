/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
/* ------------------------------------------------------------
   Table
------------------------------------------------------------ */
export const FACING = { above: 0, below: 1, both: 2 };
export const sevenFoot = {
    width: 0.9906,
    length: 1.9812,
    cushionWidth: 0.0508,
    cushionHeight: 0.64 * 2 * 0.028575,
    noseRadius: 0.001,
    cornerMouth: 0.118,
    cornerAngle: 5.3,
    cornerDepth: 0.0417,
    cornerRadius: 0.062,
    cornerJaw: 0.02095,
    sideMouth: 0.137,
    sideAngle: 7.14,
    sideDepth: 0.0685,
    sideRadius: 0.0645,
    sideJaw: 0.00795,
    pocketDrop: 0.08
};
const RADIANS = Math.PI / 180;
const segment = (id, from, to, open, specs) => {
    const [run, rise] = [to[0] - from[0], to[1] - from[1]];
    const upright = run === 0;
    const lineX = upright ? 1 : -rise / run;
    const lineY = upright ? 0 : 1;
    const lineOffset = upright ? -from[0] : (rise / run) * from[0] - from[1];
    return {
        id,
        from: [from[0], from[1], specs.cushionHeight],
        to: [to[0], to[1], specs.cushionHeight],
        lineX,
        lineY,
        lineOffset,
        facing: lineOffset + lineX * open[0] + lineY * open[1] < 0
            ? FACING.above
            : FACING.below,
        noseRadius: specs.noseRadius,
        height: specs.cushionHeight
    };
};
export const buildTable = (specs) => {
    const { width: w, length: l, cushionWidth: back } = specs;
    const cornerTurn = (specs.cornerAngle + 45) * RADIANS;
    const sideTurn = specs.sideAngle * RADIANS;
    const mouth = specs.cornerMouth * Math.cos(Math.PI / 4);
    const cornerSet = specs.cornerJaw / Math.tan((Math.PI / 2 + cornerTurn) / 2);
    const sideSet = specs.sideJaw / Math.tan((Math.PI / 2 + sideTurn) / 2);
    const [sideLow, sideHigh] = [
        (l - specs.sideMouth) / 2,
        (l + specs.sideMouth) / 2
    ];
    const middle = [w / 2, l / 2];
    const flipX = (x, right) => (right ? w - x : x);
    const flipY = (y, top) => (top ? l - y : y);
    const rail = (id, from, to) => segment(id, from, to, middle, specs);
    const sideJaw = (id, right, high) => {
        const edge = high ? sideHigh : sideLow;
        const lean = high ? -1 : 1;
        return segment(id, [flipX(-back, right), edge + lean * back * Math.sin(sideTurn)], [
            flipX(-sideSet * Math.cos(sideTurn), right),
            edge + lean * sideSet * Math.sin(sideTurn)
        ], [flipX(0, right), l / 2], specs);
    };
    const cornerJaw = (id, right, top, alongX) => {
        const outer = [mouth - back * Math.tan(cornerTurn), -back];
        const inner = [
            mouth - cornerSet * Math.sin(cornerTurn),
            -cornerSet * Math.cos(cornerTurn)
        ];
        const placed = ([along, across]) => alongX
            ? [flipX(along, right), flipY(across, top)]
            : [flipX(across, right), flipY(along, top)];
        return segment(id, placed(outer), placed(inner), [flipX(0, right), flipY(0, top)], specs);
    };
    const tip = (id, x, y, radius) => ({
        id,
        x,
        y,
        radius,
        height: specs.cushionHeight
    });
    const cornerTip = (id, right, top, alongX) => alongX
        ? tip(id, flipX(mouth + cornerSet, right), top ? l + specs.cornerJaw : -specs.cornerJaw, specs.cornerJaw)
        : tip(id, right ? w + specs.cornerJaw : -specs.cornerJaw, flipY(mouth + cornerSet, top), specs.cornerJaw);
    const sideTip = (id, right, high) => tip(id, right ? w + specs.sideJaw : -specs.sideJaw, high ? sideHigh + sideSet : sideLow - sideSet, specs.sideJaw);
    const cornerOut = specs.cornerDepth / Math.SQRT2;
    const pocket = (id, x, y, radius) => ({
        id,
        x,
        y,
        radius,
        depth: specs.pocketDrop
    });
    return {
        width: w,
        length: l,
        linear: [
            rail("3", [0, mouth + cornerSet], [0, sideLow - sideSet]),
            rail("6", [0, sideHigh + sideSet], [0, l - mouth - cornerSet]),
            rail("15", [w, mouth + cornerSet], [w, sideLow - sideSet]),
            rail("12", [w, sideHigh + sideSet], [w, l - mouth - cornerSet]),
            rail("18", [mouth + cornerSet, 0], [w - mouth - cornerSet, 0]),
            rail("9", [mouth + cornerSet, l], [w - mouth - cornerSet, l]),
            sideJaw("5", false, true),
            sideJaw("4", false, false),
            sideJaw("13", true, true),
            sideJaw("14", true, false),
            cornerJaw("1", false, false, true),
            cornerJaw("2", false, false, false),
            cornerJaw("8", false, true, true),
            cornerJaw("7", false, true, false),
            cornerJaw("11", true, true, false),
            cornerJaw("10", true, true, true),
            cornerJaw("16", true, false, false),
            cornerJaw("17", true, false, true)
        ],
        circular: [
            cornerTip("1t", false, false, true),
            cornerTip("2t", false, false, false),
            sideTip("4t", false, false),
            sideTip("5t", false, true),
            cornerTip("7t", false, true, false),
            cornerTip("8t", false, true, true),
            cornerTip("10t", true, true, true),
            cornerTip("11t", true, true, false),
            sideTip("13t", true, true),
            sideTip("14t", true, false),
            cornerTip("16t", true, false, false),
            cornerTip("17t", true, false, true)
        ],
        pockets: [
            pocket("lb", -cornerOut, -cornerOut, specs.cornerRadius),
            pocket("lc", -specs.sideDepth, l / 2, specs.sideRadius),
            pocket("lt", -cornerOut, l + cornerOut, specs.cornerRadius),
            pocket("rb", w + cornerOut, -cornerOut, specs.cornerRadius),
            pocket("rc", w + specs.sideDepth, l / 2, specs.sideRadius),
            pocket("rt", w + cornerOut, l + cornerOut, specs.cornerRadius)
        ]
    };
};
