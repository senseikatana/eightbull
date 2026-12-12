/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Entry point: lights the room, builds the table, opens the game, wires pointer and keyboard input to the session, and sends every error to the chalkboard.
import "@pixi/3d";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { openSound } from "/game/app/audio.2f17603fcbff7340e1ce.js";
import { CUE, needsCall } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
import { clamp, seeded } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { es } from "/game/app/locales/es.eightbull.js";
import { ca } from "/game/app/locales/ca.eightbull.js";
import { en } from "/game/app/locales/en.3c0b7a3f7b8553a25f6c.js";
import { poolBall } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { openShotRunner } from "/game/app/physics/runner.e7a79a8b5ea199c55054.js";
import { buildTable, sevenFoot } from "/game/app/physics/table.9cbe3dcf6fe4c165f0ec.js";
import { createBalls } from "/game/app/scene/balls.d34824311d75702c506e.js";
import { createCue } from "/game/app/scene/cue.e3c19d672ca151675530.js";
import { createStage, lightStage } from "/game/app/scene/stage.92bfa33fdacc8eaf5950.js";
import { createPlacement } from "/game/app/scene/placement.2b743b2add8a64b2caef.js";
import { createCalled, pocketWhere } from "/game/app/scene/called.089e70924e3e851edab5.js";
import { createEffects } from "/game/app/scene/effects.072e9489f670a0931d29.js";
import { paintEnvironment } from "/game/app/scene/environment.86d03699ff0913f857b3.js";
import { buildHall } from "/game/app/scene/hall.8d6a82a0ed265f818157.js";
import { buildTableScene } from "/game/app/scene/table.c3d7883905851fa373e0.js";
import { keepSaved, readSave } from "/game/app/save.aa4dbb61d809c768354f.js";
import { openSettings } from "/game/app/settings.65e9856fe1adbbdeb72b.js";
import { openStore } from "/game/app/state.87c146a7a3a7076f321d.js";
import { openOpponent } from "/game/app/opponent.2ccabcd3c99ea8e6d435.js";
import { openHall, openScoreboard } from "/game/app/views.57530dc41479ca50ed6e.js";
/* ------------------------------------------------------------
   Errors
------------------------------------------------------------ */
const strings = (() => {
    const supported = ["es", "en", "ca"];
    try {
        const stored = window.localStorage.getItem("i18n.language");
        if (stored && supported.includes(stored)) {
            return stored === "en" ? en : stored === "ca" ? ca : es;
        }
    } catch {
        // Sin almacenamiento: se usa el idioma del navegador.
    }
    const browser = (navigator.language || "es").slice(0, 2).toLowerCase();
    return browser === "en" ? en : browser === "ca" ? ca : es;
})();
const hall = openHall();
const messageOf = (problem) => problem instanceof Error ? problem.message : String(problem);
export const reportError = (problem) => {
    hall.fail(`${strings.failure.prefix} ${messageOf(problem)}`);
};
/* ------------------------------------------------------------
   Input
------------------------------------------------------------ */
const cueSpot = (store) => {
    const [x, y] = store.session().balls[CUE].kinematics.position;
    return { x, y };
};
const wireInput = (stage, store, table, board, settings) => {
    const { canvas } = stage.app;
    const { shot, camera, aim } = config;
    const drag = {
        kind: "none",
        lastX: 0,
        lastY: 0
    };
    const pointing = { pocket: undefined };
    const pocketNear = (spot) => spot
        ? table.pockets.find(({ x, y, radius }) => Math.hypot(x - spot.x, y - spot.y) < radius * 1.7)?.id
        : undefined;
    const placing = {
        offset: { x: 0, y: 0 },
        blocked: undefined
    };
    const cursor = (kind) => {
        const holder = canvas.parentElement;
        if (holder && holder.style.cursor !== kind)
            holder.style.cursor = kind;
    };
    const inHand = () => {
        const { game, phase, marking } = store.session();
        return (game.inHand !== "none" && phase === "aiming" && marking === undefined);
    };
    const held = {
        on: false,
        sign: 0,
        lead: 0,
        raw: 0,
        deepest: 0,
        lastWheel: 0,
        quiet: false,
        samples: []
    };
    const shown = { draw: 0, at: 0 };
    const touches = new Map();
    const pinch = { spread: 0, x: 0, y: 0 };
    const stroke = {
        pull: 0,
        deepest: 0,
        turn: 0,
        downX: 0,
        downY: 0,
        alongX: 0,
        alongY: 1,
        scale: 1,
        armed: false,
        touch: false,
        called: false,
        samples: []
    };
    const key = { since: 0 };
    const press = { x: 0, y: 0 };
    const shooting = () => drag.kind === "stroke" || drag.kind === "swipe" || held.on || key.since > 0;
    const viewNow = () => shooting() && settings.current().assists.shootingView
        ? "behind"
        : store.session().view;
    const ballOnScreen = () => {
        const from = cueSpot(store);
        const centre = stage.screenOf(stage.place(from.x, from.y, poolBall.radius));
        const top = stage.screenOf(stage.place(from.x, from.y, poolBall.radius * 2));
        return centre && top
            ? { ...centre, radius: Math.hypot(top.x - centre.x, top.y - centre.y) }
            : undefined;
    };
    const onBall = (event, slack) => {
        const ball = ballOnScreen();
        return (ball !== undefined &&
            Math.hypot(event.clientX - ball.x, event.clientY - ball.y) <
                Math.max(ball.radius * shot.ballReach, slack));
    };
    const chalkAt = (event) => {
        const ball = ballOnScreen();
        const facing = store.session().marking;
        if (!ball || facing === undefined)
            return;
        const { back, up, aim: level } = camera.strike;
        const tilt = Math.atan2(up - level, back);
        const across = (event.clientX - ball.x) / ball.radius;
        const lift = -(event.clientY - ball.y) / ball.radius;
        const near = Math.sqrt(Math.max(0, 1 - across ** 2 - lift ** 2));
        store.aimAt(facing);
        store.setTip({
            side: -across,
            height: lift * Math.cos(tilt) + near * Math.sin(tilt)
        });
    };
    const headingTo = (spot) => {
        const from = cueSpot(store);
        return Math.atan2(spot.y - from.y, spot.x - from.x);
    };
    const stickOnScreen = () => {
        const from = cueSpot(store);
        const heading = store.session().heading;
        const { lean } = store.reach();
        const at = (back) => stage.screenOf(stage.place(from.x - Math.cos(heading) * Math.cos(lean) * back, from.y - Math.sin(heading) * Math.cos(lean) * back, poolBall.radius + Math.sin(lean) * back));
        const tip = at(poolBall.radius);
        const end = shot.grabLengths
            .map((length) => ({ length, point: at(poolBall.radius + length) }))
            .find(({ point }) => point !== undefined);
        if (!tip || !end?.point)
            return undefined;
        const [runX, runY] = [end.point.x - tip.x, end.point.y - tip.y];
        const size = Math.hypot(runX, runY);
        return size < shot.grabShortest
            ? { tip, alongX: 0, alongY: 1, scale: shot.grabFallback }
            : {
                tip,
                alongX: runX / size,
                alongY: runY / size,
                scale: size / end.length
            };
    };
    const gripAt = (event) => {
        const stick = stickOnScreen();
        if (!stick)
            return undefined;
        const [dx, dy] = [event.clientX - stick.tip.x, event.clientY - stick.tip.y];
        const along = dx * stick.alongX + dy * stick.alongY;
        const across = Math.abs(dx * stick.alongY - dy * stick.alongX);
        const reach = event.pointerType === "touch" ? shot.grabTouch : shot.grabMouse;
        return along > -reach * 0.4 &&
            along < config.cue.length * stick.scale + reach &&
            across < reach
            ? stick
            : undefined;
    };
    const onCloth = ({ x, y }) => x >= 0 && x <= table.width && y >= 0 && y <= table.length;
    const slopeOf = (push, span = 0) => {
        if (push.length < 2)
            return 0;
        if (push[push.length - 1].time - push[0].time < span)
            return 0;
        const meanTime = push.reduce((sum, { time }) => sum + time, 0) / push.length;
        const meanAlong = push.reduce((sum, { along }) => sum + along, 0) / push.length;
        const spread = push.reduce((sum, { time }) => sum + (time - meanTime) ** 2, 0);
        return spread === 0
            ? 0
            : push.reduce((sum, { time, along }) => sum + (time - meanTime) * (along - meanAlong), 0) / spread;
    };
    const handSpeed = (measure) => {
        const samples = measure === "wheel" ? held.samples : stroke.samples;
        if (samples.length === 0)
            return 0;
        const turned = samples.reduce((deepest, sample) => sample.along >= deepest.along ? sample : deepest);
        const forward = samples.filter(({ time }) => time >= turned.time);
        const last = forward[forward.length - 1];
        const reach = measure === "wheel" ? shot.wheelWindow : shot.sampleWindow;
        const ending = (end) => forward.filter(({ time }) => time <= end.time && end.time - time <= reach);
        const recent = ending(last);
        const slope = measure === "swipe"
            ? Math.min(0, ...forward.map((end) => slopeOf(ending(end), shot.swipeSpan)))
            : slopeOf(recent.length > 1 ? recent : forward.slice(-2));
        const hand = Math.max(0, -slope * 1000) /
            Math.min(window.innerWidth, window.innerHeight);
        const drawn = (measure === "wheel" ? held.deepest : stroke.deepest) / shot.pullBack;
        const [gain, draw] = measure === "swipe"
            ? [shot.swipeGain, 1]
            : [
                measure === "wheel" ? shot.wheelGain : 1,
                shot.shortDraw + (1 - shot.shortDraw) * drawn
            ];
        const asked = (hand * gain) ** shot.handCurve * shot.handGain * draw;
        return shot.maxSpeed * Math.tanh(asked / shot.maxSpeed);
    };
    const rest = () => {
        if (drag.kind === "place" || drag.kind === "ball")
            cursor("");
        placing.blocked = undefined;
        drag.kind = "none";
        stroke.pull = 0;
        stroke.deepest = 0;
        stroke.armed = false;
        stroke.samples = [];
    };
    const hold = (on, how = "wheel") => {
        const raw = shot.heldDraw / shot.wheelDraw;
        Object.assign(held, {
            on,
            sign: 0,
            lead: 0,
            raw,
            deepest: shot.heldDraw,
            samples: [{ time: performance.now(), along: raw }]
        });
        board.hold(on ? how : "none");
    };
    const wheelStroke = (event) => {
        const unit = event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
                ? window.innerHeight
                : 1;
        const moved = event.deltaY * unit;
        if (held.sign === 0) {
            held.lead += moved;
            if (Math.abs(held.lead) < shot.wheelLead)
                return;
            held.sign = Math.sign(held.lead);
        }
        const delta = (held.lead || moved) * held.sign;
        held.lead = 0;
        held.raw = Math.min(held.raw + delta, shot.pullBack / shot.wheelDraw);
        if (held.raw <= 0 && !store.ready())
            held.raw = 1;
        held.samples = [
            ...held.samples,
            { time: event.timeStamp, along: held.raw }
        ].slice(-shot.sampleKeep);
        held.deepest = Math.max(held.deepest, held.raw * shot.wheelDraw);
        if (held.raw > 0)
            return;
        const speed = handSpeed("wheel");
        held.quiet = true;
        hold(false);
        store.strike(speed);
    };
    const turnAim = (pixels) => store.aimAt(store.session().heading - pixels * aim.turnPerPixel);
    const gesture = () => {
        const [first, second] = [...touches.values()];
        return {
            spread: Math.hypot(second.x - first.x, second.y - first.y),
            x: (first.x + second.x) / 2,
            y: (first.y + second.y) / 2
        };
    };
    canvas.addEventListener("pointerdown", (event) => {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        canvas.setPointerCapture(event.pointerId);
        canvas.focus();
        if (touches.size === 2) {
            rest();
            Object.assign(pinch, gesture());
            return;
        }
        if (touches.size > 2)
            return;
        const { game, phase, marking } = store.session();
        const view = viewNow();
        press.x = event.clientX;
        press.y = event.clientY;
        const spot = stage.spotAt(event.clientX, event.clientY);
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        if (phase !== "aiming") {
            drag.kind = "orbit";
            return;
        }
        const calledBefore = store.session().calledPocket;
        if (spot)
            store.callPocket(spot);
        const touch = event.pointerType === "touch";
        if (marking !== undefined) {
            drag.kind = "mark";
            return;
        }
        const grip = gripAt(event);
        if (onBall(event, touch ? shot.ballTouch : shot.ballMouse)) {
            drag.kind = "ball";
            const from = cueSpot(store);
            placing.offset = spot
                ? { x: from.x - spot.x, y: from.y - spot.y }
                : { x: 0, y: 0 };
            if (inHand())
                cursor("grabbing");
        }
        else if (held.on && touch) {
            const stick = stickOnScreen();
            drag.kind = "swipe";
            Object.assign(stroke, {
                downX: event.clientX,
                downY: event.clientY,
                alongX: stick?.alongX ?? 0,
                alongY: stick?.alongY ?? 1,
                scale: stick?.scale ?? shot.grabFallback,
                pull: shot.heldDraw,
                called: store.session().calledPocket !== calledBefore
            });
            stroke.samples = [{ time: event.timeStamp, along: 0 }];
        }
        else if (grip) {
            drag.kind = "grip";
            stroke.turn = spot ? store.session().heading - headingTo(spot) : 0;
            Object.assign(stroke, {
                downX: event.clientX,
                downY: event.clientY,
                alongX: grip.alongX,
                alongY: grip.alongY,
                scale: grip.scale,
                touch
            });
            stroke.samples = [{ time: event.timeStamp, along: 0 }];
        }
        else if (spot && (onCloth(spot) || view === "behind")) {
            drag.kind = "aim";
            if (view === "overhead")
                store.aimAt(headingTo(spot));
        }
        else {
            drag.kind = "orbit";
        }
    });
    canvas.addEventListener("pointermove", (event) => {
        if (!touches.has(event.pointerId)) {
            if (event.pointerType === "mouse") {
                const session = store.session();
                pointing.pocket =
                    session.phase === "aiming" && session.marking === undefined
                        ? pocketNear(stage.spotAt(event.clientX, event.clientY))
                        : undefined;
                const callable = pointing.pocket !== undefined && store.callDue();
                cursor(inHand() && onBall(event, shot.ballMouse)
                    ? "grab"
                    : callable
                        ? "pointer"
                        : "");
            }
            return;
        }
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.size === 2) {
            const next = gesture();
            const facing = store.session().marking;
            if (facing !== undefined) {
                store.face(facing + (next.x - pinch.x) * camera.strike.turnPerPixel);
            }
            else if (viewNow() === "overhead") {
                stage.orbitBy((next.x - pinch.x) * camera.turnPerPixel, (next.y - pinch.y) * camera.liftPerPixel);
                stage.zoomBy(pinch.spread / Math.max(1, next.spread));
            }
            else {
                turnAim(next.x - pinch.x);
            }
            Object.assign(pinch, next);
            return;
        }
        const [dx, dy] = [event.clientX - drag.lastX, event.clientY - drag.lastY];
        const spot = stage.spotAt(event.clientX, event.clientY);
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        const pressed = Math.hypot(event.clientX - press.x, event.clientY - press.y);
        if (drag.kind === "mark" && pressed >= shot.gripSlack)
            drag.kind = "turn";
        if (drag.kind === "ball" && pressed >= shot.gripSlack) {
            drag.kind = store.session().game.inHand === "none" ? "aim" : "place";
        }
        if (drag.kind === "turn") {
            const facing = store.session().marking;
            if (facing !== undefined) {
                store.face(facing + dx * camera.strike.turnPerPixel);
            }
        }
        else if (drag.kind === "orbit") {
            if (viewNow() === "overhead") {
                stage.orbitBy(dx * camera.turnPerPixel, dy * camera.liftPerPixel);
            }
            else {
                turnAim(dx);
            }
        }
        else if (drag.kind === "place") {
            if (spot) {
                const { at, placed } = store.placeCue({
                    x: spot.x + placing.offset.x,
                    y: spot.y + placing.offset.y
                });
                placing.blocked = placed ? undefined : at;
                cursor(placed ? "grabbing" : "not-allowed");
            }
        }
        else if (drag.kind === "aim") {
            if (viewNow() !== "overhead")
                turnAim(dx);
            else if (spot)
                store.aimAt(headingTo(spot));
        }
        else if (drag.kind === "grip") {
            const [movedX, movedY] = [
                event.clientX - stroke.downX,
                event.clientY - stroke.downY
            ];
            if (Math.hypot(movedX, movedY) < shot.gripSlack)
                return;
            const along = Math.abs(movedX * stroke.alongX + movedY * stroke.alongY);
            const across = Math.abs(movedX * stroke.alongY - movedY * stroke.alongX);
            drag.kind =
                stroke.touch || across > along * shot.swingBias ? "swing" : "stroke";
            if (drag.kind === "stroke")
                hold(false);
        }
        else if (drag.kind === "swing") {
            if (viewNow() !== "overhead")
                turnAim(dx);
            else if (spot)
                store.aimAt(headingTo(spot) + stroke.turn);
        }
        else if (drag.kind === "stroke" || drag.kind === "swipe") {
            const alongOf = (move) => (move.clientX - stroke.downX) * stroke.alongX +
                (move.clientY - stroke.downY) * stroke.alongY;
            const moves = event.getCoalescedEvents?.() ?? [];
            stroke.samples = [
                ...stroke.samples,
                ...(moves.length > 0 ? moves : [event]).map((move) => ({
                    time: move.timeStamp,
                    along: alongOf(move)
                }))
            ].slice(-shot.sampleKeep);
            if (drag.kind === "swipe") {
                stroke.pull = clamp(shot.heldDraw + alongOf(event) / stroke.scale, 0.004, shot.pullBack);
                return;
            }
            stroke.pull = clamp(alongOf(event) / stroke.scale, 0, shot.pullBack);
            stroke.deepest = Math.max(stroke.deepest, stroke.pull);
            stroke.armed ||= stroke.pull > shot.armAt;
            if (stroke.armed && stroke.pull <= 0.002) {
                const speed = handSpeed("drag");
                rest();
                store.strike(speed);
            }
        }
    });
    const release = (event) => {
        touches.delete(event.pointerId);
        const moved = Math.hypot(event.clientX - stroke.downX, event.clientY - stroke.downY);
        if (drag.kind === "stroke" && stroke.armed) {
            const speed = handSpeed("drag");
            rest();
            if (speed > shot.flick)
                store.strike(speed);
            return;
        }
        const lifted = event.type === "pointerup";
        if (drag.kind === "ball" && lifted) {
            hold(false);
            store.face(store.session().heading);
        }
        else if (drag.kind === "mark" && lifted) {
            if (onBall(event, 0))
                chalkAt(event);
            else
                store.face(undefined);
        }
        else if (drag.kind === "grip" && lifted) {
            hold(!held.on, stroke.touch ? "swipe" : "wheel");
        }
        else if (drag.kind === "swipe" && moved < shot.gripSlack) {
            if (!stroke.called)
                hold(false);
        }
        else if (drag.kind === "swipe" && store.ready()) {
            const speed = handSpeed("swipe");
            if (speed > shot.flick) {
                hold(false);
                store.strike(speed);
            }
        }
        rest();
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("wheel", (event) => {
        const gap = event.timeStamp - held.lastWheel;
        held.lastWheel = event.timeStamp;
        if (held.quiet && gap < shot.wheelQuiet)
            return;
        held.quiet = false;
        if (store.session().marking !== undefined)
            return;
        if (held.on && store.session().phase === "aiming") {
            wheelStroke(event);
            return;
        }
        if (viewNow() === "overhead") {
            stage.zoomBy(Math.exp(event.deltaY * camera.wheelZoom));
        }
        else {
            store.aimAt(store.session().heading - event.deltaY * aim.wheelTurn);
        }
    }, { passive: true });
    const turns = { ArrowLeft: 1, ArrowRight: -1 };
    const keyAim = { dir: 0, since: 0, shift: false };
    const keyMove = { x: 0, y: 0, fine: false, since: 0 };
    const strokes = [" ", "Enter"];
    const nudges = {
        ArrowLeft: [1, 0],
        ArrowRight: [-1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1]
    };
    window.addEventListener("keydown", (event) => {
        const { marking, tip, heading, game } = store.session();
        if (event.key === "Escape") {
            key.since = 0;
            rest();
            hold(false);
            store.face(undefined);
            return;
        }
        if (event.key.toLowerCase() === "t") {
            hold(false);
            store.face(marking === undefined ? heading : undefined);
            return;
        }
        if (strokes.includes(event.key)) {
            event.preventDefault();
            if (!event.repeat && store.ready())
                key.since = performance.now();
            return;
        }
        if (event.key.toLowerCase() === "p") {
            const { calledPocket, game } = store.session();
            if (needsCall(game, settings.current().rules)) {
                const index = table.pockets.findIndex(({ id }) => id === calledPocket);
                const next = table.pockets[(index + 1) % table.pockets.length];
                store.callPocket(next);
                event.preventDefault();
            }
        }
        if (event.ctrlKey && marking === undefined && game.inHand !== "none") {
            const dir = nudges[event.key];
            if (dir) {
                keyMove.x = dir[0];
                keyMove.y = dir[1];
                keyMove.fine = event.shiftKey;
                keyMove.since = 0;
                event.preventDefault();
                return;
            }
        }
        if (marking !== undefined) {
            const nudge = nudges[event.key];
            if (event.key.toLowerCase() === "c") {
                store.aimAt(marking);
                store.setTip({ side: 0, height: 0 });
            }
            if (nudge) {
                const step = event.shiftKey ? shot.fineTipStep : shot.tipStep;
                store.aimAt(marking);
                store.setTip({
                    side: tip.side + nudge[0] * step,
                    height: tip.height + nudge[1] * step
                });
            }
            if (nudge || event.key.toLowerCase() === "c")
                event.preventDefault();
            return;
        }
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            const step = event.shiftKey ? shot.liftStep / 4 : shot.liftStep;
            store.setLift(store.session().lift + (event.key === "ArrowUp" ? step : -step));
            event.preventDefault();
            return;
        }
        if (event.key.toLowerCase() === "v") {
            store.switchView();
            event.preventDefault();
            return;
        }
        const turn = turns[event.key];
        if (!turn)
            return;
        event.preventDefault();
        keyAim.shift = event.shiftKey;
        if (keyAim.dir === turn)
            return;
        keyAim.dir = turn;
        keyAim.since = 0;
        store.aimAt(store.session().heading +
            turn * (event.shiftKey ? aim.fineKeyTurn : aim.keyTurn));
    });
    const keyPull = () => key.since === 0
        ? 0
        : Math.min(shot.pullBack, ((performance.now() - key.since) / 1000) * shot.keyDraw);
    window.addEventListener("keyup", (event) => {
        keyAim.shift = event.shiftKey;
        if (nudges[event.key]) {
            keyMove.x = 0;
            keyMove.y = 0;
            keyMove.since = 0;
        }
        if (turns[event.key] === keyAim.dir)
            keyAim.dir = 0;
        if (!strokes.includes(event.key))
            return;
        event.preventDefault();
        if (key.since === 0)
            return;
        const pull = keyPull();
        key.since = 0;
        hold(false);
        store.setPower(pull / shot.pullBack);
        store.shoot();
    });
    const turnAimFrame = (seconds) => {
        const { phase, marking, heading } = store.session();
        if (keyAim.dir === 0 || phase !== "aiming" || marking !== undefined) {
            keyAim.since = 0;
            return;
        }
        keyAim.since += seconds;
        const rate = (keyAim.shift ? aim.fineKeyRate : aim.keyRate) * Math.min(1, keyAim.since / aim.keyRamp);
        store.aimAt(heading + keyAim.dir * rate * seconds);
    };
    const turnMove = (seconds) => {
        const session = store.session();
        if (keyMove.x === 0 && keyMove.y === 0) {
            keyMove.since = 0;
            return;
        }
        if (session.phase !== "aiming" || session.game.inHand === "none" || session.marking !== undefined) {
            keyMove.since = 0;
            return;
        }
        keyMove.since += seconds;
        const { keyRate, keyRamp, keyFine } = config.placement;
        const rate = keyRate * (keyMove.fine ? keyFine : 1) * Math.min(1, keyMove.since / keyRamp);
        const [x, y] = session.balls[CUE].kinematics.position;
        store.placeCue({
            x: x + keyMove.x * rate * seconds,
            y: y + keyMove.y * rate * seconds
        });
    };
    window.addEventListener("blur", () => {
        keyAim.dir = 0;
        keyMove.x = 0;
        keyMove.y = 0;
        keyMove.since = 0;
    });
    canvas.addEventListener("pointerleave", () => {
        pointing.pocket = undefined;
    });
    return {
        shooting,
        turn: turnAimFrame,
        move: turnMove,
        hoveredPocket: () => pointing.pocket,
        placing: () => ({
            dragging: drag.kind === "place",
            blocked: placing.blocked
        }),
        power: () => {
            if (key.since > 0)
                return keyPull() / shot.pullBack;
            if (held.on)
                return held.deepest / shot.pullBack;
            if (drag.kind === "grip" || drag.kind === "swipe")
                return stroke.deepest / shot.pullBack;
            return undefined;
        },
        draw: (session, seconds) => {
            const step = Math.min(1, (seconds - shown.at) * shot.heldEase);
            shown.at = seconds;
            if (session.phase === "stroking") {
                const through = (session.clock / shot.strokeTime) ** 3;
                return session.power * shot.pullBack * (1 - through);
            }
            if (drag.kind === "stroke" || drag.kind === "swipe" || key.since > 0) {
                shown.draw = key.since > 0 ? keyPull() : stroke.pull;
                return shown.draw;
            }
            const [base, swing, pace] = shot.feather;
            const target = held.on
                ? Math.max(0.004, held.raw * shot.wheelDraw)
                : base + swing * Math.sin(seconds * pace);
            shown.draw += (target - shown.draw) * step;
            return shown.draw;
        }
    };
};
/* ------------------------------------------------------------
   Startup
------------------------------------------------------------ */
const open = async () => {
    document.title = strings.title;
    hall.announce(strings.status.lighting);
    const table = buildTable(sevenFoot);
    const stage = await createStage(hall.mount, table, strings.canvasLabel).catch((problem) => {
        throw new Error(`${strings.failure.noGraphics} ${messageOf(problem)}`);
    });
    const light = paintEnvironment();
    hall.announce(strings.status.racking);
    await document.fonts.load('700 48px "Barlow Condensed"');
    const potted = (new URLSearchParams(window.location.search).get("pot") ?? "")
        .split(",")
        .filter((id) => id !== "");
    const settings = openSettings();
    const params = new URLSearchParams(window.location.search);
    const p1 = (params.get("p1") ?? "").trim().slice(0, 16);
    const p2 = (params.get("p2") ?? "").trim().slice(0, 16);
    if (p1 || p2) {
        settings.change({ names: [p1, p2] });
    }
    const store = openStore(table, seeded(Date.now() % 100_000), () => settings.current().rules, openShotRunner(), potted, potted.length > 0 ? undefined : readSave());
    globalThis.__eightbullGame = {
        session: () => store.session(),
        subscribe: (listener) => store.subscribe(() => listener(store.session())),
        rerack: () => store.rerack()
    };
    let eightbullLastWinner;
    store.subscribe(() => {
        const current = store.session();
        const winner = current?.game?.winner;
        if (current.phase !== "over") {
            eightbullLastWinner = undefined;
            return;
        }
        if (winner !== undefined && winner !== eightbullLastWinner) {
            eightbullLastWinner = winner;
            const names = settings.current().names;
            window.parent?.postMessage({
                type: "eightbull:game-over",
                winner,
                winnerName: names[winner] || (winner === 0 ? "Jugador 1" : "Jugador 2"),
                names,
                at: Date.now()
            }, "*");
        }
    });
    if (potted.length === 0)
        keepSaved(store);
    const cue = createCue(stage, poolBall);
    const placement = createPlacement(stage, poolBall, table);
    const scene = buildTableScene(stage, table, sevenFoot);
    const balls = createBalls(stage, poolBall, scene.nets);
    const room = buildHall(scene.room, scene.extent);
    const called = createCalled(stage, table, scene.extent, room.chalk);
    const effects = createEffects(stage);
    lightStage(stage, light, effects.passes);
    const sound = openSound();
    const namePocket = (id) => {
        const where = pocketWhere(stage, table, scene.extent, id);
        if (!where)
            return strings.pockets.unnamed;
        const words = strings.pockets;
        const word = (part) => part === "far"
            ? words.far
            : part === "near"
                ? words.near
                : part === "left"
                    ? words.left
                    : part === "right"
                        ? words.right
                        : undefined;
        if (where.kind === "corner") {
            const place = [word(where.depth), word(where.side)]
                .filter((part) => part !== undefined)
                .join(" ");
            return words.corner(place);
        }
        return words.side(word(where.side) ?? word(where.depth) ?? "");
    };
    const board = openScoreboard(store, strings, sound.mute, settings, namePocket);
    store.onImpact(sound.play);
    ["pointerdown", "keydown"].forEach((kind) => window.addEventListener(kind, sound.wake, { once: true }));
    const input = wireInput(stage, store, table, board, settings);
    const opponent = openOpponent(store, table, settings);
    const warming = { frames: config.lamp.warmFrames };
    stage.onFrame((delta) => {
        effects.develop(performance.now() / 1000);
        warming.frames = Math.max(0, warming.frames - 1);
        room.showFixtures(warming.frames > 0 ||
            stage.view.camera.position.y <
                config.lamp.height + config.lamp.hideAbove);
        store.tick(delta);
        input.turn(delta);
        input.move(delta);
        opponent(delta);
        const session = store.session();
        const aiming = session.phase === "aiming";
        const stroking = session.phase === "stroking";
        const { assists } = settings.current();
        const seconds = performance.now() / 1000;
        const drawing = aiming || stroking ? input.draw(session, seconds) : 0;
        balls.show(store.showing(), session.phase === "rolling" ? delta : 0, aiming ? { heading: session.heading, tip: session.tip } : undefined);
        cue.show(aiming || stroking
            ? {
                cueBall: cueSpot(store),
                heading: session.heading,
                draw: drawing,
                tip: session.tip,
                marking: session.marking !== undefined,
                preview: stroking || assists.aimGuide === "off"
                    ? undefined
                    : store.preview(),
                guide: assists.aimGuide,
                lean: store.reach().lean
            }
            : undefined);
        board.aim(aiming ? input.power() : undefined);
        called.show({
            due: aiming && store.callDue(),
            hovered: input.hoveredPocket(),
            called: session.calledPocket
        });
        placement.show(assists.placementGuides &&
            aiming &&
            session.marking === undefined &&
            !input.shooting()
            ? {
                inHand: session.game.inHand,
                cueBall: cueSpot(store),
                ...input.placing()
            }
            : undefined);
        stage.look(session.marking !== undefined
            ? "strike"
            : assists.shootingView && (stroking || (aiming && input.shooting()))
                ? "behind"
                : aiming
                    ? session.view
                    : "overhead", cueSpot(store), session.marking ?? session.heading);
    });
    stage.app.ticker.addOnce(() => requestAnimationFrame(hall.lightsUp));
    window.addEventListener("error", (event) => reportError(event.error ?? event.message));
    window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
    window.parent?.postMessage({ type: "eightbull:game-ready", at: Date.now() }, "*");
};
open().catch(reportError);
