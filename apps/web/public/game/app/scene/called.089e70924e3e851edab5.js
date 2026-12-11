/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Calling the pocket for the 8 on the table itself: faint brass discs breathing over every pocket while a call is still to be made, a brighter disc under the pointer, and the chalk moved to the rail beside the called pocket, as a player marks one.
import { FlatMaterial, Mesh3D, PlaneGeometry } from "@pixi/3d";
import { Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { breath } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
export const createCalled = (stage, table, extent, chalk) => {
    const { rings, chalkRail, ease } = config.calling;
    const railMiddle = extent.halfX - table.width / 2 - chalkRail.inset;
    const home = {
        position: { x: chalk.position.x, y: chalk.position.y, z: chalk.position.z },
        turn: chalk.rotation.y
    };
    const disc = (() => {
        const canvas = document.createElement("canvas");
        canvas.width = 128;
        canvas.height = 128;
        const context = canvas.getContext("2d");
        if (context) {
            const fill = context.createRadialGradient(64, 64, 0, 64, 64, 64);
            fill.addColorStop(0, "rgba(255,255,255,1)");
            fill.addColorStop(rings.solid, "rgba(255,255,255,1)");
            fill.addColorStop(1, "rgba(255,255,255,0)");
            context.fillStyle = fill;
            context.fillRect(0, 0, 128, 128);
        }
        return Texture.from(canvas);
    })();
    const marks = table.pockets.map((pocket) => {
        const material = new FlatMaterial({
            baseColor: tokens.called,
            baseColorTexture: disc,
            alpha: 0,
            alphaMode: "blend"
        });
        material.state.depthTest = false;
        const across = pocket.radius * rings.size * 2;
        const mesh = new Mesh3D({
            geometry: new PlaneGeometry({ width: across, height: across }),
            material,
            castShadow: false,
            receiveShadow: false,
            parent: stage.view.root
        });
        mesh.rotation.x = -Math.PI / 2;
        mesh.position = stage.place(pocket.x, pocket.y, extent.railTop + rings.lift);
        mesh.visible = false;
        return { id: pocket.id, mesh, material, shown: 0 };
    });
    const besidePocket = (id) => {
        const pocket = table.pockets.find((each) => each.id === id);
        if (!pocket)
            return home;
        const left = pocket.x < table.width / 2;
        const x = left ? -railMiddle : table.width + railMiddle;
        const side = Math.abs(pocket.y - table.length / 2) < 0.01;
        const y = side
            ? table.length / 2 + chalkRail.fromSide
            : pocket.y < table.length / 2
                ? chalkRail.fromCorner
                : table.length - chalkRail.fromCorner;
        return {
            position: stage.place(x, y, extent.railTop + chalkRail.lift),
            turn: (left ? -1 : 1) * chalkRail.turn
        };
    };
    const clock = { at: performance.now() / 1000 };
    return {
        show: ({ due, hovered, called }) => {
            const now = performance.now() / 1000;
            const step = Math.min(1, (now - clock.at) * ease);
            clock.at = now;
            const pulse = breath(now, config.glow.period);
            const swell = 1 + config.glow.swell * pulse;
            marks.forEach((mark) => {
                const open = due && called === undefined;
                const target = !open
                    ? 0
                    : hovered === mark.id
                        ? rings.hover
                        : rings.rest + rings.swing * pulse;
                mark.shown += (target - mark.shown) * step;
                mark.material.alpha = mark.shown;
                mark.mesh.visible = mark.shown > 0.01;
                mark.mesh.scale.set(swell, swell, swell);
            });
            const goal = called ? besidePocket(called) : home;
            const { position } = chalk;
            chalk.position = {
                x: position.x + (goal.position.x - position.x) * step,
                y: position.y + (goal.position.y - position.y) * step,
                z: position.z + (goal.position.z - position.z) * step
            };
            chalk.rotation.y += (goal.turn - chalk.rotation.y) * step;
        }
    };
};
export const pocketWhere = (stage, table, extent, id) => {
    const pocket = table.pockets.find((each) => each.id === id);
    if (!pocket)
        return undefined;
    const at = stage.screenOf(stage.place(pocket.x, pocket.y, extent.railTop));
    const centre = stage.screenOf(stage.place(table.width / 2, table.length / 2, extent.railTop));
    if (!at || !centre)
        return undefined;
    const { width, height } = stage.app.canvas.getBoundingClientRect();
    const across = (at.x - centre.x) / Math.max(1, width);
    const down = (at.y - centre.y) / Math.max(1, height);
    const kind = Math.abs(pocket.y - table.length / 2) < 0.01 ? "side" : "corner";
    const { middle } = config.calling;
    return {
        depth: down < -middle ? "far" : down > middle ? "near" : "middle",
        side: across < -middle ? "left" : across > middle ? "right" : "middle",
        kind
    };
};
