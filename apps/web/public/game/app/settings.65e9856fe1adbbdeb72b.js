/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The player's choices that outlast a rack: the house rules the referee applies, the players' names, and which aiming and placing guides the table shows. Kept in the browser's storage and read back only when sound.
import { STANDARD_RULES } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
export const DEFAULT_ASSISTS = {
    aimGuide: "full",
    placementGuides: true,
    shootingView: true
};
export const DEFAULT_SETTINGS = {
    rules: STANDARD_RULES,
    names: ["", ""],
    assists: DEFAULT_ASSISTS,
    opponent: "easy"
};
export const NAME_LIMIT = 16;
const STORAGE_KEY = "eight-ball.settings";
const VERSION = 2;
/* ------------------------------------------------------------
   Reading
------------------------------------------------------------ */
const pick = (value, choices, fallback) => (choices.includes(value) ? value : fallback);
const flag = (value, fallback) => typeof value === "boolean" ? value : fallback;
const nameOf = (value) => typeof value === "string" ? value.trim().slice(0, NAME_LIMIT) : "";
export const soundSettings = (raw) => {
    const kept = (raw ?? {});
    const rules = kept.rules ?? {};
    const assists = kept.assists ?? {};
    const names = Array.isArray(kept.names) ? kept.names : [];
    const base = STANDARD_RULES;
    return {
        rules: {
            callEight: flag(rules.callEight, base.callEight),
            ballInHand: pick(rules.ballInHand, ["anywhere", "kitchen"], base.ballInHand),
            eightOnBreak: pick(rules.eightOnBreak, ["spot", "win"], base.eightOnBreak),
            breakRails: flag(rules.breakRails, base.breakRails),
            railAfterContact: flag(rules.railAfterContact, base.railAfterContact),
            groups: pick(rules.groups, ["open", "break"], base.groups),
            breaker: pick(rules.breaker, ["alternate", "winner", "loser"], base.breaker)
        },
        names: [nameOf(names[0]), nameOf(names[1])],
        assists: {
            aimGuide: pick(assists.aimGuide, ["full", "contact", "off"], DEFAULT_ASSISTS.aimGuide),
            placementGuides: flag(assists.placementGuides, DEFAULT_ASSISTS.placementGuides),
            shootingView: flag(assists.shootingView, DEFAULT_ASSISTS.shootingView)
        },
        opponent: pick(kept.opponent, ["easy", "normal", "hard"], DEFAULT_SETTINGS.opponent)
    };
};
const readSettings = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const kept = raw
            ? JSON.parse(raw)
            : undefined;
        return kept?.version === VERSION
            ? soundSettings(kept.settings)
            : DEFAULT_SETTINGS;
    }
    catch {
        return DEFAULT_SETTINGS;
    }
};
const writeSettings = (settings) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, settings }));
    }
    catch {
        return;
    }
};
export const openSettings = () => {
    const held = { settings: readSettings() };
    const listeners = [];
    const replace = (settings) => {
        held.settings = soundSettings(settings);
        writeSettings(held.settings);
        listeners.forEach((listen) => listen(held.settings));
    };
    return {
        current: () => held.settings,
        change: ({ rules, names, assists, opponent }) => replace({
            rules: { ...held.settings.rules, ...rules },
            names: names ?? held.settings.names,
            assists: { ...held.settings.assists, ...assists },
            opponent: opponent ?? held.settings.opponent
        }),
        reset: () => replace({ ...DEFAULT_SETTINGS, names: held.settings.names }),
        subscribe: (listener) => {
            listeners.push(listener);
        }
    };
};
