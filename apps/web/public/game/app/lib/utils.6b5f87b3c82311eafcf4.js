/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Data-agnostic helpers: clamping, ranges, seeded randomness, CSS token reads and URL parameter parsing.
/* ------------------------------------------------------------
   Math
------------------------------------------------------------ */
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const lerp = (from, to, amount) => from + (to - from) * amount;
export const range = (count) => Array.from({ length: count }, (_, index) => index);
export const roundTo = (value, places) => Number(value.toFixed(places));
export const seeded = (seed) => {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
};
/* ------------------------------------------------------------
   Tokens
------------------------------------------------------------ */
export const cssToken = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/* ------------------------------------------------------------
   Parameters
------------------------------------------------------------ */
export const numberParam = (raw, min, max) => {
    if (raw === null || raw.trim() === "")
        return undefined;
    const value = Number(raw);
    return Number.isFinite(value) && value >= min && value <= max
        ? value
        : undefined;
};
export const choiceParam = (raw, choices) => choices.find((choice) => choice === raw);
/** A slow breath between 0 and 1, shared by every glow on the table so they rise and fall together. */
export const breath = (seconds, period) => 0.5 + 0.5 * Math.sin((seconds * Math.PI * 2) / period);
