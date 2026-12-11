/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
export const ZERO = [0, 0, 0];
export const UP = [0, 0, 1];
export const add = (a, b) => [
    a[0] + b[0],
    a[1] + b[1],
    a[2] + b[2]
];
export const subtract = (a, b) => [
    a[0] - b[0],
    a[1] - b[1],
    a[2] - b[2]
];
export const scale = (a, factor) => [
    a[0] * factor,
    a[1] * factor,
    a[2] * factor
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const planarLength = (a) => Math.hypot(a[0], a[1]);
export const unit = (a) => {
    const size = length(a);
    return size === 0 ? ZERO : scale(a, 1 / size);
};
export const turnAboutUp = (a, angle) => {
    const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
    return [a[0] * cosine - a[1] * sine, a[0] * sine + a[1] * cosine, a[2]];
};
