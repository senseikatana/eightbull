/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
const POOL_RADIUS = 0.028575;
const SPIN_FRICTION_PER_RADIUS = 4 / 9;
export const poolBall = {
    mass: 0.170097,
    radius: POOL_RADIUS,
    slidingFriction: 0.2,
    rollingFriction: 0.01,
    spinningFriction: SPIN_FRICTION_PER_RADIUS * POOL_RADIUS,
    ballFriction: 0.05,
    ballRestitution: 0.95,
    cushionRestitution: 0.85,
    cushionFriction: 0.2,
    gravity: 9.81
};
/* ------------------------------------------------------------
   State
------------------------------------------------------------ */
export const MOTION = [
    "stationary",
    "spinning",
    "sliding",
    "rolling",
    "pocketed"
];
export const TOLERANCE = Number.EPSILON * 100;
