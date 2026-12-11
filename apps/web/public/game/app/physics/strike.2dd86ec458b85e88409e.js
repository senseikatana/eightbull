/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
import { motionOf } from "/game/app/physics/motion.211432d845583813b022.js";
import { scale, turnAboutUp } from "/game/app/physics/vec.b6b15e464373997ad353.js";
const RADIANS = Math.PI / 180;
const squirt = (ball, cue, side) => {
    const rest = 1 - side * side;
    return -Math.atan2(2.5 * side * Math.sqrt(rest), 1 + ball.mass / cue.endMass + 2.5 * rest);
};
/* ------------------------------------------------------------
   Strike
------------------------------------------------------------ */
export const strikeBall = (state, strike, cue, ball) => {
    const { radius } = ball;
    const tilt = strike.elevation * RADIANS;
    const [cosine, sine] = [Math.cos(tilt), Math.sin(tilt)];
    const depth = Math.sqrt(1 - strike.side ** 2 - strike.height ** 2);
    const across = radius * strike.side;
    const forward = radius * (cosine * depth - sine * strike.height);
    const up = radius * (sine * depth + cosine * strike.height);
    const inertia = 0.4 * radius * radius;
    const arm = across ** 2 +
        (up * cosine) ** 2 +
        (forward * sine) ** 2 -
        2 * up * forward * cosine * sine;
    const speed = (2 * strike.speed) / (1 + ball.mass / cue.mass + arm / inertia);
    const turn = strike.heading * RADIANS + Math.PI / 2;
    const launched = turnAboutUp(turnAboutUp([0, -speed * cosine, -speed * sine], turn), squirt(ball, cue, strike.side));
    const spun = turnAboutUp(scale([-forward * sine + up * cosine, across * sine, -across * cosine], speed / inertia), turn);
    const kinematics = {
        position: state.kinematics.position,
        velocity: [launched[0], launched[1], 0],
        spin: spun
    };
    return { motion: motionOf(kinematics, radius), kinematics };
};
/* ------------------------------------------------------------
   Pocket
------------------------------------------------------------ */
export const dropInto = (pocket) => ({
    motion: "pocketed",
    kinematics: {
        position: [pocket.x, pocket.y, -pocket.depth],
        velocity: [0, 0, 0],
        spin: [0, 0, 0]
    }
});
