/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Keeps the game across a page refresh: writes the resting position, turn and aim to the browser's storage, and reads it back only when every part of it is sound.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { BALL_ORDER } from "/game/app/game/rack.844148161a001738bf2b.js";
const numbers = (value, count) => Array.isArray(value) &&
    value.length === count &&
    value.every((part) => typeof part === "number" && Number.isFinite(part));
const sound = (kept) => {
    const saved = kept?.saved;
    if (kept?.version !== config.save.version || !saved)
        return false;
    const { game, balls, heading, power, tip } = saved;
    return (typeof game === "object" &&
        (game.shooter === 0 || game.shooter === 1) &&
        Array.isArray(game.groups) &&
        Array.isArray(game.down) &&
        typeof balls === "object" &&
        BALL_ORDER.every((id) => {
            const kinematics = balls[id]?.kinematics;
            return (typeof balls[id]?.motion === "string" &&
                numbers(kinematics?.position, 3) &&
                numbers(kinematics?.velocity, 3) &&
                numbers(kinematics?.spin, 3));
        }) &&
        numbers([heading, power, tip?.side, tip?.height], 4) &&
        (saved.view === "overhead" || saved.view === "behind") &&
        typeof saved.call === "object");
};
export const readSave = () => {
    try {
        const raw = localStorage.getItem(config.save.storageKey);
        const kept = raw ? JSON.parse(raw) : null;
        return sound(kept) ? kept.saved : undefined;
    }
    catch {
        return undefined;
    }
};
/* ------------------------------------------------------------
   Writing
------------------------------------------------------------ */
export const keepSaved = (store) => {
    const pending = { timer: 0, last: "" };
    const write = () => {
        window.clearTimeout(pending.timer);
        pending.timer = 0;
        const saved = store.resting();
        if (!saved)
            return;
        const text = JSON.stringify({ version: config.save.version, saved });
        if (text === pending.last)
            return;
        try {
            localStorage.setItem(config.save.storageKey, text);
            pending.last = text;
        }
        catch {
            pending.last = "";
        }
    };
    store.subscribe(() => {
        if (pending.timer === 0) {
            pending.timer = window.setTimeout(write, config.save.wait);
        }
    });
    window.addEventListener("pagehide", write);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden")
            write();
    });
    write();
};
