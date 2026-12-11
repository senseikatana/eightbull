/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The equations of motion for a ball on the cloth: how long each motion state lasts, and where a sliding, rolling or spinning ball is after a given time.
import { TOLERANCE } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { add, length, planarLength, scale, subtract, unit } from "/game/app/physics/vec.b6b15e464373997ad353.js";
/* ------------------------------------------------------------
   Contact with the cloth
------------------------------------------------------------ */
export const slipVelocity = ({ velocity, spin }, radius) => [
    velocity[0] - radius * spin[1],
    velocity[1] + radius * spin[0],
    velocity[2]
];
export const motionOf = (kinematics, radius) => {
    if (length(slipVelocity(kinematics, radius)) > TOLERANCE)
        return "sliding";
    if (planarLength(kinematics.velocity) > TOLERANCE)
        return "rolling";
    if (Math.abs(kinematics.spin[2]) > TOLERANCE)
        return "spinning";
    return "stationary";
};
/* ------------------------------------------------------------
   Durations
------------------------------------------------------------ */
export const slideTime = (kinematics, ball) => ball.slidingFriction === 0
    ? Infinity
    : (2 * length(slipVelocity(kinematics, ball.radius))) /
        (7 * ball.slidingFriction * ball.gravity);
export const rollTime = (kinematics, ball) => ball.rollingFriction === 0
    ? Infinity
    : length(kinematics.velocity) / (ball.rollingFriction * ball.gravity);
export const spinTime = (kinematics, ball) => ball.spinningFriction === 0
    ? Infinity
    : (Math.abs(kinematics.spin[2]) * 2 * ball.radius) /
        (5 * ball.spinningFriction * ball.gravity);
/* ------------------------------------------------------------
   Evolution of one state
------------------------------------------------------------ */
const decayedTopSpin = (topSpin, ball, time) => {
    if (time === 0 || Math.abs(topSpin) < TOLERANCE)
        return topSpin;
    const rate = (5 * ball.spinningFriction * ball.gravity) / (2 * ball.radius);
    const lasting = Math.min(time, Math.abs(topSpin) / rate);
    return topSpin - Math.sign(topSpin) * rate * lasting;
};
const spinFor = (kinematics, ball, time) => ({
    ...kinematics,
    spin: [
        kinematics.spin[0],
        kinematics.spin[1],
        decayedTopSpin(kinematics.spin[2], ball, time)
    ]
});
const slideFor = (kinematics, ball, time) => {
    if (time === 0)
        return kinematics;
    const { position, velocity, spin } = kinematics;
    const drag = ball.slidingFriction * ball.gravity;
    const slip = unit(slipVelocity(kinematics, ball.radius));
    const twist = (5 * drag * time) / (2 * ball.radius);
    return {
        position: add(add(position, scale(velocity, time)), scale(slip, -0.5 * drag * time * time)),
        velocity: subtract(velocity, scale(slip, drag * time)),
        spin: [
            spin[0] - twist * slip[1],
            spin[1] + twist * slip[0],
            decayedTopSpin(spin[2], ball, time)
        ]
    };
};
const rollFor = (kinematics, ball, time) => {
    if (time === 0)
        return kinematics;
    const { position, velocity, spin } = kinematics;
    const drag = ball.rollingFriction * ball.gravity;
    const heading = unit(velocity);
    const moving = subtract(velocity, scale(heading, drag * time));
    return {
        position: add(add(position, scale(velocity, time)), scale(heading, -0.5 * drag * time * time)),
        velocity: moving,
        spin: [
            -moving[1] / ball.radius,
            moving[0] / ball.radius,
            decayedTopSpin(spin[2], ball, time)
        ]
    };
};
const phases = {
    sliding: { lasts: slideTime, move: slideFor, next: "rolling" },
    rolling: { lasts: rollTime, move: rollFor, next: "spinning" },
    spinning: { lasts: spinTime, move: spinFor, next: "stationary" }
};
const settled = (kinematics, motion) => motion === "spinning" || motion === "stationary"
    ? {
        position: kinematics.position,
        velocity: [0, 0, 0],
        spin: [0, 0, motion === "stationary" ? 0 : kinematics.spin[2]]
    }
    : kinematics;
export const evolve = (state, ball, time) => {
    const phase = phases[state.motion];
    if (!phase)
        return state;
    const lasts = phase.lasts(state.kinematics, ball);
    if (time < lasts) {
        return {
            motion: state.motion,
            kinematics: phase.move(state.kinematics, ball, time)
        };
    }
    return evolve({
        motion: phase.next,
        kinematics: settled(phase.move(state.kinematics, ball, lasts), phase.next)
    }, ball, time - lasts);
};
