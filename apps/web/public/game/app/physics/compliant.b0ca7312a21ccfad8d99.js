/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
const QUARTER = Math.PI / 2;
const ROUNDS = 100;
const close = (a, b) => Math.abs(a - b) <= 1e-8 + 1e-5 * Math.abs(b);
const crossing = (gap, from, to) => {
    const [atFrom, atTo] = [gap(from), gap(to)];
    if (atFrom === 0)
        return from;
    if (atTo === 0)
        return to;
    if (Math.sign(atFrom) === Math.sign(atTo)) {
        return Math.abs(atFrom) < Math.abs(atTo) ? from : to;
    }
    const narrow = (low, high, lowValue, rounds) => {
        const middle = (low + high) / 2;
        if (rounds === 0 || middle === low || middle === high)
            return middle;
        const value = gap(middle);
        if (value === 0)
            return middle;
        return Math.sign(value) === Math.sign(lowValue)
            ? narrow(middle, high, value, rounds - 1)
            : narrow(low, middle, lowValue, rounds - 1);
    };
    return narrow(from, to, atFrom, ROUNDS);
};
/* ------------------------------------------------------------
   Rebound
------------------------------------------------------------ */
export const rebound = (tangentIn, normalIn, contact) => {
    const { friction, restitution: bounce, stiffnessRatio: ratio } = contact;
    const inertia = contact.tangentInertia / contact.normalInertia;
    const slope = tangentIn / normalIn;
    const normalRate = Math.sqrt((contact.normalInertia * contact.stiffness) / contact.mass);
    const tangentRate = normalRate * Math.sqrt(inertia / ratio);
    const compressed = QUARTER / normalRate;
    const released = (1 + bounce) * compressed;
    const shift = QUARTER * (1 - 1 / bounce);
    const phase = (time) => (normalRate * time) / bounce + shift;
    const slipLimit = friction * ((1 + bounce) * inertia - ratio / bounce);
    const normal = bounce * normalIn * Math.cos(phase(released));
    if (slope > slipLimit) {
        return {
            tangent: tangentIn - friction * normalIn * inertia * (1 + bounce),
            normal
        };
    }
    const leaving = (time) => friction * normalIn * inertia * bounce * (1 + Math.cos(phase(time)));
    if (slope < friction * ratio) {
        const slips = close(slope, 0)
            ? released
            : close(slope, friction * ratio)
                ? compressed
                : crossing((time) => Math.abs(-slope * Math.sin(tangentRate * time)) -
                    ((friction * ratio * tangentRate) / normalRate) *
                        Math.sin(phase(time)), compressed, released);
        return {
            tangent: tangentIn * Math.cos(tangentRate * slips) + leaving(slips),
            normal
        };
    }
    const turn = slope <= friction * inertia
        ? (2 / Math.PI) *
            Math.acos((slope / friction - inertia) / (ratio - inertia))
        : (2 / Math.PI) *
            (Math.acos((slope / friction - inertia) / (ratio / bounce - bounce * inertia)) -
                shift) *
            bounce;
    const grips = compressed * turn;
    const angle = grips <= compressed ? normalRate * grips : phase(grips);
    const stretch = ((-friction * normalIn * ratio) / normalRate) * Math.sin(angle);
    const speed = grips <= compressed
        ? tangentIn - friction * inertia * normalIn * (1 - Math.cos(angle))
        : tangentIn -
            friction * inertia * normalIn * (1 - bounce * Math.cos(angle));
    const slips = close(slope, friction * ratio)
        ? compressed
        : close(slope, slipLimit)
            ? released
            : crossing((time) => Math.abs((normalRate / (friction * normalIn)) *
                (stretch * Math.cos(tangentRate * (time - grips)) -
                    (speed / tangentRate) *
                        Math.sin(tangentRate * (time - grips)))) -
                ratio * Math.sin(phase(time)), compressed, released);
    const held = tangentRate * (slips - grips);
    return {
        tangent: tangentRate * stretch * Math.sin(held) +
            speed * Math.cos(held) +
            leaving(slips),
        normal
    };
};
