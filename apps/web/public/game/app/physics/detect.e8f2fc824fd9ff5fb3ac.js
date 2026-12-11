/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: When the next thing happens to a ball: the exact time of its next change of motion, and of its next contact with another ball, a cushion or a pocket.
import { TOLERANCE } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { rollTime, slideTime, slipVelocity, spinTime } from "/game/app/physics/motion.211432d845583813b022.js";
import { firstRoot } from "/game/app/physics/roots.38068924612856cf9aa7.js";
import { FACING } from "/game/app/physics/table.9cbe3dcf6fe4c165f0ec.js";
import { planarLength } from "/game/app/physics/vec.b6b15e464373997ad353.js";
const translating = (motion) => motion === "sliding" || motion === "rolling";
export const pathOf = ({ motion, kinematics }, ball) => {
    const { position, velocity } = kinematics;
    const start = [position[0], position[1]];
    if (!translating(motion))
        return { start, velocity: [0, 0], bend: [0, 0] };
    const against = motion === "sliding" ? slipVelocity(kinematics, ball.radius) : velocity;
    const size = planarLength(against);
    const friction = motion === "sliding" ? ball.slidingFriction : ball.rollingFriction;
    const drag = size === 0 ? 0 : (-0.5 * friction * ball.gravity) / size;
    return {
        start,
        velocity: [velocity[0], velocity[1]],
        bend: [against[0] * drag, against[1] * drag]
    };
};
const along = (path, time) => [
    path.start[0] + path.velocity[0] * time + path.bend[0] * time * time,
    path.start[1] + path.velocity[1] * time + path.bend[1] * time * time
];
const speedAlong = (path, time) => [
    path.velocity[0] + 2 * path.bend[0] * time,
    path.velocity[1] + 2 * path.bend[1] * time
];
const distanceQuartic = (path, x, y, reach) => {
    const [cx, cy] = [path.start[0] - x, path.start[1] - y];
    const [bx, by] = path.velocity;
    const [ax, ay] = path.bend;
    return [
        cx * cx + cy * cy - reach * reach,
        2 * (bx * cx + by * cy),
        bx * bx + by * by + 2 * (ax * cx + ay * cy),
        2 * (ax * bx + ay * by),
        ax * ax + ay * ay
    ];
};
export const transitionOf = (state, ball) => {
    if (state.motion === "sliding") {
        return { time: slideTime(state.kinematics, ball), next: "rolling" };
    }
    if (state.motion === "rolling") {
        return { time: rollTime(state.kinematics, ball), next: "spinning" };
    }
    if (state.motion === "spinning") {
        return { time: spinTime(state.kinematics, ball), next: "stationary" };
    }
    return { time: Infinity, next: state.motion };
};
/* ------------------------------------------------------------
   Ball to ball
------------------------------------------------------------ */
export const ballBallTime = (first, second, ball) => {
    if (first.motion === "pocketed" || second.motion === "pocketed")
        return Infinity;
    if (!translating(first.motion) && !translating(second.motion))
        return Infinity;
    const [one, two] = [pathOf(first, ball), pathOf(second, ball)];
    const between = {
        start: [one.start[0] - two.start[0], one.start[1] - two.start[1]],
        velocity: [
            one.velocity[0] - two.velocity[0],
            one.velocity[1] - two.velocity[1]
        ],
        bend: [one.bend[0] - two.bend[0], one.bend[1] - two.bend[1]]
    };
    if (Math.hypot(...between.start) < 2 * ball.radius)
        return 0;
    return firstRoot(distanceQuartic(between, 0, 0, 2 * ball.radius), (time) => {
        if (time < 0)
            return false;
        const [gap, closing] = [along(between, time), speedAlong(between, time)];
        return gap[0] * closing[0] + gap[1] * closing[1] < 0;
    });
};
/* ------------------------------------------------------------
   Ball to cushion
------------------------------------------------------------ */
const offsets = (cushion, contact) => {
    const span = contact * Math.hypot(cushion.lineX, cushion.lineY);
    if (cushion.facing === FACING.above)
        return [span];
    if (cushion.facing === FACING.below)
        return [-span];
    return [span, -span];
};
export const linearCushionTime = (state, ball, cushion) => {
    if (!translating(state.motion))
        return Infinity;
    const reach = (ball.radius + cushion.noseRadius) ** 2 -
        (cushion.height - ball.radius) ** 2;
    if (reach <= 0)
        return Infinity;
    const path = pathOf(state, ball);
    const { lineX, lineY, lineOffset, from, to } = cushion;
    const [spanX, spanY] = [to[0] - from[0], to[1] - from[1]];
    const spanSquared = spanX * spanX + spanY * spanY;
    const size = Math.hypot(lineX, lineY);
    const reaches = (time) => {
        if (time <= TOLERANCE)
            return false;
        const [x, y] = along(path, time);
        const [vx, vy] = speedAlong(path, time);
        const placed = -((from[0] - x) * spanX + (from[1] - y) * spanY) / spanSquared;
        if (placed < 0 || placed > 1)
            return false;
        const side = Math.sign(lineOffset + lineX * x + lineY * y);
        return (-side * (lineX * vx + lineY * vy)) / size > TOLERANCE;
    };
    return Math.min(...offsets(cushion, Math.sqrt(reach)).map((offset) => firstRoot([
        lineOffset + lineX * path.start[0] + lineY * path.start[1] + offset,
        lineX * path.velocity[0] + lineY * path.velocity[1],
        lineX * path.bend[0] + lineY * path.bend[1]
    ], reaches)));
};
export const circularCushionTime = (state, ball, cushion) => translating(state.motion)
    ? firstRoot(distanceQuartic(pathOf(state, ball), cushion.x, cushion.y, cushion.radius + ball.radius), (time) => time >= 0)
    : Infinity;
/* ------------------------------------------------------------
   Ball to pocket
------------------------------------------------------------ */
export const pocketTime = (state, ball, pocket) => translating(state.motion)
    ? firstRoot(distanceQuartic(pathOf(state, ball), pocket.x, pocket.y, pocket.radius), (time) => time >= 0)
    : Infinity;
