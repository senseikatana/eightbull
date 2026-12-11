/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: What happens when a ball meets a cushion: where the ball sits at contact, which way the rubber pushes, and the velocity and spin it leaves with.
import {} from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { rebound } from "/game/app/physics/compliant.b0ca7312a21ccfad8d99.js";
import { motionOf } from "/game/app/physics/motion.211432d845583813b022.js";
import { add, cross, dot, length, scale, subtract, unit } from "/game/app/physics/vec.b6b15e464373997ad353.js";
/* ------------------------------------------------------------
   Settings
------------------------------------------------------------ */
export const cushionContact = {
    gap: 1e-6,
    reach: 5,
    rateRatio: 1.8,
    tangentInertia: 3.5,
    normalInertia: 1,
    stiffness: 1e3
};
const translating = (state) => state.motion === "sliding" || state.motion === "rolling";
const smallestTime = (a, b, c) => {
    if (a === 0)
        return b === 0 ? Infinity : -c / b;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0)
        return Infinity;
    const root = Math.sqrt(discriminant);
    const [early, late] = [(-b - root) / (2 * a), (-b + root) / (2 * a)];
    return Math.abs(early) <= Math.abs(late) ? early : late;
};
/* ------------------------------------------------------------
   Straight cushions
------------------------------------------------------------ */
const axisOf = (cushion) => unit(subtract(cushion.to, cushion.from));
const nearestOn = (cushion, point) => {
    const span = subtract(cushion.to, cushion.from);
    const along = -dot(subtract(cushion.from, point), span) / dot(span, span);
    return add(cushion.from, scale(span, along));
};
const onCloth = (point, cushion, radius) => {
    if (point[2] === radius)
        return point;
    const nearest = nearestOn(cushion, point);
    const arm = subtract(point, nearest);
    const reach = length(arm);
    const axis = axisOf(cushion);
    const across = [axis[1], -axis[0], 0];
    const rise = (radius - nearest[2]) / reach;
    const side = dot(arm, across) >= 0 ? 1 : -1;
    return add(nearest, scale(add(scale([0, 0, 1], rise), scale(across, side * Math.sqrt(1 - rise * rise))), reach));
};
const restAgainst = (position, cushion, radius) => {
    const nearest = nearestOn(cushion, position);
    return onCloth(add(nearest, scale(unit(subtract(position, nearest)), radius + cushion.noseRadius + cushionContact.gap)), cushion, radius);
};
const touchLinear = (state, cushion, radius) => {
    const { position, velocity } = state.kinematics;
    if (!translating(state))
        return restAgainst(position, cushion, radius);
    const axis = axisOf(cushion);
    const offset = subtract(position, cushion.from);
    const across = subtract(velocity, scale(axis, dot(velocity, axis)));
    const apart = subtract(offset, scale(axis, dot(offset, axis)));
    const target = radius + cushion.noseRadius + cushionContact.gap;
    const time = smallestTime(dot(across, across), 2 * dot(apart, across), dot(apart, apart) - target * target);
    const tooFar = !Number.isFinite(time) ||
        length(scale(velocity, time)) > cushionContact.reach * cushionContact.gap;
    return tooFar
        ? restAgainst(position, cushion, radius)
        : onCloth(add(position, scale(velocity, time)), cushion, radius);
};
const normalFromLinear = (position, cushion) => {
    const axis = axisOf(cushion);
    const offset = subtract(position, cushion.from);
    return unit(subtract(offset, scale(axis, dot(offset, axis))));
};
/* ------------------------------------------------------------
   Pocket jaws
------------------------------------------------------------ */
const touchCircular = (state, cushion, radius) => {
    const { position, velocity } = state.kinematics;
    const centre = [cushion.x, cushion.y, position[2]];
    const apart = subtract(position, centre);
    const target = radius + cushion.radius + cushionContact.gap;
    const rest = () => add(centre, scale(unit(apart), target));
    if (!translating(state))
        return rest();
    const time = smallestTime(velocity[0] ** 2 + velocity[1] ** 2, 2 * (apart[0] * velocity[0] + apart[1] * velocity[1]), apart[0] ** 2 + apart[1] ** 2 - target * target);
    return !Number.isFinite(time) ||
        length(scale(velocity, time)) > cushionContact.reach * cushionContact.gap
        ? rest()
        : add(position, scale(velocity, time));
};
/* ------------------------------------------------------------
   Rebound
------------------------------------------------------------ */
const bounceOff = (kinematics, normal, ball) => {
    const { velocity, spin } = kinematics;
    const contact = {
        mass: ball.mass,
        tangentInertia: cushionContact.tangentInertia,
        normalInertia: cushionContact.normalInertia,
        friction: ball.cushionFriction,
        restitution: ball.cushionRestitution,
        stiffness: cushionContact.stiffness,
        stiffnessRatio: cushionContact.tangentInertia /
            cushionContact.normalInertia /
            cushionContact.rateRatio ** 2
    };
    const surface = add(velocity, cross(spin, scale(normal, -ball.radius)));
    const turning = cross(normal, surface);
    const along = -length(turning);
    const tangent = along === 0 ? [0, 0, 0] : scale(cross(turning, normal), 1 / along);
    const into = dot(normal, surface);
    const after = rebound(along, into, contact);
    const push = scale(tangent, (after.tangent - along) / cushionContact.tangentInertia);
    const moved = add(add(velocity, scale(normal, (after.normal - into) / cushionContact.normalInertia)), push);
    const next = {
        position: kinematics.position,
        velocity: [moved[0], moved[1], 0],
        spin: add(spin, scale(cross(scale(normal, -1), push), 2.5 / ball.radius))
    };
    return { motion: motionOf(next, ball.radius), kinematics: next };
};
/* ------------------------------------------------------------
   Collisions
------------------------------------------------------------ */
export const collideLinearCushion = (state, cushion, ball) => {
    const position = touchLinear(state, cushion, ball.radius);
    return bounceOff({ ...state.kinematics, position }, normalFromLinear(position, cushion), ball);
};
export const collideCircularCushion = (state, cushion, ball) => {
    const position = touchCircular(state, cushion, ball.radius);
    return bounceOff({ ...state.kinematics, position }, unit(subtract(position, [cushion.x, cushion.y, cushion.height])), ball);
};
