/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The renderer, the 3D view and its camera: sizing to a pixel budget, the orbiting table view and the behind-the-cue view, converting a screen point to a spot on the cloth, and the frame loop.
import { Plane, Vector3, View3D } from "@pixi/3d";
import { Application, RendererType, UPDATE_PRIORITY } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { choiceParam, clamp, numberParam } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
export const placeOf = (table) => (x, y, z) => ({
    x: x - table.width / 2,
    y: z,
    z: table.length / 2 - y
});
const resolutionFor = (width, height, pixels) => clamp(Math.sqrt(pixels / Math.max(1, width * height)), config.renderer.minResolution, Math.min(window.devicePixelRatio, config.renderer.maxResolution));
const canDrawFloat = (app) => app.renderer.type !== RendererType.WEBGL ||
    Boolean(app.renderer.context?.extensions?.colorBufferFloat);
const savedQuality = () => {
    try {
        const saved = localStorage.getItem(config.quality.storageKey);
        return config.quality.order.find((name) => name === saved);
    }
    catch {
        return undefined;
    }
};
const saveQuality = (quality) => {
    try {
        localStorage.setItem(config.quality.storageKey, quality);
    }
    catch {
        return;
    }
};
/* GPU time per frame from timer queries, read a few frames late; undefined
   where the browser does not expose them. */
const gpuClock = (app) => {
    const gl = app.renderer.gl;
    const timer = gl?.getExtension("EXT_disjoint_timer_query_webgl2");
    if (!gl || !timer)
        return undefined;
    const held = {
        open: undefined,
        pending: [],
        done: []
    };
    app.ticker.add(() => {
        if (held.open || held.pending.length > 4)
            return;
        const query = gl.createQuery();
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        held.open = query;
    }, undefined, UPDATE_PRIORITY.INTERACTION);
    app.ticker.add(() => {
        if (held.open) {
            gl.endQuery(timer.TIME_ELAPSED_EXT);
            held.pending.push(held.open);
            held.open = undefined;
        }
        while (held.pending.length > 0 &&
            gl.getQueryParameter(held.pending[0], gl.QUERY_RESULT_AVAILABLE)) {
            const query = held.pending.shift();
            const nanoseconds = gl.getQueryParameter(query, gl.QUERY_RESULT);
            gl.deleteQuery(query);
            if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
                held.done.push(nanoseconds / 1e6);
            }
        }
    }, undefined, UPDATE_PRIORITY.UTILITY);
    return () => held.done.shift();
};
/* Watches the whole session and steps down a rung whenever a window of frames
   runs over budget, two rungs when far over: GPU time where timer queries
   exist, frame time elsewhere. It never steps up, so a tier cannot flicker. */
const govern = (app, ladder) => {
    const { governor, order } = config.quality;
    const gpu = gpuClock(app);
    const held = { samples: [], quiet: governor.settle };
    const restart = () => {
        held.samples = [];
        held.quiet = governor.settle;
    };
    document.addEventListener("visibilitychange", restart);
    app.ticker.add((ticker) => {
        if (ladder.rung() >= order.length - 1)
            return;
        if (!gpu && ticker.deltaMS > governor.skipFrame) {
            restart();
            return;
        }
        const sample = gpu ? gpu() : ticker.deltaMS;
        if (sample === undefined)
            return;
        if (held.quiet > 0) {
            held.quiet -= 1;
            return;
        }
        held.samples.push(sample);
        if (held.samples.length < governor.window)
            return;
        const average = held.samples.reduce((sum, value) => sum + value, 0) / held.samples.length;
        held.samples = [];
        const budget = gpu ? governor.gpuBudget : governor.frameBudget;
        if (average > budget) {
            const rungs = average > budget * governor.leap ? 2 : 1;
            ladder.step(Math.min(order.length - 1, ladder.rung() + rungs));
            held.quiet = governor.settle;
        }
        saveQuality(ladder.name());
    });
};
const RADIANS = Math.PI / 180;
const defaultOrbit = (aspect) => {
    const asked = new URLSearchParams(window.location.search);
    const { minElevation, maxElevation, minZoom, maxZoom } = config.camera;
    return {
        azimuth: numberParam(asked.get("az"), -7, 7) ??
            (aspect < 1 ? Math.PI / 2 : Math.PI),
        elevation: numberParam(asked.get("el"), minElevation, maxElevation) ??
            config.camera.elevation,
        zoom: numberParam(asked.get("zoom"), minZoom, maxZoom) ?? 1
    };
};
const orbitShot = (table, aspect, orbit) => {
    const { fov, marginAlong, marginAcross } = config.camera;
    const half = (fov * RADIANS) / 2;
    const across = Math.atan(Math.tan(half) * aspect);
    const sideOn = Math.abs(Math.cos(orbit.azimuth));
    const wide = table.width + (table.length - table.width) * sideOn;
    const tall = table.length + (table.width - table.length) * sideOn;
    const deep = tall * (Math.sin(orbit.elevation) + 0.2);
    const distance = Math.max((deep / 2 + marginAlong) / Math.tan(half), (wide / 2 + marginAcross) / Math.tan(across)) * orbit.zoom;
    const flat = Math.cos(orbit.elevation) * distance;
    return {
        from: {
            x: Math.cos(orbit.azimuth) * flat,
            y: Math.sin(orbit.elevation) * distance,
            z: Math.sin(orbit.azimuth) * flat
        },
        at: { x: 0, y: 0, z: 0 },
        up: { x: 0, y: 1, z: 0 }
    };
};
const behindShot = (place, cueBall, heading) => {
    const { back, up, ahead, side } = config.camera.behind;
    const [along, across] = [Math.cos(heading), Math.sin(heading)];
    return {
        from: place(cueBall.x - along * back - across * side, cueBall.y - across * back + along * side, up),
        at: place(cueBall.x + along * ahead, cueBall.y + across * ahead, 0),
        up: { x: 0, y: 1, z: 0 }
    };
};
const strikeShot = (place, cueBall, facing) => {
    const { back, up, aim } = config.camera.strike;
    const [along, across] = [Math.cos(facing), Math.sin(facing)];
    return {
        from: place(cueBall.x - along * back, cueBall.y - across * back, up),
        at: place(cueBall.x, cueBall.y, aim),
        up: { x: 0, y: 1, z: 0 }
    };
};
const eased = (from, to, amount) => ({
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
    z: from.z + (to.z - from.z) * amount
});
/* ------------------------------------------------------------
   Stage
------------------------------------------------------------ */
export const createStage = async (mount, table, canvasLabel) => {
    const app = new Application();
    const size = () => [mount.clientWidth, mount.clientHeight];
    const [width, height] = size();
    const { order, tiers } = config.quality;
    const asked = choiceParam(new URLSearchParams(window.location.search).get("quality"), order);
    const saved = asked ?? savedQuality();
    const ladder = { rung: saved ? order.indexOf(saved) : 0 };
    const tier = () => tiers[order[ladder.rung]];
    const tiered = [];
    await app.init({
        preference: "webgl",
        width,
        height,
        resolution: resolutionFor(width, height, tier().pixels),
        autoDensity: true,
        antialias: false,
        useBackBuffer: true,
        background: tokens.night,
        powerPreference: "high-performance"
    });
    const view = new View3D({
        autoResize: true,
        composite: true,
        shadowQuality: tier().shadows,
        shadowFilter: "pcf-high",
        toneMapping: "aces",
        exposure: config.environment.exposure,
        background: tokens.night
    });
    view.camera.usePerspective(config.camera.fov, config.camera.near, config.camera.far);
    const place = placeOf(table);
    const cloth = new Plane(new Vector3(0, 1, 0), 0);
    const hit = new Vector3();
    const { canvas } = app;
    const aspect = () => {
        const [w, h] = size();
        return w / Math.max(1, h);
    };
    const orbit = defaultOrbit(aspect());
    const framing = {
        wanted: orbitShot(table, aspect(), orbit),
        now: orbitShot(table, aspect(), orbit)
    };
    const upright = { now: aspect() < 1 };
    const aim = () => {
        view.camera.position.set(framing.now.from.x, framing.now.from.y, framing.now.from.z);
        view.camera.lookAt(framing.now.at, framing.now.up);
    };
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", canvasLabel);
    canvas.addEventListener("wheel", (event) => event.preventDefault(), {
        passive: false
    });
    mount.prepend(canvas);
    aim();
    const fit = () => {
        const [w, h] = size();
        if (w / Math.max(1, h) < 1 !== upright.now) {
            upright.now = !upright.now;
            Object.assign(orbit, defaultOrbit(w / Math.max(1, h)));
        }
        app.renderer.resize(w, h, resolutionFor(w, h, tier().pixels));
    };
    new ResizeObserver(fit).observe(mount);
    if (!asked) {
        govern(app, {
            name: () => order[ladder.rung],
            rung: () => ladder.rung,
            step: (to) => {
                ladder.rung = to;
                view.shadowQuality = tier().shadows;
                fit();
                tiered.forEach((listen) => listen(tier()));
            }
        });
    }
    app.ticker.add((ticker) => {
        const amount = 1 - Math.exp((-config.camera.ease * ticker.deltaMS) / 1000);
        framing.now = {
            from: eased(framing.now.from, framing.wanted.from, amount),
            at: eased(framing.now.at, framing.wanted.at, amount),
            up: eased(framing.now.up, framing.wanted.up, amount)
        };
        aim();
    });
    return {
        app,
        view,
        floatTargets: canDrawFloat(app),
        place,
        spotAt: (clientX, clientY) => {
            const box = canvas.getBoundingClientRect();
            const point = view.screenToWorld({ x: clientX - box.left, y: clientY - box.top }, cloth, hit);
            return point
                ? { x: point.x + table.width / 2, y: table.length / 2 - point.z }
                : undefined;
        },
        eye: () => ({ from: framing.now.from, at: framing.now.at }),
        screenOf: (point) => {
            const { from, at } = framing.now;
            const ahead = (point.x - from.x) * (at.x - from.x) +
                (point.y - from.y) * (at.y - from.y) +
                (point.z - from.z) * (at.z - from.z);
            if (ahead <= 0.02)
                return undefined;
            const box = canvas.getBoundingClientRect();
            const seen = view.worldToScreen(point);
            return seen ? { x: seen.x + box.left, y: seen.y + box.top } : undefined;
        },
        look: (kind, cueBall, heading) => {
            framing.wanted =
                kind === "overhead"
                    ? orbitShot(table, aspect(), orbit)
                    : kind === "strike"
                        ? strikeShot(place, cueBall, heading)
                        : behindShot(place, cueBall, heading);
        },
        orbitBy: (turn, lift) => {
            const { minElevation, maxElevation } = config.camera;
            orbit.azimuth += turn;
            orbit.elevation = clamp(orbit.elevation + lift, minElevation, maxElevation);
        },
        zoomBy: (factor) => {
            orbit.zoom = clamp(orbit.zoom * factor, config.camera.minZoom, config.camera.maxZoom);
        },
        onFrame: (step) => {
            app.ticker.add((ticker) => step(ticker.deltaMS / 1000));
        },
        tier,
        onTier: (listener) => {
            tiered.push(listener);
        }
    };
};
export const lightStage = (stage, environment, passes) => {
    stage.view.environment = environment;
    stage.view.passes = passes;
    stage.app.stage.addChild(stage.view);
};
