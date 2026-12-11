/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Shapes PixiJS 3D has no builder for: a profile turned around the vertical axis, used for lamp shades, the bottle, the glass and the ashtray.
import { Geometry3D } from "@pixi/3d";
import { range } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
export const lathe = (profile, segments = 48) => {
    const columns = segments + 1;
    const leans = profile.map((_, index) => {
        const [beforeRadius, beforeHeight] = profile[Math.max(0, index - 1)];
        const [afterRadius, afterHeight] = profile[Math.min(profile.length - 1, index + 1)];
        const [run, rise] = [
            afterRadius - beforeRadius,
            afterHeight - beforeHeight
        ];
        const size = Math.hypot(run, rise) || 1;
        return [rise / size, -run / size];
    });
    const corners = profile.flatMap(([radius, height], ring) => range(columns).map((column) => {
        const angle = (column / segments) * Math.PI * 2;
        const [outward, upward] = leans[ring];
        return {
            at: [radius * Math.cos(angle), height, radius * Math.sin(angle)],
            normal: [outward * Math.cos(angle), upward, outward * Math.sin(angle)],
            uv: [column / segments, ring / (profile.length - 1)]
        };
    }));
    return new Geometry3D({
        positions: new Float32Array(corners.flatMap(({ at }) => at)),
        normals: new Float32Array(corners.flatMap(({ normal }) => normal)),
        uvs: new Float32Array(corners.flatMap(({ uv }) => uv)),
        indices: new Uint32Array(range(profile.length - 1).flatMap((ring) => range(segments).flatMap((column) => {
            const here = ring * columns + column;
            const above = here + columns;
            return [here, above, above + 1, here, above + 1, here + 1];
        })))
    });
};
export const inside = (profile, wall) => [...profile]
    .reverse()
    .map(([radius, height]) => [Math.max(0.0005, radius - wall), height]);
