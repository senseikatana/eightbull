/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Materials for what is drawn on the cloth (aim guide, ball-in-hand marker, head string): crisp anti-aliased lines, rings and discs that read as true white under the hall's low exposure.
import { FlatMaterial } from "@pixi/3d";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { markingBit } from "/game/app/scene/shaders.3b42aedba20cf39942f2.js";
export const markingMaterial = (color, alpha, { half, ring = -1, fade = [1, 1], hairline = false }) => {
    const material = new FlatMaterial({
        baseColor: color,
        alpha,
        alphaMode: "blend",
        doubleSided: true,
        extraBits: [markingBit]
    });
    material.data.uMark = [
        1 / config.environment.exposure,
        half,
        config.marking.leastPixels,
        ring
    ];
    material.data.uMarkFade = [
        fade[0],
        fade[1],
        hairline ? config.marking.mostPixels : 1e6,
        0
    ];
    return material;
};
/** Changes a line material's alpha at its start and end. */
export const fadeMarking = (material, from, to) => {
    const fade = material.data.uMarkFade;
    fade[0] = from;
    fade[1] = to;
};
