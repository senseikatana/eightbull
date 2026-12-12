/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: How steeply the cue has to rise to reach the cue ball: over the rail behind it and over any ball lying along the stick, and whether that angle is steeper than a player can stroke from, which makes the shot impossible from that side.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
const railLean = (table, radius, cueBall, [backX, backY]) => {
    const { lean, length, tip, butt } = config.cue;
    const reach = (from, run, size) => run > 1e-6 ? (size - from) / run : run < -1e-6 ? -from / run : Infinity;
    const toRail = Math.max(0.001, Math.min(reach(cueBall.x, backX, table.width), reach(cueBall.y, backY, table.length)));
    if (toRail > length + radius)
        return lean.least;
    const thick = tip + (butt - tip) * Math.min(1, toRail / length);
    return Math.min(lean.most, Math.max(lean.least, Math.atan2(lean.nose + thick - radius, toRail), Math.atan2(lean.rail + thick - radius, toRail + lean.back)));
};
/* The stick is taken as a tapered rod pivoting at the cue ball's centre. A
   ball whose centre sits `along` behind the cue ball and `across` to the side
   of the stick's line is cleared once its distance from the rod's axis,
   sqrt(across² + along² sin² θ), is at least its radius plus the rod's. */
const ballLean = (radius, cueBall, [backX, backY], others) => {
    const { length, tip, butt, lean } = config.cue;
    return others.reduce((steepest, other) => {
        const [dx, dy] = [other.x - cueBall.x, other.y - cueBall.y];
        const along = dx * backX + dy * backY;
        if (along <= 0 || along > length + radius * 2)
            return steepest;
        const across = Math.abs(dx * backY - dy * backX);
        const thick = tip + (butt - tip) * Math.min(1, Math.max(0, along - radius) / length);
        const gap = radius + thick + lean.clearance;
        if (across >= gap)
            return steepest;
        const sine = Math.sqrt(gap * gap - across * across) / along;
        return Math.max(steepest, sine >= 1 ? Math.PI / 2 : Math.asin(sine));
    }, 0);
};
export const cueReach = (table, radius, cueBall, heading, others, lift = 0) => {
    const back = [
        -Math.cos(heading),
        -Math.sin(heading)
    ];
    const wanted = Math.max(railLean(table, radius, cueBall, back), ballLean(radius, cueBall, back, others));
    const { reach } = config.cue.lean;
    const lean = Math.max(wanted, lift);
    return { lean: Math.min(lean, reach), blocked: lean > reach };
};
