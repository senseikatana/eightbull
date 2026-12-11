/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Design-system values CSS cannot express: the colours of the cloth, rails, pockets, lamp light, cue and each numbered ball.
import { cssToken } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
export const tokens = {
    night: cssToken("--hall-night"),
    cloth: 0x12684c,
    cushion: 0x0f5a42,
    clothSheen: 0x2f8f6f,
    rail: 0x56291a,
    railGrain: [0.24, 0.17, 0.13],
    apron: 0x56291a,
    pocket: 0x000000,
    leather: 0x16100d,
    underside: 0x0b0908,
    shield: 0x241a14,
    netPaint: "#241a13",
    casting: 0xb8924a,
    sight: 0xece4d2,
    floor: 0x2b1512,
    lamp: 0xffe2b0,
    shade: 0x0c3b2a,
    shadeLining: 0xf3e3c0,
    haze: [1, 0.84, 0.6],
    dust: 0xfff1d6,
    chalk: 0x2f66b8,
    chalkDust: [92, 150, 228],
    guide: 0xefe2c4,
    ghost: 0xefe2c4,
    placing: 0xefe2c4,
    kitchen: 0xf4f1e6,
    called: 0xffd36b,
    cue: {
        shaft: 0xd9bd8a,
        shaftPaint: "#e2c692",
        forearm: "#e0c08a",
        veneer: "#1a1410",
        point: "#5a1f14",
        linen: "#e9e6dc",
        leather: 0x241a14,
        butt: 0x4a1d10,
        wrap: 0x14110f,
        joint: 0xc9a45a,
        cap: 0x0b0a09,
        tip: 0x3d5e8c,
        ferrule: 0xf1ede2
    },
    ball: {
        ivory: "#f3ecda",
        ink: "#141414",
        rule: "rgba(20,20,20,0.35)",
        colours: {
            "1": "#e8b80c",
            "2": "#1f4fb4",
            "3": "#c9261d",
            "4": "#55309a",
            "5": "#e56a12",
            "6": "#1f7a45",
            "7": "#7b1f22",
            "8": "#141414"
        }
    }
};
