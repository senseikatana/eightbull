/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: What happens when two balls meet: restitution along the line of centres, friction between the two surfaces, and the small position fix that leaves them just touching.
import { TOLERANCE } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { motionOf } from "/game/app/physics/motion.211432d845583813b022.js";
import { add, cross, dot, length, scale, subtract, unit } from "/game/app/physics/vec.b6b15e464373997ad353.js";
/* ------------------------------------------------------------
   Settings
------------------------------------------------------------ */
export const ballContact = {
    gap: 1e-6,
    frictionFloor: 0.009951,
    frictionRise: 0.108,
    frictionDecay: 1.088,
    followSpeed: 0.01,
    followAlignment: 0.9,
    followShare: 0.1
};
const translating = (state) => state.motion === "sliding" || state.motion === "rolling";
/* ------------------------------------------------------------
   Kiss
------------------------------------------------------------ */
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
const alongVelocities = (first, second, target) => {
    const closing = subtract(second.velocity, first.velocity);
    const apart = subtract(second.position, first.position);
    const time = smallestTime(dot(closing, closing), 2 * dot(closing, apart), dot(apart, apart) - target * target);
    if (!Number.isFinite(time))
        return undefined;
    const moved = [
        add(first.position, scale(first.velocity, time)),
        add(second.position, scale(second.velocity, time))
    ];
    const shift = length(subtract(add(moved[0], moved[1]), add(first.position, second.position))) / 2;
    return shift > 5 * ballContact.gap ? undefined : moved;
};
const alongCentres = (first, second, target) => {
    const apart = subtract(second.position, first.position);
    const push = scale(unit(apart), (target - length(apart)) / 2);
    return [subtract(first.position, push), add(second.position, push)];
};
const kiss = ([first, second], ball) => {
    const target = 2 * ball.radius + ballContact.gap;
    const moved = (translating(first) || translating(second)
        ? alongVelocities(first.kinematics, second.kinematics, target)
        : undefined) ?? alongCentres(first.kinematics, second.kinematics, target);
    return [
        { ...first, kinematics: { ...first.kinematics, position: moved[0] } },
        { ...second, kinematics: { ...second.kinematics, position: moved[1] } }
    ];
};
/* ------------------------------------------------------------
   Impulse
------------------------------------------------------------ */
const tangentOf = (vector, normal) => subtract(vector, scale(normal, dot(vector, normal)));
const rubbing = (first, second, normal, radius) => subtract(add(tangentOf(first.velocity, normal), cross(first.spin, scale(normal, radius))), add(tangentOf(second.velocity, normal), cross(second.spin, scale(normal, -radius))));
const frictionFor = (rubbingSpeed) => ballContact.frictionFloor +
    ballContact.frictionRise *
        Math.exp(-ballContact.frictionDecay * rubbingSpeed);
const exchange = ([first, second], ball) => {
    const { radius, ballRestitution: bounce } = ball;
    const [one, two] = [first.kinematics, second.kinematics];
    const normal = unit(subtract(two.position, one.position));
    const friction = frictionFor(length(rubbing(one, two, normal, radius)));
    const [oneAlong, twoAlong] = [
        dot(one.velocity, normal),
        dot(two.velocity, normal)
    ];
    const oneAfter = 0.5 * ((1 - bounce) * oneAlong + (1 + bounce) * twoAlong);
    const twoAfter = 0.5 * ((1 + bounce) * oneAlong + (1 - bounce) * twoAlong);
    const [oneSlide, twoSlide] = [
        tangentOf(one.velocity, normal),
        tangentOf(two.velocity, normal)
    ];
    const [oneTurn, twoTurn] = [
        tangentOf(one.spin, normal),
        tangentOf(two.spin, normal)
    ];
    const contactSlip = (slideOne, turnOne, slideTwo, turnTwo) => subtract(add(slideOne, cross(turnOne, scale(normal, radius))), add(slideTwo, cross(turnTwo, scale(normal, -radius))));
    const before = contactSlip(oneSlide, oneTurn, twoSlide, twoTurn);
    const sliding = () => {
        if (length(before) <= TOLERANCE)
            return undefined;
        const push = scale(unit(before), -friction * Math.abs(twoAfter - oneAfter));
        const twist = scale(cross(normal, push), 2.5 / radius);
        const after = contactSlip(add(oneSlide, push), add(oneTurn, twist), subtract(twoSlide, push), add(twoTurn, twist));
        return dot(before, after) <= 0 ? undefined : { push, twist };
    };
    const gripping = () => ({
        push: scale(add(subtract(oneSlide, twoSlide), scale(cross(add(oneTurn, twoTurn), normal), radius)), -1 / 7),
        twist: scale(add(scale(cross(normal, subtract(oneSlide, twoSlide)), 1 / radius), add(oneTurn, twoTurn)), -5 / 14)
    });
    const { push, twist } = sliding() ?? gripping();
    const flat = (velocity) => [velocity[0], velocity[1], 0];
    const rebuilt = (kinematics, along, slide, turn) => {
        const next = {
            position: kinematics.position,
            velocity: flat(add(scale(normal, along), slide)),
            spin: add(scale(normal, dot(kinematics.spin, normal)), turn)
        };
        return { motion: motionOf(next, radius), kinematics: next };
    };
    return [
        rebuilt(one, oneAfter, add(oneSlide, push), add(oneTurn, twist)),
        rebuilt(two, twoAfter, subtract(twoSlide, push), add(twoTurn, twist))
    ];
};
/* ------------------------------------------------------------
   Following balls
------------------------------------------------------------ */
const separate = ([first, second], radius) => {
    const [one, two] = [first.kinematics, second.kinematics];
    const [oneSpeed, twoSpeed] = [length(one.velocity), length(two.velocity)];
    if (oneSpeed === 0 || twoSpeed === 0)
        return [first, second];
    const centres = unit(subtract(two.position, one.position));
    const [oneAlong, twoAlong] = [
        dot(one.velocity, centres),
        dot(two.velocity, centres)
    ];
    const aligned = dot(one.velocity, two.velocity) / (oneSpeed * twoSpeed) >
        ballContact.followAlignment;
    if (Math.abs(twoAlong - oneAlong) >= ballContact.followSpeed || !aligned) {
        return [first, second];
    }
    const taken = Math.max(oneAlong, twoAlong) * ballContact.followShare;
    const change = oneAlong > twoAlong ? -taken : taken;
    const shifted = (state, by) => {
        const kinematics = {
            ...state.kinematics,
            velocity: add(state.kinematics.velocity, scale(centres, by))
        };
        return { motion: motionOf(kinematics, radius), kinematics };
    };
    return [shifted(first, change), shifted(second, -change)];
};
/* ------------------------------------------------------------
   Collision
------------------------------------------------------------ */
export const collideBalls = (pair, ball) => separate(exchange(kiss(pair, ball), ball), ball.radius);
