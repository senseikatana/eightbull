/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Runs a shot's physics off the main thread and sends its events back in small batches as they are found, so the table keeps drawing and playback can start before the shot is fully worked out.
import { simulateSteps } from "/game/app/physics/simulate.01393a75a3a2cea74af5.js";
const BATCH_MS = 8;
const post = (batch) => globalThis.postMessage(batch);
globalThis.addEventListener("message", (message) => {
    const { id, shot } = message.data;
    const pending = [];
    let since = performance.now();
    for (const frame of simulateSteps(shot)) {
        pending.push(frame);
        if (performance.now() - since >= BATCH_MS) {
            post({ id, frames: pending.splice(0), done: false });
            since = performance.now();
        }
    }
    post({ id, frames: pending, done: true });
});
