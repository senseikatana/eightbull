/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The automatic opponent. On its turn it places the cue ball, picks the easiest pocketed ball of its group using ghost-ball geometry and strikes with centre tip, through the same store actions a player uses.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { CUE, targetsFor } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
import { rackLayout } from "/game/app/game/rack.844148161a001738bf2b.js";
import { poolBall } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { clamp } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
const R = poolBall.radius;
const at = (state) => ({ x: state.kinematics.position[0], y: state.kinematics.position[1] });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const live = (balls) => Object.keys(balls).filter((id) => id !== CUE && balls[id].motion !== "pocketed");
const noise = (error) => (Math.random() * 2 - 1) * error;
const profileOf = (settings) => {
    const name = settings?.current?.().opponent;
    return config.opponent.levels[name] ?? config.opponent.levels.normal;
};
const onCloth = ({ x, y }, table) => x >= R && x <= table.width - R && y >= R && y <= table.length - R;
const distanceToSegment = (p, a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return gap(p, { x: a.x + dx * t, y: a.y + dy * t });
};
const pathClear = (from, to, balls, ignore) => live(balls).every((id) => id === ignore || distanceToSegment(at(balls[id]), from, to) >= 2 * R);
const plansFor = (balls, cue, targets, table, minCut) => {
    const plans = [];
    targets.forEach((id) => {
        const ball = at(balls[id]);
        table.pockets.forEach((pocket) => {
            const toPocket = gap(ball, pocket);
            if (toPocket < 1e-6)
                return;
            const dir = { x: (pocket.x - ball.x) / toPocket, y: (pocket.y - ball.y) / toPocket };
            const ghost = { x: ball.x - dir.x * 2 * R, y: ball.y - dir.y * 2 * R };
            const toGhost = gap(cue, ghost);
            if (toGhost < 1e-6 || !onCloth(ghost, table))
                return;
            const cut = ((ghost.x - cue.x) * dir.x + (ghost.y - cue.y) * dir.y) / toGhost;
            if (cut < minCut)
                return;
            if (!pathClear(ball, pocket, balls, id) || !pathClear(cue, ghost, balls, id))
                return;
            const travel = (toGhost + toPocket) / table.length;
            plans.push({
                heading: Math.atan2(ghost.y - cue.y, ghost.x - cue.x),
                power: clamp(config.opponent.basePower + config.opponent.travelPower * travel, config.opponent.minPower, config.opponent.maxPower),
                at: { x: pocket.x, y: pocket.y },
                score: cut - 0.3 * travel
            });
        });
    });
    return plans.sort((a, b) => b.score - a.score);
};
const targetsOf = (session) => targetsFor(session.game).filter((id) => session.balls[id].motion !== "pocketed");
const bestSpot = (session, table, minCut) => {
    const { balls } = session;
    const edge = R * 1.5;
    const far = session.game.inHand === "kitchen" ? table.length * rackLayout.headString : table.length - edge;
    let best;
    for (let x = edge; x <= table.width - edge; x += table.width / 12) {
        for (let y = edge; y <= far; y += table.length / 16) {
            const spot = { x, y };
            if (!live(balls).every((id) => gap(at(balls[id]), spot) >= 2 * R * 1.1))
                continue;
            const top = plansFor(balls, spot, targetsOf(session), table, minCut)[0];
            if (top && (!best || top.score > best.score))
                best = { spot, score: top.score };
        }
    }
    return best?.spot;
};
const breakPlan = (session) => {
    const cue = at(session.balls[CUE]);
    const front = live(session.balls).sort((a, b) => gap(at(session.balls[a]), cue) - gap(at(session.balls[b]), cue))[0];
    return {
        heading: Math.atan2(at(session.balls[front]).y - cue.y, at(session.balls[front]).x - cue.x),
        power: config.shot.breakPower,
        score: 0
    };
};
const shoot = (store, table, plan) => {
    store.callPocket(plan.at ?? table.pockets[0]);
    store.setPower(plan.power);
    store.shoot();
};
const choose = (store, table, settings) => {
    const profile = profileOf(settings);
    if (store.session().game.inHand !== "none") {
        const spot = bestSpot(store.session(), table, profile.minCut);
        if (spot)
            store.placeCue(spot);
    }
    const session = store.session();
    const targets = targetsOf(session);
    const options = session.game.breaking
        ? [breakPlan(session)]
        : plansFor(session.balls, at(session.balls[CUE]), targets, table, profile.minCut);
    const choices = options.slice(0, Math.max(1, profile.pick));
    const first = choices.length > 0
        ? choices[Math.floor(Math.random() * choices.length)]
        : undefined;
    const ordered = first === undefined
        ? []
        : [first, ...choices.filter((plan) => plan !== first), ...options.slice(profile.pick, 8)];
    for (const plan of ordered) {
        const heading = plan.heading + noise(profile.aimError);
        store.aimAt(heading);
        if (!store.reach().blocked) {
            return {
                heading,
                power: clamp(plan.power + noise(profile.powerError), config.opponent.minPower, config.opponent.maxPower),
                at: plan.at
            };
        }
    }
    const cue = at(session.balls[CUE]);
    const nearest = targets
        .map((id) => at(session.balls[id]))
        .sort((a, b) => gap(a, cue) - gap(b, cue))[0];
    if (!nearest)
        return undefined;
    const aim = Math.atan2(nearest.y - cue.y, nearest.x - cue.x);
    const power = clamp(0.3 + gap(nearest, cue) / table.length, 0.35, 0.7);
    for (const offset of [0, 0.12, -0.12, 0.24, -0.24]) {
        const heading = aim + offset + noise(profile.aimError);
        store.aimAt(heading);
        if (!store.reach().blocked) {
            return {
                heading,
                power: clamp(power + noise(profile.powerError), config.opponent.minPower, config.opponent.maxPower)
            };
        }
    }
    return undefined;
};
export const openOpponent = (store, table, settings) => {
    let waited = 0;
    let target = 0;
    let plan = null;
    return (seconds) => {
        const { phase, game } = store.session();
        if (!config.opponent.enabled || phase !== "aiming" || game.winner !== undefined || game.shooter !== config.opponent.seat) {
            waited = 0;
            target = 0;
            plan = null;
            return;
        }
        if (plan === null) {
            plan = { choice: store.automate(() => choose(store, table, settings)) };
            target = config.opponent.think + Math.random() * config.opponent.thinkJitter;
        }
        waited += seconds;
        if (waited < target)
            return;
        waited = 0;
        target = 0;
        const { choice } = plan;
        plan = null;
        if (choice !== undefined)
            store.automate(() => shoot(store, table, choice));
    };
};
