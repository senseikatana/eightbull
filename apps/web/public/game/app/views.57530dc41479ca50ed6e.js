/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The interface over the table: the two players' panels with their balls, the referee's call, the shot power gauge, and the view, sound and rack controls.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { SOLIDS, STRIPES, needsCall } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
import { colourOf, isStriped } from "/game/app/scene/balls.d34824311d75702c506e.js";
import { range } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { openSettingsSheet } from "/game/app/settings-view.a6fc7bfa514f82e2df8a.js";
/* ------------------------------------------------------------
   Elements
------------------------------------------------------------ */
const need = (root, selector) => {
    const found = root.querySelector(selector);
    if (!found)
        throw new Error(`index.html is missing ${selector}`);
    return found;
};
export const openHall = () => {
    const mount = need(document, "#hall");
    const board = need(document, "#startup-status");
    return {
        mount,
        announce: (text) => {
            if (board.dataset.state !== "failed")
                board.textContent = text;
        },
        fail: (text) => {
            board.dataset.state = "failed";
            board.textContent = text;
            mount.setAttribute("aria-busy", "false");
        },
        lightsUp: () => {
            mount.dataset.lights = "up";
            mount.setAttribute("aria-busy", "false");
            if (board.dataset.state !== "failed")
                board.textContent = "";
        }
    };
};
const seatName = (seat, strings, settings) => settings.names[seat] || strings.seats[seat];
const turnCall = (session, strings, settings, pocketName) => {
    const { game, calledPocket } = session;
    const name = seatName(game.shooter, strings, settings);
    if (game.breaking)
        return strings.calls.breakShot(name);
    if (game.inHand === "anywhere")
        return strings.calls.ballInHand(name);
    if (game.inHand === "kitchen")
        return strings.calls.kitchen(name);
    if (needsCall(game, settings.rules)) {
        return calledPocket
            ? strings.calls.pocketCalled(name, pocketName(calledPocket))
            : strings.calls.callPocket(name);
    }
    return strings.calls.toShoot(name);
};
const callFor = (session, strings, settings, pocketName) => {
    const { game, phase, call } = session;
    const named = (seat) => seatName(seat, strings, settings);
    if (phase === "rolling")
        return [strings.calls.rolling, "plain"];
    if (phase === "over" &&
        game.winner !== undefined &&
        call.kind === "verdict") {
        const winner = named(game.winner);
        return call.shooter === game.winner
            ? [strings.calls.wins(winner), "win"]
            : [strings.calls.loses(named(call.shooter), winner), "win"];
    }
    if (call.kind !== "verdict") {
        return [turnCall(session, strings, settings, pocketName), "plain"];
    }
    const { verdict, shooter } = call;
    const parts = [
        verdict.foul
            ? strings.calls.foul(named(shooter), strings.fouls[verdict.foul])
            : undefined,
        verdict.potted.length > 0
            ? strings.calls.potted(verdict.potted)
            : undefined,
        verdict.respot.length > 0 ? strings.calls.eightRespotted : undefined,
        verdict.keepsTable
            ? strings.calls.keeps(named(shooter))
            : turnCall(session, strings, settings, pocketName)
    ].filter((part) => part !== undefined);
    return [parts.join(". "), verdict.foul ? "foul" : "plain"];
};
/* ------------------------------------------------------------
   Scoreboard
------------------------------------------------------------ */
const ballsOf = (group) => group === "solids" ? SOLIDS : group === "stripes" ? STRIPES : [];
const PIPS = 10;
export const openScoreboard = (store, strings, onMute, settings, pocketName) => {
    const gauge = need(document, ".gauge");
    const gaugeValue = need(gauge, ".gauge__value");
    const pips = range(PIPS).map((order) => {
        const pip = document.createElement("span");
        pip.className = "gauge__pip";
        pip.style.setProperty("--order", String(order));
        return pip;
    });
    need(gauge, ".gauge__pips").replaceChildren(...pips);
    const light = (level) => pips.forEach((pip, order) => {
        pip.dataset.lit = String(order < Math.round(level * PIPS));
    });
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const seen = {
        phase: store.session().phase,
        holding: "none",
        fade: 0,
        level: undefined
    };
    const levelOf = (power) => {
        const { minSpeed, maxSpeed, curve } = config.shot;
        return (minSpeed + (maxSpeed - minSpeed) * power ** curve) / maxSpeed;
    };
    const paint = (level) => {
        const percent = Math.round(level * 100);
        light(Math.max(level, 1 / PIPS));
        gauge.setAttribute("aria-label", strings.controls.power(percent));
        gaugeValue.textContent = String(percent);
    };
    const showPower = (power) => {
        window.clearTimeout(seen.fade);
        seen.level = -1;
        light(0);
        void gauge.offsetWidth;
        gauge.dataset.state = "shown";
        paint(levelOf(power));
        seen.fade = window.setTimeout(() => {
            seen.fade = 0;
            gauge.dataset.state = "idle";
            light(0);
        }, config.shot.gaugeHold);
    };
    const aimPower = (power) => {
        if (power === undefined) {
            if (seen.fade !== 0 || seen.level === undefined)
                return;
            seen.level = undefined;
            gauge.dataset.state = "idle";
            light(0);
            gaugeValue.textContent = "";
            return;
        }
        const level = levelOf(power);
        const rounded = Math.round(level * PIPS);
        if (seen.level === rounded)
            return;
        seen.level = rounded;
        window.clearTimeout(seen.fade);
        seen.fade = 0;
        gauge.dataset.state = "shown";
        paint(level);
    };
    const scoreboard = need(document, ".marquee");
    const rail = need(scoreboard, ".keys");
    const call = need(document, ".call");
    const chip = need(document, "#ball-chip");
    const hint = need(scoreboard, ".stand__hint");
    const view = need(rail, ".key--view");
    const viewLabel = need(view, ".key__label");
    const rerack = need(rail, ".key--rack");
    const sound = need(rail, ".key--sound");
    openSettingsSheet(settings, strings, need(rail, ".key--settings"));
    const label = (button, text) => {
        button.setAttribute("aria-label", text);
        button.title = text;
    };
    const seats = [0, 1].map((seat) => {
        const panel = need(scoreboard, `.seat[data-seat="${seat}"]`);
        return {
            seat,
            panel,
            name: need(panel, ".seat__name"),
            group: need(panel, ".seat__group"),
            balls: need(panel, ".seat__balls")
        };
    });
    label(rerack, strings.controls.rack);
    label(sound, strings.controls.soundOn);
    rail.setAttribute("aria-label", strings.controls.group);
    viewLabel.textContent = strings.controls.done;
    scoreboard.hidden = false;
    view.addEventListener("click", () => store.switchView());
    rerack.addEventListener("click", () => store.rerack());
    sound.addEventListener("click", () => {
        const muted = sound.getAttribute("aria-pressed") === "true";
        sound.setAttribute("aria-pressed", String(!muted));
        label(sound, muted ? strings.controls.soundOff : strings.controls.soundOn);
        onMute(muted);
    });
    const render = () => {
        const session = store.session();
        const { game, phase } = session;
        const current = settings.current();
        const [text, tone] = callFor(session, strings, current, pocketName);
        call.textContent = text;
        call.dataset.tone = tone;
        seats.forEach(({ seat, panel, name, group, balls }) => {
            const mine = game.groups[seat];
            const left = ballsOf(mine).filter((id) => !game.down.includes(id));
            panel.dataset.turn = String(game.shooter === seat && phase !== "over");
            name.textContent = seatName(seat, strings, current);
            group.textContent = strings.groups[mine];
            balls.setAttribute("aria-label", strings.ballsLeft(seatName(seat, strings, current), left.length));
            balls.replaceChildren(...ballsOf(mine).map((id) => {
                const item = chip.content.cloneNode(true)
                    .firstElementChild;
                need(item, ".chip__no").textContent = id;
                item.style.setProperty("--chip-colour", colourOf(id));
                item.dataset.striped = String(isStriped(id));
                item.dataset.down = String(game.down.includes(id));
                return item;
            }));
        });
        const marking = session.marking !== undefined && phase === "aiming";
        view.dataset.state = marking ? "strike" : session.view;
        label(view, marking
            ? strings.controls.done
            : session.view === "overhead"
                ? strings.controls.behindCue
                : strings.controls.overhead);
        const shotTaken = seen.phase === "aiming" && (phase === "rolling" || phase === "stroking");
        seen.phase = phase;
        if (shotTaken)
            showPower(session.power);
        const blocked = phase === "aiming" && !marking && store.reach().blocked;
        const rival = config.opponent.enabled &&
            phase === "aiming" &&
            game.winner === undefined &&
            game.shooter === config.opponent.seat;
        const placing = phase === "aiming" &&
            game.inHand !== "none" &&
            !marking &&
            !rival;
        hint.dataset.tone = rival ? "thinking" : blocked ? "blocked" : "plain";
        hint.textContent = rival
            ? strings.controls.thinking(seatName(game.shooter, strings, current))
            : placing
            ? strings.controls.inHand
            : blocked
            ? strings.controls.blocked
            : marking
                ? coarse
                    ? strings.controls.strikeTouch
                    : strings.controls.strikeMouse
                : seen.holding === "wheel"
                    ? strings.controls.heldWheel
                    : seen.holding === "swipe"
                        ? strings.controls.heldSwipe
                        : coarse
                            ? strings.controls.hintTouch
                            : strings.controls.hint;
        hint.hidden = rival || placing
            ? false
            : phase !== "aiming" ||
                (!blocked && !marking && seen.holding === "none" && !game.breaking);
    };
    store.subscribe(render);
    settings.subscribe(render);
    render();
    return {
        hold: (holding) => {
            seen.holding = holding;
            render();
        },
        aim: aimPower
    };
};
