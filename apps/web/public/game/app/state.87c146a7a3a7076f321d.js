/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The game session: whose turn it is, where the balls are, the aim, power and tip position, and the actions that place the cue ball, call a pocket, stroke, play the shot back and apply the referee's verdict.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { BALL_ORDER, rack, rackLayout, respot } from "/game/app/game/rack.844148161a001738bf2b.js";
import { CUE, judge, needsCall, newGame, nextBreaker } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
import { cueReach } from "/game/app/game/reach.2b577addc9ddfb3f64fb.js";
import { clamp, range } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { poolBall } from "/game/app/physics/ball.0aecdd4b4f2971187028.js";
import { evolve } from "/game/app/physics/motion.211432d845583813b022.js";
import { simulate } from "/game/app/physics/simulate.01393a75a3a2cea74af5.js";
import { dropInto, strikeBall } from "/game/app/physics/strike.2dd86ec458b85e88409e.js";
const HEAD_ON = Math.PI / 2;
const CENTRE = { side: 0, height: 0 };
/* ------------------------------------------------------------
   Helpers
------------------------------------------------------------ */
const speedFor = (power) => config.shot.minSpeed +
    (config.shot.maxSpeed - config.shot.minSpeed) * power ** config.shot.curve;
const spotOf = (state) => ({
    x: state.kinematics.position[0],
    y: state.kinematics.position[1]
});
const resting = (spot) => ({
    motion: "stationary",
    kinematics: {
        position: [spot.x, spot.y, poolBall.radius],
        velocity: [0, 0, 0],
        spin: [0, 0, 0]
    }
});
const clearOf = (spot, balls) => BALL_ORDER.every((id) => {
    const state = balls[id];
    if (id === CUE || state.motion === "pocketed")
        return true;
    const other = spotOf(state);
    return (Math.hypot(other.x - spot.x, other.y - spot.y) >=
        2 * poolBall.radius + rackLayout.gap);
});
const allowed = (spot, game, balls, table) => {
    const edge = poolBall.radius * 1.05;
    const behindLine = game.inHand !== "kitchen" || spot.y <= table.length * rackLayout.headString;
    return (behindLine &&
        spot.x >= edge &&
        spot.x <= table.width - edge &&
        spot.y >= edge &&
        spot.y <= table.length - edge &&
        clearOf(spot, balls));
};
const inBounds = (spot, game, table) => {
    const edge = poolBall.radius * 1.05;
    const far = game.inHand === "kitchen"
        ? table.length * rackLayout.headString
        : table.length - edge;
    return {
        x: clamp(spot.x, edge, table.width - edge),
        y: clamp(spot.y, edge, far)
    };
};
const pushedOut = (spot, balls) => {
    const apart = 2 * poolBall.radius + rackLayout.gap + 1e-5;
    return BALL_ORDER.filter((id) => id !== CUE && balls[id].motion !== "pocketed").reduce((at, id) => {
        const other = spotOf(balls[id]);
        const gap = Math.hypot(at.x - other.x, at.y - other.y);
        if (gap >= apart)
            return at;
        const [ux, uy] = gap > 1e-9 ? [(at.x - other.x) / gap, (at.y - other.y) / gap] : [0, -1];
        return { x: other.x + ux * apart, y: other.y + uy * apart };
    }, spot);
};
export const nearestLegal = (spot, game, balls, table) => {
    const { reach, rings, around } = config.placement;
    const wanted = inBounds(spot, game, table);
    const settled = range(config.placement.passes).reduce((at) => inBounds(pushedOut(at, balls), game, table), wanted);
    const within = (at) => allowed(at, game, balls, table) &&
        Math.hypot(at.x - wanted.x, at.y - wanted.y) <= reach * poolBall.radius;
    if (within(settled))
        return { at: settled, placed: true };
    const found = range(rings)
        .flatMap((ring) => range(around).map((step) => {
        const span = ((ring + 1) / rings) * reach * poolBall.radius;
        const turn = (step / around) * Math.PI * 2;
        return inBounds({
            x: wanted.x + Math.cos(turn) * span,
            y: wanted.y + Math.sin(turn) * span
        }, game, table);
    }))
        .find(within);
    return found ? { at: found, placed: true } : { at: wanted, placed: false };
};
const freeHeadSpot = (balls, table) => {
    const y = table.length * rackLayout.headString;
    const step = poolBall.radius / 2;
    const tries = range(Math.floor(table.width / step)).map((index) => table.width / 2 + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * step);
    const x = tries.find((candidate) => clearOf({ x: candidate, y }, balls));
    return { x: x ?? table.width / 2, y };
};
const involves = (event, id) => event.ball === id || (event.kind === "ball" && event.other === id);
const speedOf = (state) => Math.hypot(state.kinematics.velocity[0], state.kinematics.velocity[1]);
const impactSpeed = ({ event, balls }) => {
    if (event.kind === "ball") {
        const [one, two] = [
            balls[event.ball].kinematics.velocity,
            balls[event.other].kinematics.velocity
        ];
        return Math.hypot(one[0] - two[0], one[1] - two[1]);
    }
    return speedOf(balls[event.ball]);
};
/* ------------------------------------------------------------
   Store
------------------------------------------------------------ */
export const openStore = (table, random, rules, runner, potted = [], resume) => {
    const opening = () => potted
        .filter((id) => id !== CUE && BALL_ORDER.includes(id))
        .reduce((balls, id, index) => ({
        ...balls,
        [id]: dropInto(table.pockets[Math.floor(index / 2) % table.pockets.length])
    }), rack(table, poolBall, random));
    const fresh = (first = false, breaker = 0) => ({
        game: newGame(breaker),
        balls: first ? opening() : rack(table, poolBall, random),
        phase: "aiming",
        heading: HEAD_ON,
        power: config.shot.breakPower,
        tip: CENTRE,
        lift: 0,
        view: "overhead",
        marking: undefined,
        calledPocket: undefined,
        frames: [],
        complete: true,
        begun: false,
        clock: 0,
        call: { kind: "turn" }
    });
    const listeners = [];
    const hearers = [];
    const held = {
        session: resume
            ? {
                ...fresh(),
                ...resume,
                phase: (resume.game.winner === undefined ? "aiming" : "over")
            }
            : fresh(true)
    };
    const seen = {
        key: [],
        preview: undefined
    };
    const automating = { on: false };
    const locked = () => !automating.on &&
        config.opponent.enabled &&
        held.session.game.shooter === config.opponent.seat;
    const update = (change) => {
        held.session = { ...held.session, ...change };
        listeners.forEach((listen) => listen());
    };
    const reachOf = (session) => cueReach(table, poolBall.radius, spotOf(session.balls[CUE]), session.heading, BALL_ORDER.filter((id) => id !== CUE && session.balls[id].motion !== "pocketed").map((id) => spotOf(session.balls[id])), session.lift);
    const reached = { key: [], reach: { lean: 0, blocked: false } };
    const reachNow = (session) => {
        const key = [session.balls, session.heading, session.lift];
        if (!key.every((part, index) => part === reached.key[index])) {
            reached.key = key;
            reached.reach = reachOf(session);
        }
        return reached.reach;
    };
    const strikeNow = (session) => ({
        speed: speedFor(session.power),
        heading: (session.heading * 180) / Math.PI,
        elevation: (Math.max(reachNow(session).lean, session.lift) * 180) / Math.PI,
        side: session.tip.side,
        height: session.tip.height
    });
    const hopOf = (session) => {
        const { hopLift, maxLift, hopRange, hopHeight } = config.shot;
        if (session.lift < hopLift)
            return undefined;
        const launch = strikeBall(session.balls[CUE], strikeNow(session), config.cue, poolBall);
        const speed = Math.hypot(launch.kinematics.velocity[0], launch.kinematics.velocity[1]);
        if (speed < 1e-6)
            return undefined;
        const share = Math.min(1, (session.lift - hopLift) / (maxLift - hopLift));
        return {
            ball: CUE,
            until: (hopRange * (0.5 + 0.5 * share)) / speed,
            height: hopHeight * (0.5 + 0.5 * share)
        };
    };
    const shotOf = (session) => ({
        table,
        ball: poolBall,
        cue: config.cue,
        cueBall: CUE,
        strike: strikeNow(session),
        hop: hopOf(session),
        order: BALL_ORDER,
        balls: session.balls
    });
    const startShot = (session) => runner.run(shotOf(session), (frames, done) => {
        const now = held.session;
        if (now.phase !== "stroking" && now.phase !== "rolling")
            return;
        held.session = {
            ...now,
            frames: [...now.frames, ...frames],
            complete: done
        };
    });
    runner.warm(shotOf({ ...held.session, power: 1 }));
    const shotFor = (session, maxEvents) => simulate({
        table,
        ball: poolBall,
        cue: config.cue,
        cueBall: CUE,
        strike: strikeNow(session),
        hop: hopOf(session),
        order: BALL_ORDER,
        balls: session.balls
    }, maxEvents);
    const previewOf = (session) => {
        const frames = shotFor(session, config.aim.previewEvents);
        const contact = frames.find(({ event }) => event.kind !== "strike" &&
            event.kind !== "transition" &&
            event.kind !== "land" &&
            involves(event, CUE));
        const at = contact ?? frames[frames.length - 1];
        if (!at)
            return undefined;
        const meets = spotOf(at.balls[CUE]);
        const onCloth = ({ x, y }) => x >= poolBall.radius &&
            x <= table.width - poolBall.radius &&
            y >= poolBall.radius &&
            y <= table.length - poolBall.radius;
        const path = range(config.aim.pathPoints)
            .map((index) => spotOf(evolve(at.balls[CUE], poolBall, (index / (config.aim.pathPoints - 1)) * config.aim.pathTime)))
            .reduce((kept, spot) => [
            ...kept,
            kept.length === 0 || (onCloth(spot) && onCloth(kept[kept.length - 1]))
                ? spot
                : kept[kept.length - 1]
        ], []);
        if (contact?.event.kind !== "ball")
            return { meets, path, object: undefined };
        const struck = contact.event.ball === CUE ? contact.event.other : contact.event.ball;
        const from = spotOf(contact.balls[struck]);
        const [vx, vy] = contact.balls[struck].kinematics.velocity;
        const size = Math.hypot(vx, vy) || 1;
        return {
            meets,
            path,
            object: [
                from,
                {
                    x: from.x + (vx / size) * config.aim.objectLine,
                    y: from.y + (vy / size) * config.aim.objectLine
                }
            ]
        };
    };
    const onTable = (spot) => spot.x >= -poolBall.radius &&
        spot.x <= table.width + poolBall.radius &&
        spot.y >= -poolBall.radius &&
        spot.y <= table.length + poolBall.radius;
    const escaped = (balls) => BALL_ORDER.filter((id) => balls[id].motion !== "pocketed" &&
        !onTable(spotOf(balls[id])));
    const finish = () => {
        const { session } = held;
        const shooter = session.game.shooter;
        const last = session.frames[session.frames.length - 1]?.balls ?? session.balls;
        const outside = escaped(last);
        const frames = outside.includes(CUE)
            ? [
                ...session.frames,
                {
                    event: {
                        kind: "pocket",
                        ball: CUE,
                        pocket: "off-table",
                        time: (session.frames[session.frames.length - 1]?.event.time ?? 0) + 0.001
                    },
                    balls: last
                }
            ]
            : session.frames;
        const verdict = judge(session.game, frames, session.calledPocket, rules());
        const respotted = verdict.respot.reduce((balls, id) => respot(id, balls, table, poolBall), last);
        const settled = outside
            .filter((id) => id !== CUE)
            .reduce((balls, id) => respot(id, balls, table, poolBall), respotted);
        const balls = outside.includes(CUE) || settled[CUE].motion === "pocketed"
            ? { ...settled, [CUE]: resting(freeHeadSpot(settled, table)) }
            : settled;
        update({
            game: verdict.game,
            balls,
            phase: verdict.game.winner === undefined ? "aiming" : "over",
            frames: [],
            clock: 0,
            power: config.shot.playPower,
            tip: CENTRE,
            lift: 0,
            calledPocket: undefined,
            call: { kind: "verdict", verdict, shooter }
        });
    };
    const sound = (from, to) => held.session.frames
        .filter(({ event }) => event.time > from && event.time <= to)
        .filter(({ event }) => event.kind !== "transition")
        .forEach((frame) => hearers.forEach((hear) => hear({
        event: frame.event,
        speed: impactSpeed(frame),
        delay: Math.max(0, frame.event.time - Math.max(0, from)) /
            config.playback.speed
    })));
    return {
        session: () => held.session,
        subscribe: (listener) => {
            listeners.push(listener);
        },
        onImpact: (listener) => {
            hearers.push(listener);
        },
        aimAt: (heading) => {
            if (held.session.phase === "aiming" && !locked())
                update({ heading });
        },
        setPower: (power) => {
            if (held.session.phase === "aiming" && !locked())
                update({ power: clamp(power, 0, 1) });
        },
        setTip: ({ side, height }) => {
            if (held.session.phase !== "aiming" || locked())
                return;
            const reach = Math.hypot(side, height);
            const fit = reach > config.shot.tipLimit ? config.shot.tipLimit / reach : 1;
            update({ tip: { side: side * fit, height: height * fit } });
        },
        setLift: (lift) => {
            if (held.session.phase !== "aiming" || locked())
                return;
            update({ lift: clamp(lift, 0, config.shot.maxLift) });
        },
        placeCue: (spot) => {
            const { session } = held;
            if (session.phase !== "aiming" || session.game.inHand === "none" || locked()) {
                return { at: spot, placed: false };
            }
            const placing = nearestLegal(spot, session.game, session.balls, table);
            if (placing.placed) {
                update({ balls: { ...session.balls, [CUE]: resting(placing.at) } });
            }
            return placing;
        },
        callPocket: (spot) => {
            const { session } = held;
            if (session.phase !== "aiming" || locked())
                return;
            if (!needsCall(session.game, rules()))
                return;
            const pocket = table.pockets.find(({ x, y, radius }) => Math.hypot(x - spot.x, y - spot.y) < radius * 1.7);
            if (pocket)
                update({ calledPocket: pocket.id });
        },
        switchView: () => update(held.session.marking === undefined
            ? { view: held.session.view === "overhead" ? "behind" : "overhead" }
            : { marking: undefined }),
        face: (facing) => {
            if ((held.session.phase === "aiming" && !locked()) || facing === undefined) {
                update({ marking: facing });
            }
        },
        shoot: () => {
            const { session } = held;
            if (session.phase !== "aiming" || locked())
                return;
            if (needsCall(session.game, rules()) && !session.calledPocket)
                return;
            if (reachNow(session).blocked)
                return;
            update({
                phase: "stroking",
                marking: undefined,
                frames: [],
                complete: false,
                begun: false,
                clock: 0,
                hop: hopOf(session),
                game: { ...session.game, inHand: "none" }
            });
            startShot(held.session);
        },
        ready: () => {
            const { session } = held;
            return (session.phase === "aiming" &&
                !reachNow(session).blocked &&
                (!needsCall(session.game, rules()) ||
                    session.calledPocket !== undefined));
        },
        resting: () => {
            const { phase, game, balls, heading, power, tip, view, call } = held.session;
            if (phase !== "aiming" && phase !== "over")
                return undefined;
            const { calledPocket } = held.session;
            return { game, balls, heading, power, tip, view, calledPocket, call };
        },
        strike: (speed) => {
            const { session } = held;
            if (session.phase !== "aiming" || locked())
                return;
            if (needsCall(session.game, rules()) && !session.calledPocket)
                return;
            if (reachNow(session).blocked)
                return;
            const { minSpeed, maxSpeed, curve } = config.shot;
            const power = ((clamp(speed, minSpeed, maxSpeed) - minSpeed) /
                (maxSpeed - minSpeed)) **
                (1 / curve);
            update({
                power,
                marking: undefined,
                phase: "rolling",
                frames: [],
                complete: false,
                begun: false,
                clock: 0,
                hop: hopOf({ ...session, power }),
                game: { ...session.game, inHand: "none" }
            });
            startShot(held.session);
        },
        tick: (delta) => {
            const { session } = held;
            if (session.phase === "stroking") {
                const clock = session.clock + delta;
                if (clock < config.shot.strokeTime) {
                    held.session = { ...session, clock };
                    return;
                }
                update({ phase: "rolling", clock: 0 });
                return;
            }
            if (session.phase !== "rolling")
                return;
            const { lead, longestStep, speed, sink } = config.playback;
            const known = session.frames[session.frames.length - 1]?.event.time ?? 0;
            if (!session.begun) {
                if (!session.complete && known < lead)
                    return;
                held.session = { ...session, begun: true, clock: 0 };
                sound(-1, 0);
                return;
            }
            const wanted = session.clock + Math.min(delta, longestStep) * speed;
            const clock = session.complete ? wanted : Math.min(wanted, known);
            sound(session.clock, clock);
            if (session.complete && clock >= known + sink)
                finish();
            else
                held.session = { ...session, clock };
        },
        automate: (act) => {
            automating.on = true;
            try {
                return act();
            }
            finally {
                automating.on = false;
            }
        },
        rerack: () => {
            runner.cancel();
            update(fresh(false, nextBreaker(held.session.game, rules())));
        },
        reach: () => reachNow(held.session),
        callDue: () => held.session.phase === "aiming" && needsCall(held.session.game, rules()),
        preview: () => {
            const { session } = held;
            if (session.phase !== "aiming")
                return undefined;
            const key = [session.balls, session.heading, session.power, session.tip];
            if (!key.every((part, index) => part === seen.key[index])) {
                seen.key = key;
                seen.preview = previewOf(session);
            }
            return seen.preview;
        },
        showing: () => {
            const { session } = held;
            if (session.phase !== "rolling" || session.frames.length === 0) {
                return session.balls;
            }
            const index = session.frames.findLastIndex(({ event }) => event.time <= session.clock);
            const frame = session.frames[Math.max(0, index)];
            const since = Math.max(0, session.clock - frame.event.time);
            const arc = (id, state) => {
                const { hop } = session;
                if (id !== CUE || hop === undefined || session.clock >= hop.until)
                    return state;
                const rise = hop.height * Math.sin((Math.PI * session.clock) / hop.until);
                const [x, y] = state.kinematics.position;
                return {
                    ...state,
                    kinematics: {
                        ...state.kinematics,
                        position: [x, y, poolBall.radius + rise]
                    }
                };
            };
            return Object.fromEntries(BALL_ORDER.map((id) => [
                id,
                arc(id, evolve(frame.balls[id], poolBall, since))
            ]));
        }
    };
};
