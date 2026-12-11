/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
import { CUE, EIGHT, SOLIDS, STRIPES } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
/* ------------------------------------------------------------
   Layout
------------------------------------------------------------ */
export const rackLayout = {
    headString: 0.25,
    footSpot: 0.75,
    gap: 2e-4,
    rows: 5,
    eightSlot: 4,
    cornerSlots: [10, 14],
    order: [
        "1",
        "9",
        "14",
        "2",
        "8",
        "6",
        "10",
        "7",
        "15",
        "13",
        "3",
        "11",
        "4",
        "12",
        "5"
    ]
};
export const BALL_ORDER = [
    CUE,
    ...SOLIDS,
    EIGHT,
    ...STRIPES
];
const resting = (x, y, radius) => ({
    motion: "stationary",
    kinematics: {
        position: [x, y, radius],
        velocity: [0, 0, 0],
        spin: [0, 0, 0]
    }
});
/* ------------------------------------------------------------
   Rack
------------------------------------------------------------ */
const slots = (table, radius) => {
    const pitch = 2 * radius + rackLayout.gap;
    return Array.from({ length: rackLayout.rows }, (_, row) => Array.from({ length: row + 1 }, (__, place) => [
        table.width / 2 + (place - row / 2) * pitch,
        table.length * rackLayout.footSpot + (row * pitch * Math.sqrt(3)) / 2
    ])).flat();
};
export const rack = (table, ball, _random) => {
    const placed = rackLayout.order;
    return {
        [CUE]: resting(table.width / 2, table.length * rackLayout.headString, ball.radius),
        ...Object.fromEntries(slots(table, ball.radius).map(([x, y], slot) => [
            placed[slot],
            resting(x, y, ball.radius)
        ]))
    };
};
/* ------------------------------------------------------------
   Respot
------------------------------------------------------------ */
const clearAt = (x, y, balls, radius, ignore) => Object.entries(balls).every(([id, state]) => id === ignore ||
    state.motion === "pocketed" ||
    Math.hypot(state.kinematics.position[0] - x, state.kinematics.position[1] - y) >=
        2 * radius + rackLayout.gap);
export const respot = (id, balls, table, ball) => {
    const x = table.width / 2;
    const start = table.length * rackLayout.footSpot;
    const step = ball.radius / 4;
    const reach = Math.floor((table.length - ball.radius - start) / step);
    const free = Array.from({ length: reach + 1 }, (_, index) => start + index * step).find((y) => clearAt(x, y, balls, ball.radius, id));
    return { ...balls, [id]: resting(x, free ?? start, ball.radius) };
};
