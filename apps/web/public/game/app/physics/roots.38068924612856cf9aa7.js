/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
const BISECTIONS = 120;
const TANGENT = 1e-12;
const trimmed = (coefficients) => {
    const top = coefficients.findLastIndex((coefficient) => coefficient !== 0);
    return coefficients.slice(0, top + 1);
};
export const valueAt = (coefficients, at) => coefficients.reduceRight((total, coefficient) => total * at + coefficient, 0);
const magnitudeAt = (coefficients, at) => coefficients.reduceRight((total, coefficient) => total * Math.abs(at) + Math.abs(coefficient), 0);
const derivative = (coefficients) => coefficients.slice(1).map((coefficient, power) => coefficient * (power + 1));
/* ------------------------------------------------------------
   Low degrees
------------------------------------------------------------ */
const linearRoots = ([constant, slope]) => [
    -constant / slope
];
const quadraticRoots = ([c, b, a]) => {
    const discriminant = b * b - 4 * a * c;
    const scale = b * b + Math.abs(4 * a * c);
    if (discriminant < -TANGENT * scale)
        return [];
    const root = Math.sqrt(Math.max(0, discriminant));
    const sum = -(b + (b >= 0 ? root : -root)) / 2;
    if (sum === 0)
        return [0];
    const [first, second] = [sum / a, c / sum];
    return first === second ? [first] : [first, second].sort((p, q) => p - q);
};
/* ------------------------------------------------------------
   Bracketing
------------------------------------------------------------ */
const bisect = (coefficients, low, high, lowValue, rounds = BISECTIONS) => {
    const middle = (low + high) / 2;
    if (rounds === 0 || middle === low || middle === high)
        return middle;
    const middleValue = valueAt(coefficients, middle);
    if (middleValue === 0)
        return middle;
    return Math.sign(middleValue) === Math.sign(lowValue)
        ? bisect(coefficients, middle, high, middleValue, rounds - 1)
        : bisect(coefficients, low, middle, lowValue, rounds - 1);
};
const bound = (coefficients) => {
    const lead = Math.abs(coefficients[coefficients.length - 1]);
    return (1 +
        Math.max(...coefficients.slice(0, -1).map((value) => Math.abs(value) / lead)));
};
const touches = (coefficients, at) => Math.abs(valueAt(coefficients, at)) <=
    TANGENT * magnitudeAt(coefficients, at);
const bracketedRoots = (coefficients) => {
    const limit = bound(coefficients);
    const turns = realRoots(derivative(coefficients)).filter((turn) => Math.abs(turn) < limit);
    const edges = [-limit, ...turns, limit];
    const crossings = edges.slice(0, -1).flatMap((low, index) => {
        const high = edges[index + 1];
        const [lowValue, highValue] = [
            valueAt(coefficients, low),
            valueAt(coefficients, high)
        ];
        return lowValue * highValue < 0
            ? [bisect(coefficients, low, high, lowValue)]
            : [];
    });
    const grazes = turns.filter((turn) => touches(coefficients, turn));
    return [...crossings, ...grazes]
        .sort((p, q) => p - q)
        .filter((root, index, all) => index === 0 ||
        Math.abs(root - all[index - 1]) > 1e-9 * (1 + Math.abs(root)));
};
/* ------------------------------------------------------------
   Roots
------------------------------------------------------------ */
export function realRoots(given) {
    const coefficients = trimmed(given);
    if (coefficients.length < 2)
        return [];
    if (coefficients.length === 2)
        return linearRoots(coefficients);
    if (coefficients.length === 3)
        return quadraticRoots(coefficients);
    return bracketedRoots(coefficients);
}
export const firstRoot = (coefficients, accept) => realRoots(coefficients).find(accept) ?? Infinity;
