/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: What surrounds the table in the dark: the hanging lamp, the chalk on the rail and the dust in the light.
import { Container3D, CubeGeometry, Material3D, Mesh3D } from "@pixi/3d";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { fillAir } from "/game/app/scene/air.cf1f7f94a273587faa1e.js";
import { createLampMaker } from "/game/app/scene/lamp.25d4aa29a10c91cd58ed.js";
export const buildHall = (room, extent) => {
    const { hall, lamp } = config;
    const makeLamp = createLampMaker(room);
    const solid = (geometry, material, casts = false) => new Mesh3D({ geometry, material, castShadow: casts, parent: room });
    /* Lamps */
    const spread = [-lamp.spread, 0, lamp.spread];
    const main = makeLamp({
        at: { x: 0, y: lamp.height, z: 0 },
        offsets: spread,
        ceiling: hall.ceiling - lamp.height,
        intensity: lamp.intensity,
        shadows: true
    });
    /* Chalk */
    const chalk = solid(new CubeGeometry({ width: 0.022, height: 0.022, depth: 0.022 }), new Material3D({ baseColor: tokens.chalk, roughness: 0.95 }), true);
    chalk.position.set(extent.halfX - 0.05, extent.railTop + 0.011, 0.47);
    chalk.rotation.y = 0.5;
    fillAir(room, lamp.height + 0.07, lamp.spread);
    return {
        showFixtures: (shown) => {
            if (main.fixture.visible !== shown)
                main.fixture.visible = shown;
        },
        chalk
    };
};
