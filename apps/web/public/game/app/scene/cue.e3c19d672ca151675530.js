/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The cue stick and the aiming guide: the stick sits at the chosen tip position, draws back and strokes through with the player's hand, and lines show the cue ball's path to and after first contact and where the struck ball heads.
import { Container3D, CylinderGeometry, Material3D, Mesh3D, PlaneGeometry, SphereGeometry } from "@pixi/3d";
import { CanvasSource, Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { range, seeded } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { fadeMarking, markingMaterial } from "/game/app/scene/marking.f7c45c0ee3785a69392d.js";
const GAP = 0.012;
export const createCue = (stage, ball) => {
    const { cue, aim } = config;
    const leaning = { now: cue.lean.least, at: 0 };
    const pivot = new Container3D({ parent: stage.view.root });
    const tilt = new Container3D({ parent: pivot });
    const stick = new Container3D({ parent: tilt });
    const painted = (paint) => {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const context = canvas.getContext("2d");
        if (context)
            paint(context, 256);
        return new Texture({
            source: new CanvasSource({
                resource: canvas,
                autoGenerateMipmaps: true,
                scaleMode: "linear",
                mipmapFilter: "linear",
                addressMode: "repeat",
                maxAnisotropy: 8
            })
        });
    };
    const random = seeded(77);
    const maple = painted((context, size) => {
        context.fillStyle = tokens.cue.shaftPaint;
        context.fillRect(0, 0, size, size);
        range(160).forEach(() => {
            context.fillStyle = `rgba(120,80,30,${0.03 + random() * 0.06})`;
            context.fillRect(random() * size, 0, 1 + random() * 2, size);
        });
    });
    const pointed = painted((context, size) => {
        context.fillStyle = tokens.cue.forearm;
        context.fillRect(0, 0, size, size);
        range(4).forEach((point) => {
            const middle = ((point + 0.5) / 4) * size;
            [
                { half: size / 8.5, tip: 0.04, colour: tokens.cue.veneer },
                { half: size / 10.5, tip: 0.12, colour: tokens.cue.point }
            ].forEach(({ half, tip, colour }) => {
                context.fillStyle = colour;
                context.beginPath();
                context.moveTo(middle - half, size);
                context.lineTo(middle, size * tip);
                context.lineTo(middle + half, size);
                context.closePath();
                context.fill();
            });
        });
    });
    const linen = painted((context, size) => {
        context.fillStyle = tokens.cue.linen;
        context.fillRect(0, 0, size, size);
        range(64).forEach((row) => {
            context.fillStyle = `rgba(0,0,0,${row % 2 === 0 ? 0.28 : 0.05})`;
            context.fillRect(0, (row / 64) * size, size, size / 128);
        });
        range(700).forEach(() => {
            context.fillStyle = `rgba(20,20,20,${0.3 + random() * 0.5})`;
            context.fillRect(random() * size, random() * size, 2, 2);
        });
    });
    const part = (radiusTop, radiusBottom, length, from, colour, roughness, texture, gloss = 0.1) => {
        const mesh = new Mesh3D({
            geometry: new CylinderGeometry({
                radiusTop,
                radiusBottom,
                height: length,
                radialSegments: 28
            }),
            material: new Material3D({
                baseColor: texture ? 0xffffff : colour,
                ...(texture ? { baseColorTexture: texture } : {}),
                roughness,
                clearcoat: { roughness: gloss }
            }),
            parent: stick
        });
        mesh.rotation.z = -Math.PI / 2;
        mesh.position.x = -(from + length / 2);
    };
    const shaft = cue.length * 0.52;
    const taper = cue.tip + (cue.butt - cue.tip) * 0.52;
    const crown = new Mesh3D({
        geometry: new SphereGeometry({
            radius: cue.tip,
            widthSegments: 20,
            heightSegments: 12
        }),
        material: new Material3D({ baseColor: tokens.cue.tip, roughness: 0.95 }),
        parent: stick
    });
    crown.scale.set(0.55, 1, 1);
    crown.position.x = -0.004;
    part(cue.tip, cue.tip, 0.006, 0.003, tokens.cue.leather, 0.9);
    part(cue.tip, cue.tip, 0.022, 0.009, tokens.cue.ferrule, 0.25);
    const grow = (cue.butt - taper) / (cue.length - shaft);
    const widthAt = (along) => taper + grow * along;
    const butt = (from, length, colour, roughness, texture) => part(widthAt(from), widthAt(from + length), length, 0.031 + shaft + from, colour, roughness, texture, texture === linen ? 0.9 : 0.08);
    const sleeve = cue.length - shaft;
    const [forearm, wrap] = [sleeve * 0.4, sleeve * 0.36];
    part(cue.tip, taper, shaft, 0.031, tokens.cue.shaft, 0.4, maple, 0.25);
    butt(0, 0.014, tokens.cue.joint, 0.22);
    butt(0.014, forearm, tokens.cue.butt, 0.3, pointed);
    butt(0.014 + forearm, 0.005, tokens.cue.joint, 0.22);
    butt(0.019 + forearm, wrap, tokens.cue.wrap, 0.9, linen);
    butt(0.019 + forearm + wrap, 0.005, tokens.cue.joint, 0.22);
    butt(0.024 + forearm + wrap, sleeve - forearm - wrap - 0.05, tokens.cue.butt, 0.3);
    butt(sleeve - 0.026, 0.006, tokens.cue.joint, 0.22);
    butt(sleeve - 0.02, 0.02, tokens.cue.cap, 0.75);
    const flat = new PlaneGeometry({ width: 1, height: 1 });
    const { guide } = aim;
    const across = 1 / guide.spread;
    const strip = (alpha, fade) => {
        const lane = new Container3D({ parent: stage.view.root });
        const material = markingMaterial(tokens.guide, alpha, {
            half: across,
            fade,
            hairline: true
        });
        const line = new Mesh3D({
            geometry: flat,
            material,
            castShadow: false,
            receiveShadow: false,
            parent: lane
        });
        line.rotation.x = -Math.PI / 2;
        return { lane, line, material };
    };
    /** Lays a line from `from` to `to` on the cloth, cut back by `head` and `tail` at its ends. */
    const lay = ({ lane, line }, from, to, width, head = 0, tail = 0) => {
        const reach = Math.hypot(to.x - from.x, to.y - from.y);
        const drawn = reach - head - tail;
        lane.visible = drawn > 1e-4;
        if (!lane.visible)
            return;
        const along = { x: (to.x - from.x) / reach, y: (to.y - from.y) / reach };
        const middle = head + drawn / 2;
        lane.position = stage.place(from.x + along.x * middle, from.y + along.y * middle, guide.lift);
        lane.rotation.y = Math.atan2(along.y, along.x);
        line.scale.set(drawn, width * guide.spread, 1);
    };
    const approach = strip(guide.approach);
    const beyond = range(aim.pathPoints - 1).map(() => strip(1, [1, 1]));
    const struck = strip(1, [...guide.struck]);
    const strips = [approach, ...beyond, struck];
    // Where the cue ball will sit at contact: its footprint on the cloth, a
    // ring as wide as the thin lines.
    const ringWidth = guide.width * guide.thin;
    const ghostHalf = ball.radius + ringWidth * 2;
    const ghost = new Mesh3D({
        geometry: new PlaneGeometry({
            width: ghostHalf * 2,
            height: ghostHalf * 2
        }),
        material: markingMaterial(tokens.ghost, guide.ghost, {
            half: ringWidth / 2 / ghostHalf,
            ring: ball.radius / ghostHalf,
            hairline: true
        }),
        castShadow: false,
        receiveShadow: false,
        parent: stage.view.root
    });
    ghost.rotation.x = -Math.PI / 2;
    /** Lays the cue ball's path after contact, fading out toward the end of the prediction. */
    const layAfter = (path) => {
        const lengths = beyond.map((_, index) => Math.hypot(path[index + 1].x - path[index].x, path[index + 1].y - path[index].y));
        const total = Math.max(1e-4, lengths.reduce((sum, length) => sum + length, 0) - ball.radius);
        const [first, last] = guide.after;
        const alphaAt = (distance) => first + (last - first) * Math.min(1, Math.max(0, distance / total));
        let walked = -ball.radius;
        beyond.forEach((segment, index) => {
            const head = index === 0 ? Math.min(ball.radius, lengths[0]) : 0;
            const start = Math.max(0, walked + head);
            const end = walked + lengths[index];
            fadeMarking(segment.material, alphaAt(start), alphaAt(end));
            lay(segment, path[index], path[index + 1], ringWidth, head);
            walked = end;
        });
    };
    return {
        show: (aiming) => {
            const preview = aiming?.guide === "off" ? undefined : aiming?.preview;
            pivot.visible = aiming !== undefined;
            ghost.visible = preview !== undefined;
            if (!preview)
                strips.forEach(({ lane }) => (lane.visible = false));
            if (!aiming)
                return;
            const { cueBall, heading, draw, tip, marking } = aiming;
            stick.visible = !marking;
            const now = performance.now() / 1000;
            const wanted = aiming.lean;
            const step = Math.min(1, (now - leaning.at) * cue.lean.ease);
            leaning.at = now;
            leaning.now += (wanted - leaning.now) * step;
            tilt.rotation.z = -leaning.now;
            pivot.position = stage.place(cueBall.x, cueBall.y, ball.radius);
            pivot.rotation.y = heading;
            stick.position.set(-(ball.radius + GAP * Math.min(1, draw / 0.02) + draw), tip.height * ball.radius, -tip.side * ball.radius);
            if (!preview)
                return;
            ghost.position = stage.place(preview.meets.x, preview.meets.y, guide.lift);
            lay(approach, cueBall, preview.meets, guide.width, ball.radius, ball.radius);
            if (aiming.guide === "contact") {
                [...beyond, struck].forEach(({ lane }) => (lane.visible = false));
                return;
            }
            layAfter(preview.path);
            if (preview.object) {
                lay(struck, preview.object[0], preview.object[1], ringWidth, ball.radius);
            }
            else {
                struck.lane.visible = false;
            }
        }
    };
};
