/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: What the table shows while a player has ball in hand: a crisp breathing ring under the cue ball that marks it movable, the head string and the shaded kitchen during the break, and a red ghost where a dragged ball cannot go.
import { Container3D, FlatMaterial, Mesh3D, PlaneGeometry } from "@pixi/3d";
import { Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { breath } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { rackLayout } from "/game/app/game/rack.844148161a001738bf2b.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { markingMaterial } from "/game/app/scene/marking.f7c45c0ee3785a69392d.js";
const painted = (width, height, paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context)
        paint(context);
    return Texture.from(canvas);
};
const flatOn = (parent, width, height, material) => {
    const mesh = new Mesh3D({
        geometry: new PlaneGeometry({ width, height }),
        material,
        castShadow: false,
        receiveShadow: false,
        parent
    });
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
};
export const createPlacement = (stage, ball, table) => {
    const { ring, line, wash, blocked, lift, fade } = config.placement;
    const root = new Container3D({ parent: stage.view.root });
    const headLine = table.length * rackLayout.headString;
    // A crisp ring on the cloth around the cue ball with a faint fill: the
    // ball can be picked up. It breathes at rest and tightens and brightens
    // while held.
    const ringRadius = ball.radius * ring.radius;
    const ringHalf = ringRadius + ring.width * 2;
    const ringMaterial = markingMaterial(tokens.placing, 0, {
        half: ring.width / 2 / ringHalf,
        ring: ringRadius / ringHalf,
        hairline: true
    });
    const fillMaterial = markingMaterial(tokens.placing, 0, {
        half: ringRadius / ringHalf,
        ring: 0
    });
    const ringHolder = new Container3D({ parent: root });
    const ringMesh = flatOn(ringHolder, ringHalf * 2, ringHalf * 2, ringMaterial);
    const fillMesh = flatOn(ringHolder, ringHalf * 2, ringHalf * 2, fillMaterial);
    fillMesh.position.y = -lift.ring / 2;
    const kitchen = new Container3D({ parent: root });
    const washMaterial = markingMaterial(tokens.kitchen, 0, { half: 1 });
    const inset = ball.radius * wash.inset;
    const washMesh = flatOn(kitchen, table.width - inset * 2, headLine - inset, washMaterial);
    washMesh.position = stage.place(table.width / 2, (headLine + inset) / 2, lift.wash);
    const lineMaterial = markingMaterial(tokens.kitchen, 0, {
        half: 1 / 3,
        hairline: true
    });
    const lineMesh = flatOn(kitchen, table.width - inset * 2, line.width * 3, lineMaterial);
    lineMesh.position = stage.place(table.width / 2, headLine, lift.line);
    const refused = new Container3D({ parent: root });
    const cross = painted(256, 256, (context) => {
        const red = (alpha) => `rgba(${blocked.rgb.join(",")},${alpha})`;
        context.fillStyle = red(blocked.fill);
        context.beginPath();
        context.arc(128, 128, 112, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = red(1);
        context.lineWidth = 22;
        context.stroke();
        context.lineCap = "round";
        context.lineWidth = 26;
        context.beginPath();
        context.moveTo(84, 84);
        context.lineTo(172, 172);
        context.moveTo(172, 84);
        context.lineTo(84, 172);
        context.stroke();
    });
    const crossMaterial = new FlatMaterial({
        baseColorTexture: cross,
        alpha: blocked.alpha,
        alphaMode: "blend"
    });
    crossMaterial.state.depthTest = false;
    flatOn(refused, ball.radius * 2 * blocked.size, ball.radius * 2 * blocked.size, crossMaterial);
    const shown = { ring: 0, grip: 0, kitchen: 0, at: performance.now() / 1000 };
    const toward = (from, to, step) => from + (to - from) * step;
    return {
        show: (placement) => {
            const now = performance.now() / 1000;
            const step = Math.min(1, (now - shown.at) * fade);
            shown.at = now;
            const inHand = placement?.inHand ?? "none";
            const pulse = breath(now, config.glow.period);
            const held = placement?.dragging === true;
            const ringTarget = inHand === "none"
                ? 0
                : held
                    ? ring.held
                    : ring.rest + ring.swing * pulse;
            shown.ring = toward(shown.ring, ringTarget, step);
            shown.grip = toward(shown.grip, held ? 1 : 0, Math.min(1, step * 2));
            shown.kitchen = toward(shown.kitchen, inHand === "kitchen" ? 1 : 0, step);
            ringHolder.visible = shown.ring > 0.01 && placement !== undefined;
            if (placement) {
                ringHolder.position = stage.place(placement.cueBall.x, placement.cueBall.y, lift.ring);
                const size = 1 + (ring.heldSize - 1) * shown.grip;
                ringMesh.scale.set(size, size, size);
                fillMesh.scale.set(size, size, size);
            }
            ringMaterial.alpha = shown.ring;
            fillMaterial.alpha = shown.ring * ring.fill;
            kitchen.visible = shown.kitchen > 0.01;
            washMaterial.alpha = shown.kitchen * wash.alpha;
            lineMaterial.alpha = shown.kitchen * line.alpha;
            const where = placement?.blocked;
            refused.visible = where !== undefined;
            if (where) {
                refused.position = stage.place(where.x, where.y, ball.radius * 2 + lift.ghost);
            }
        }
    };
};
