/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: A hanging billiard lamp: enamel shades on a brass bar with glowing bulbs, and the spot lights they throw.
import { BaseMaterial3D, Container3D, CylinderGeometry, Material3D, Mesh3D, SphereGeometry, SpotLight, TorusGeometry } from "@pixi/3d";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { inside, lathe } from "/game/app/scene/geometry.5ea69a77431f5a9cc1cc.js";
/* ------------------------------------------------------------
   Parts
------------------------------------------------------------ */
const SHADE = [
    [0.2, 0],
    [0.195, 0.022],
    [0.15, 0.085],
    [0.075, 0.15],
    [0.045, 0.172],
    [0.04, 0.215]
];
const makeParts = () => {
    const { lamp } = config;
    return {
        shade: lathe(SHADE),
        lining: lathe(inside(SHADE, 0.004)),
        bulb: new SphereGeometry({
            radius: 0.034,
            widthSegments: 20,
            heightSegments: 14
        }),
        rim: new TorusGeometry({
            radius: 0.2,
            tube: 0.005,
            radialSegments: 10,
            tubularSegments: 48
        }),
        enamel: new Material3D({
            baseColor: tokens.shade,
            roughness: 0.28,
            clearcoat: { roughness: 0.08 }
        }),
        glow: new Material3D({
            baseColor: tokens.shadeLining,
            roughness: 0.6,
            emissive: { color: tokens.lamp, strength: lamp.liningGlow }
        }),
        filament: new Material3D({
            baseColor: tokens.lamp,
            roughness: 0.4,
            emissive: { color: tokens.lamp, strength: lamp.bulbGlow }
        }),
        brass: new Material3D({
            baseColor: tokens.casting,
            metallic: 1,
            roughness: 0.3
        })
    };
};
export const createLampMaker = (room) => {
    const parts = makeParts();
    const { lamp } = config;
    return ({ at, offsets, ceiling, intensity, shadows }) => {
        const fixture = new Container3D({ parent: room, position: at });
        const piece = (geometry, material, parent) => new Mesh3D({
            geometry,
            material,
            castShadow: false,
            receiveShadow: false,
            parent
        });
        const rod = (length, radius) => new CylinderGeometry({
            radiusTop: radius,
            radiusBottom: radius,
            height: length,
            radialSegments: 12
        });
        const span = Math.max(...offsets) - Math.min(...offsets);
        const barHeight = 0.36;
        if (span > 0) {
            const bar = piece(rod(span + 0.24, 0.011), parts.brass, fixture);
            bar.rotation.x = Math.PI / 2;
            bar.position.set(0, barHeight, (Math.max(...offsets) + Math.min(...offsets)) / 2);
        }
        const hangers = span > 0 ? [-span / 4, span / 4] : [0];
        hangers.forEach((along) => {
            const drop = piece(rod(ceiling - barHeight, 0.006), parts.brass, fixture);
            drop.position.set(0, barHeight + (ceiling - barHeight) / 2, along);
        });
        offsets.forEach((along) => {
            const head = new Container3D({
                parent: fixture,
                position: { x: 0, y: 0, z: along }
            });
            piece(parts.shade, parts.enamel, head);
            piece(parts.lining, parts.glow, head);
            piece(parts.rim, parts.brass, head);
            piece(parts.bulb, parts.filament, head).position.y = 0.07;
            piece(rod(barHeight - 0.215, 0.007), parts.brass, head).position.y =
                0.215 + (barHeight - 0.215) / 2;
            if (intensity > 0) {
                const light = new SpotLight({
                    color: tokens.lamp,
                    intensity,
                    range: lamp.range,
                    coneAngle: lamp.coneAngle,
                    penumbra: lamp.penumbra,
                    castShadow: shadows,
                    shadow: { bias: lamp.bias, normalBias: lamp.normalBias },
                    position: { x: at.x, y: at.y + 0.07, z: at.z + along + 0.001 },
                    parent: room
                });
                light.lookAt({ x: at.x, y: at.y - 1, z: at.z + along });
            }
        });
        return { fixture };
    };
};
