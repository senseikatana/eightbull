/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The sixteen balls as objects on the table: a painted texture for each (colour, stripe, numbered roundels), wear in the paint and the gloss, a lacquered material, the chalk the tip leaves on the cue ball, and placing and rolling each ball from its physics state.
import { Container3D, FlatMaterial, Material3D, Mesh3D, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from "@pixi/3d";
import { CanvasSource, Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { CUE, EIGHT } from "/game/app/game/rules.5e1f3ff7e657496e584c.js";
import { BALL_ORDER } from "/game/app/game/rack.844148161a001738bf2b.js";
import { lerp, range, seeded } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
/* ------------------------------------------------------------
   Paint
------------------------------------------------------------ */
const paintLayout = {
    band: [0.27, 0.73],
    roundel: 0.135,
    numeral: 0.19,
    faces: [0.25, 0.75]
};
export const colourOf = (id) => id === CUE
    ? tokens.ball.ivory
    : tokens.ball.colours[id === EIGHT ? EIGHT : String(((Number(id) - 1) % 8) + 1)];
export const isStriped = (id) => Number(id) > 8;
const wearFor = (random) => {
    const { wear } = config.balls;
    const between = ([low, high]) => lerp(low, high, random());
    const spot = () => ({
        x: random(),
        y: 0.12 + random() * 0.76
    });
    return {
        smudges: range(wear.smudges).map(() => ({
            ...spot(),
            size: between(wear.smudgeSize),
            dull: between(wear.smudgeDull)
        })),
        scratches: range(wear.scratches).map(() => ({
            ...spot(),
            turn: random() * Math.PI,
            length: between(wear.scratchLength),
            bend: (random() - 0.5) * 0.6,
            dull: between(wear.scratchDull)
        })),
        scuffs: range(wear.scuffs).map(() => ({ ...spot(), dull: random() })),
        nicks: range(wear.nicks).map(spot)
    };
};
const canvasTexture = (canvas) => new Texture({
    source: new CanvasSource({
        resource: canvas,
        autoGenerateMipmaps: true,
        scaleMode: "linear",
        mipmapFilter: "linear",
        addressMode: "repeat",
        maxAnisotropy: 8
    })
});
const scratchPath = (context, { x, y, turn, length, bend }, width, height) => {
    const reach = length * height;
    const [alongX, alongY] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
    context.beginPath();
    context.moveTo(x * width, y * height);
    context.quadraticCurveTo(x * width + alongX / 2 - alongY * bend, y * height + alongY / 2 + alongX * bend, x * width + alongX, y * height + alongY);
    context.stroke();
};
const paintWear = (context, wear, width, height) => {
    const { paintScratch, paintSmudge } = config.balls.wear;
    const [dustR, dustG, dustB] = tokens.chalkDust;
    wear.smudges.forEach(({ x, y, size }, index) => {
        const radius = size * height;
        const fade = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, radius);
        const tint = index % 3 === 0 ? `${dustR},${dustG},${dustB}` : "40,34,28";
        fade.addColorStop(0, `rgba(${tint},${paintSmudge})`);
        fade.addColorStop(1, `rgba(${tint},0)`);
        context.fillStyle = fade;
        context.fillRect(x * width - radius, y * height - radius, radius * 2, radius * 2);
    });
    context.lineCap = "round";
    wear.scratches.forEach((scratch) => {
        context.lineWidth = height * 0.0016;
        context.strokeStyle = `rgba(255,252,244,${paintScratch * scratch.dull})`;
        scratchPath(context, scratch, width, height);
    });
    context.fillStyle = "rgba(20,16,12,0.16)";
    wear.nicks.forEach(({ x, y }) => {
        context.beginPath();
        context.arc(x * width, y * height, height * 0.0022, 0, Math.PI * 2);
        context.fill();
    });
};
const finish = (wear) => {
    const width = config.balls.textureSize / 2;
    const height = width / 2;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const { gloss } = config.balls.wear;
    const tone = (coat, rough, alpha) => `rgba(${Math.round(coat * 255)},${Math.round(rough * 255)},0,${alpha})`;
    if (context) {
        context.fillStyle = tone(1, gloss, 1);
        context.fillRect(0, 0, width, height);
        wear.smudges.forEach(({ x, y, size, dull }) => {
            const radius = size * height;
            const fade = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, radius);
            fade.addColorStop(0, tone(1 - dull, gloss + dull, 0.9));
            fade.addColorStop(0.6, tone(1 - dull, gloss + dull, 0.45));
            fade.addColorStop(1, tone(1 - dull, gloss + dull, 0));
            context.fillStyle = fade;
            context.fillRect(x * width - radius, y * height - radius, radius * 2, radius * 2);
        });
        context.lineCap = "round";
        wear.scratches.forEach((scratch) => {
            context.lineWidth = height * 0.003;
            context.strokeStyle = tone(1 - scratch.dull, gloss + scratch.dull, 0.9);
            scratchPath(context, scratch, width, height);
        });
        wear.scuffs.forEach(({ x, y, dull }) => {
            context.fillStyle = tone(1 - dull * 0.5, gloss + dull * 0.4, 0.7);
            context.fillRect(x * width, y * height, 1, 1);
        });
    }
    return canvasTexture(canvas);
};
const chalkTexture = (random) => {
    const { mark } = config.shot;
    const size = mark.size;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    const [red, green, blue] = tokens.chalkDust;
    if (context) {
        const half = size / 2;
        const haze = context.createRadialGradient(half, half, 0, half, half, half);
        haze.addColorStop(0, `rgba(${red},${green},${blue},${mark.haze})`);
        haze.addColorStop(0.5, `rgba(${red},${green},${blue},${mark.haze * 0.6})`);
        haze.addColorStop(1, `rgba(${red},${green},${blue},0)`);
        context.fillStyle = haze;
        context.fillRect(0, 0, size, size);
        const lobe = [random() * 6.28, random() * 6.28];
        range(mark.grains).forEach(() => {
            const angle = random() * Math.PI * 2;
            const shape = 1 +
                mark.lobes * Math.sin(angle * 2 + lobe[0]) +
                mark.lobes * 0.6 * Math.sin(angle * 5 + lobe[1]);
            const out = random() ** mark.spread;
            const reach = out * half * 0.92 * shape;
            const thin = Math.max(0, 1 - out ** 2.4);
            const grain = lerp(mark.grain[0], mark.grain[1], random() ** 2);
            const shade = 0.82 + random() * 0.3;
            context.fillStyle = `rgba(${Math.min(255, red * shade)},${Math.min(255, green * shade)},${Math.min(255, blue * shade)},${lerp(mark.strength[0], mark.strength[1], random()) * thin})`;
            context.beginPath();
            context.arc(half + Math.cos(angle) * reach, half + Math.sin(angle) * reach, grain, 0, Math.PI * 2);
            context.fill();
        });
    }
    return canvasTexture(canvas);
};
const paint = (id, wear) => {
    const width = config.balls.textureSize;
    const height = width / 2;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context) {
        const colour = colourOf(id);
        context.fillStyle = isStriped(id) ? tokens.ball.ivory : colour;
        context.fillRect(0, 0, width, height);
        if (isStriped(id)) {
            context.fillStyle = colour;
            context.fillRect(0, paintLayout.band[0] * height, width, (paintLayout.band[1] - paintLayout.band[0]) * height);
        }
        if (id !== CUE) {
            paintLayout.faces.forEach((face) => {
                context.fillStyle = tokens.ball.ivory;
                context.beginPath();
                context.arc(face * width, height / 2, paintLayout.roundel * height, 0, Math.PI * 2);
                context.fill();
                context.lineWidth = height * 0.006;
                context.strokeStyle = tokens.ball.rule;
                context.stroke();
                context.fillStyle = tokens.ball.ink;
                context.font = `700 ${paintLayout.numeral * height}px "Barlow Condensed", sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                context.fillText(id, face * width, height / 2 + height * 0.008);
            });
        }
        paintWear(context, wear, width, height);
    }
    return canvasTexture(canvas);
};
const shadeTexture = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (context) {
        const fall = context.createRadialGradient(64, 64, 0, 64, 64, 64);
        config.balls.shadeStops.forEach(([at, alpha]) => fall.addColorStop(at, `rgba(0,0,0,${alpha})`));
        context.fillStyle = fall;
        context.fillRect(0, 0, 128, 128);
    }
    return Texture.from(canvas);
};
export const createBalls = (stage, ball, nets) => {
    const group = new Container3D({ parent: stage.view.root });
    const shape = new SphereGeometry({
        radius: ball.radius,
        widthSegments: config.balls.segments,
        heightSegments: config.balls.segments / 2
    });
    const pool = new FlatMaterial({
        baseColorTexture: shadeTexture(),
        alphaMode: "blend"
    });
    const patch = new PlaneGeometry({
        width: ball.radius * config.balls.shade,
        height: ball.radius * config.balls.shade
    });
    const shades = Object.fromEntries(BALL_ORDER.map((id) => {
        const shade = new Mesh3D({
            geometry: patch,
            material: pool,
            castShadow: false,
            receiveShadow: false,
            parent: group
        });
        shade.rotation.x = -Math.PI / 2;
        return [id, shade];
    }));
    const random = seeded(408);
    const step = new Quaternion();
    const meshes = Object.fromEntries(BALL_ORDER.map((id) => {
        const turn = new Quaternion().setFromEuler({
            x: random() * Math.PI * 2,
            y: random() * Math.PI * 2,
            z: random() * Math.PI * 2
        });
        const wear = wearFor(random);
        const coat = finish(wear);
        const mesh = new Mesh3D({
            geometry: shape,
            material: new Material3D({
                baseColorTexture: paint(id, wear),
                roughness: config.balls.roughness,
                metallicRoughnessTexture: coat,
                clearcoat: { roughness: 0.02, texture: coat }
            }),
            parent: group
        });
        mesh.quaternion = turn;
        return [id, { mesh, turn }];
    }));
    const { mark } = config.shot;
    const dust = new Container3D({ parent: meshes[CUE].mesh });
    const chalked = new Mesh3D({
        geometry: new PlaneGeometry({
            width: mark.radius * 2,
            height: mark.radius * 2
        }),
        material: new Material3D({
            baseColor: 0xffffff,
            baseColorTexture: chalkTexture(random),
            roughness: 1,
            emissive: {
                color: (tokens.chalkDust[0] << 16) |
                    (tokens.chalkDust[1] << 8) |
                    tokens.chalkDust[2],
                strength: mark.glow
            },
            alphaMode: "blend",
            doubleSided: true
        }),
        castShadow: false,
        receiveShadow: false,
        parent: dust
    });
    const facing = new Quaternion();
    const unturn = new Quaternion();
    const outward = new Vector3();
    const FRONT = { x: 0, y: 0, z: 1 };
    const chalk = ({ heading, tip }) => {
        const depth = Math.sqrt(Math.max(0, 1 - tip.side ** 2 - tip.height ** 2));
        const [along, across] = [Math.cos(heading), Math.sin(heading)];
        const [x, y] = [
            -along * depth - across * tip.side,
            -across * depth + along * tip.side
        ];
        meshes[CUE].turn.inverse(unturn);
        outward.set(x, tip.height, -y).applyQuaternion(unturn);
        facing.setFromUnitVectors(FRONT, outward);
        dust.quaternion = facing;
        dust.position.set(outward.x * (ball.radius + mark.lift), outward.y * (ball.radius + mark.lift), outward.z * (ball.radius + mark.lift));
        chalked.visible = true;
    };
    chalked.visible = false;
    const roll = (id, state, delta) => {
        const { mesh, turn } = meshes[id];
        const [x, y, z] = state.kinematics.position;
        const [spinX, spinY, spinZ] = state.kinematics.spin;
        const rate = Math.hypot(spinX, spinY, spinZ);
        mesh.position = stage.place(x, y, z);
        if (!mesh.receiveShadow)
            mesh.receiveShadow = true;
        shades[id].visible = true;
        shades[id].position = stage.place(x, y, config.balls.shadeLift);
        if (rate * delta > 0) {
            step.setFromAxisAngle({ x: spinX / rate, y: spinZ / rate, z: -spinY / rate }, rate * delta);
            turn.premultiply(step).normalize();
            mesh.quaternion = turn;
        }
    };
    const drops = new Map();
    const netFor = (x, y) => nets.reduce((best, net) => Math.hypot(net.hub[0] - x, net.hub[1] - y) <
        Math.hypot(best.hub[0] - x, best.hub[1] - y)
        ? net
        : best);
    const settle = (id, state, now) => {
        const { mesh } = meshes[id];
        const [x, y] = state.kinematics.position;
        const { pile, fall } = config.balls;
        const drop = drops.get(id) ??
            (() => {
                const net = netFor(x, y);
                const started = {
                    since: now,
                    slot: [...drops.values()].filter((other) => other.net === net).length,
                    net
                };
                drops.set(id, started);
                return started;
            })();
        const [alongX, alongY, depth] = pile[Math.min(pile.length - 1, drop.slot)];
        const elapsed = (now - drop.since) / 1000;
        const fallen = 0.5 * fall.gravity * elapsed ** 2;
        const reach = ball.radius - depth;
        const landed = Math.sqrt((2 * reach) / fall.gravity);
        const after = Math.max(0, elapsed - landed);
        const hop = after > 0 && after < fall.bounce
            ? Math.sin((after / fall.bounce) * Math.PI) *
                reach *
                0.06 *
                (1 - after / fall.bounce)
            : 0;
        const across = Math.min(1, elapsed / fall.slide);
        const eased = across * across * (3 - 2 * across);
        mesh.position = stage.place(x + (drop.net.rest[0] - x) * eased + alongX * eased, y + (drop.net.rest[1] - y) * eased + alongY * eased, Math.max(depth, ball.radius - fallen) + hop);
        if (mesh.receiveShadow)
            mesh.receiveShadow = false;
        shades[id].visible = false;
    };
    return {
        show: (balls, delta, chalking) => {
            const now = performance.now();
            if (chalking)
                chalk(chalking);
            BALL_ORDER.forEach((id) => {
                const state = balls[id];
                if (state.motion === "pocketed") {
                    settle(id, state, now);
                    return;
                }
                drops.delete(id);
                roll(id, state, delta);
            });
        }
    };
};
