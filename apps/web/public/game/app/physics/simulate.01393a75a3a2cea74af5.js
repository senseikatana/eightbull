/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
import { collideBalls } from "/game/app/physics/ball-ball.6c28a169ed1e9de644e4.js";
import { collideCircularCushion, collideLinearCushion } from "/game/app/physics/cushion.26ba874bb2839f43c7ce.js";
import { ballBallTime, circularCushionTime, linearCushionTime, pocketTime } from "/game/app/physics/detect.e8f2fc824fd9ff5fb3ac.js";
import { evolve, rollTime, slideTime, spinTime } from "/game/app/physics/motion.211432d845583813b022.js";
import { dropInto, strikeBall } from "/game/app/physics/strike.2dd86ec458b85e88409e.js";
import { dot, subtract } from "/game/app/physics/vec.b6b15e464373997ad353.js";
const MAX_EVENTS = 5000;
/* ------------------------------------------------------------
   Ordering
------------------------------------------------------------ */
const energyOf = (state, ball) => {
    const { velocity, spin } = state.kinematics;
    return ((ball.mass * dot(velocity, velocity)) / 2 +
        (0.4 * ball.mass * ball.radius ** 2 * dot(spin, spin)) / 2);
};
const weightOf = (event, balls, ball, strike) => {
    if (event.kind === "strike")
        return [1, strike.speed ** 2];
    if (event.kind === "pocket" || event.kind === "transition") {
        return [2, energyOf(balls[event.ball], ball)];
    }
    if (event.kind === "ball") {
        const apart = subtract(balls[event.ball].kinematics.velocity, balls[event.other].kinematics.velocity);
        return [4, (ball.mass / 4) * dot(apart, apart)];
    }
    return [4, energyOf(balls[event.ball], ball)];
};
const earliest = (candidates) => candidates.reduce((best, candidate) => best === undefined || candidate.time < best.time ? candidate : best, undefined);
/* ------------------------------------------------------------
   Detection
------------------------------------------------------------ */
const transitionFor = (id, state, ball, now) => {
    if (state.motion === "sliding") {
        return {
            kind: "transition",
            ball: id,
            to: "rolling",
            time: now + slideTime(state.kinematics, ball)
        };
    }
    if (state.motion === "rolling") {
        const rolls = rollTime(state.kinematics, ball);
        return {
            kind: "transition",
            ball: id,
            to: spinTime(state.kinematics, ball) > rolls ? "spinning" : "stationary",
            time: now + rolls
        };
    }
    if (state.motion === "spinning") {
        return {
            kind: "transition",
            ball: id,
            to: "stationary",
            time: now + spinTime(state.kinematics, ball)
        };
    }
    return undefined;
};
const hasEnergy = (balls) => Object.values(balls).some((state) => state.motion === "sliding" ||
    state.motion === "rolling" ||
    state.motion === "spinning");
const ballEvents = (shot, id, state, now) => {
    const { table, ball } = shot;
    return {
        change: transitionFor(id, state, ball, now),
        cushion: earliest(table.linear.map((cushion) => ({
            kind: "cushion",
            ball: id,
            cushion: cushion.id,
            time: now + linearCushionTime(state, ball, cushion)
        }))),
        jaw: earliest(table.circular.map((jaw) => ({
            kind: "jaw",
            ball: id,
            jaw: jaw.id,
            time: now + circularCushionTime(state, ball, jaw)
        }))),
        pocket: earliest(table.pockets.map((pocket) => ({
            kind: "pocket",
            ball: id,
            pocket: pocket.id,
            time: now + pocketTime(state, ball, pocket)
        })))
    };
};
const contactOf = (shot, balls, [id, otherId], now) => ({
    kind: "ball",
    ball: id,
    other: otherId,
    time: now + ballBallTime(balls[id], balls[otherId], shot.ball)
});
const forecast = (shot, balls) => {
    const pairs = shot.order.flatMap((id, index) => shot.order.slice(index + 1).map((other) => [id, other]));
    return {
        perBall: new Map(shot.order.map((id) => [id, ballEvents(shot, id, balls[id], 0)])),
        pairs,
        contacts: pairs.map((pair) => contactOf(shot, balls, pair, 0))
    };
};
const refreshed = (shot, ahead, balls, touched, now) => {
    touched.forEach((id) => ahead.perBall.set(id, ballEvents(shot, id, balls[id], now)));
    ahead.pairs.forEach((pair, index) => {
        if (touched.includes(pair[0]) || touched.includes(pair[1])) {
            ahead.contacts[index] = contactOf(shot, balls, pair, now);
        }
    });
};
const touchedBy = (event) => event.kind === "ball" ? [event.ball, event.other] : [event.ball];
const flying = (shot, now) => shot.hop !== undefined && now < shot.hop.until;
const nextEvent = (shot, ahead, balls, now) => {
    const struck = now === 0 &&
        shot.strike.speed > 0 &&
        balls[shot.cueBall].motion !== "pocketed" &&
        !hasEnergy(balls)
        ? [{ kind: "strike", time: 0, ball: shot.cueBall }]
        : [];
    const airborne = flying(shot, now);
    const perBall = shot.order.map((id) => ahead.perBall.get(id));
    const pick = (key) => perBall.flatMap((events) => {
        const event = events?.[key];
        return event ? [event] : [];
    });
    const pockets = airborne
        ? pick("pocket").filter(({ ball }) => ball !== shot.cueBall)
        : pick("pocket");
    const contacts = airborne
        ? ahead.contacts.filter(({ ball, other }) => ball !== shot.cueBall && other !== shot.cueBall)
        : ahead.contacts;
    const landing = airborne
        ? [{ kind: "land", ball: shot.cueBall, time: shot.hop.until }]
        : [];
    const candidates = [
        struck,
        pick("change"),
        pick("cushion"),
        pick("jaw"),
        pockets,
        contacts,
        landing
    ].flatMap((group) => {
        const first = earliest(group);
        return first ? [first] : [];
    });
    const soonest = Math.min(...candidates.map((candidate) => candidate.time));
    if (!Number.isFinite(soonest))
        return undefined;
    return candidates
        .filter((candidate) => candidate.time === soonest)
        .map((candidate) => ({
        candidate,
        weight: weightOf(candidate, balls, shot.ball, shot.strike)
    }))
        .reduce((best, entry) => entry.weight[0] < best.weight[0] ||
        (entry.weight[0] === best.weight[0] && entry.weight[1] > best.weight[1])
        ? entry
        : best).candidate;
};
/* ------------------------------------------------------------
   Resolution
------------------------------------------------------------ */
const advanced = (balls, ball, time) => Object.fromEntries(Object.entries(balls).map(([id, state]) => [
    id,
    { motion: state.motion, kinematics: evolve(state, ball, time).kinematics }
]));
const settledInto = (state, motion) => {
    const { position, velocity, spin } = state.kinematics;
    if (motion === "spinning") {
        return {
            motion,
            kinematics: { position, velocity: [0, 0, 0], spin: [0, 0, spin[2]] }
        };
    }
    if (motion === "stationary") {
        return {
            motion,
            kinematics: { position, velocity: [0, 0, 0], spin: [0, 0, 0] }
        };
    }
    return { motion, kinematics: { position, velocity, spin } };
};
const resolved = (shot, balls, event) => {
    const { table, ball } = shot;
    const state = balls[event.ball];
    if (event.kind === "strike") {
        return {
            ...balls,
            [event.ball]: strikeBall(state, shot.strike, shot.cue, ball)
        };
    }
    if (event.kind === "transition") {
        return { ...balls, [event.ball]: settledInto(state, event.to) };
    }
    if (event.kind === "land") {
        return balls;
    }
    if (event.kind === "ball") {
        const [first, second] = collideBalls([state, balls[event.other]], ball);
        return { ...balls, [event.ball]: first, [event.other]: second };
    }
    if (event.kind === "cushion") {
        const cushion = table.linear.find(({ id }) => id === event.cushion);
        return cushion
            ? { ...balls, [event.ball]: collideLinearCushion(state, cushion, ball) }
            : balls;
    }
    if (event.kind === "jaw") {
        const jaw = table.circular.find(({ id }) => id === event.jaw);
        return jaw
            ? { ...balls, [event.ball]: collideCircularCushion(state, jaw, ball) }
            : balls;
    }
    const pocket = table.pockets.find(({ id }) => id === event.pocket);
    return pocket ? { ...balls, [event.ball]: dropInto(pocket) } : balls;
};
/* ------------------------------------------------------------
   Simulation
------------------------------------------------------------ */
export function* simulateSteps(shot, maxEvents = MAX_EVENTS) {
    let balls = shot.balls;
    let now = 0;
    const ahead = forecast(shot, balls);
    for (let count = 0; count < maxEvents; count += 1) {
        const event = nextEvent(shot, ahead, balls, now);
        if (!event)
            return;
        balls = resolved(shot, advanced(balls, shot.ball, event.time - now), event);
        now = event.time;
        refreshed(shot, ahead, balls, touchedBy(event), now);
        yield { event, balls };
    }
}
export const simulate = (shot, maxEvents = MAX_EVENTS) => [
    ...simulateSteps(shot, maxEvents)
];
