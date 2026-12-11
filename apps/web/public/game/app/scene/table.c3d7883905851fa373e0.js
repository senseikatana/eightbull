/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The table as an object in the room: cloth bed, cushions cut to the pocket jaws, wooden rails with sights, pockets with rims, apron, legs, floor and the lamp above.
import { Container3D, CubeGeometry, Geometry3D, Material3D, Mesh3D, PlaneGeometry, SphereGeometry, TorusGeometry } from "@pixi/3d";
import { CanvasSource, Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { range } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { lathe } from "/game/app/scene/geometry.5ea69a77431f5a9cc1cc.js";
import { feltBit, leatherBit, weaveBit, woodGrainBit } from "/game/app/scene/shaders.3b42aedba20cf39942f2.js";
const signedArea = (points) => points.reduce((total, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return total + x * nextY - nextX * y;
}, 0) / 2;
const prism = (stage, outline, bottom, top) => {
    const points = signedArea(outline) < 0 ? [...outline].reverse() : outline;
    const count = points.length;
    const lid = points.map(([x, y]) => stage.place(x, y, top));
    const walls = points.flatMap(([x, y], index) => {
        const [nextX, nextY] = points[(index + 1) % count];
        const [runX, runY] = [nextX - x, nextY - y];
        const size = Math.hypot(runX, runY) || 1;
        const out = { x: runY / size, y: 0, z: runX / size };
        return [
            { at: stage.place(x, y, top), out },
            { at: stage.place(nextX, nextY, top), out },
            { at: stage.place(nextX, nextY, bottom), out },
            { at: stage.place(x, y, bottom), out }
        ];
    });
    return new Geometry3D({
        positions: new Float32Array([
            ...lid.flatMap((point) => [point.x, point.y, point.z]),
            ...walls.flatMap(({ at }) => [at.x, at.y, at.z])
        ]),
        normals: new Float32Array([
            ...lid.flatMap(() => [0, 1, 0]),
            ...walls.flatMap(({ out }) => [out.x, out.y, out.z])
        ]),
        uvs: new Float32Array([
            ...points.flatMap(([x, y]) => [x * 4, y * 4]),
            ...walls.flatMap((_, index) => [index % 4 < 2 ? 0 : 1, index % 2])
        ]),
        indices: new Uint32Array([
            ...range(count - 2).flatMap((index) => [0, index + 2, index + 1]),
            ...range(count).flatMap((side) => {
                const base = count + side * 4;
                return [base, base + 2, base + 1, base, base + 3, base + 2];
            })
        ])
    });
};
/* ------------------------------------------------------------
   Rails and cushions
------------------------------------------------------------ */
const RAILS = [
    ["3", "2", "4"],
    ["6", "5", "7"],
    ["15", "16", "14"],
    ["12", "13", "11"],
    ["18", "1", "17"],
    ["9", "8", "10"]
];
const flat = (point) => [point[0], point[1]];
/* ------------------------------------------------------------
   Facets
------------------------------------------------------------ */
const minus = (a, b) => ({
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z
});
const crossOf = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
});
const middleOf = (points) => ({
    x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
    y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
    z: points.reduce((sum, { z }) => sum + z, 0) / points.length
});
const facets = (faces) => {
    const core = middleOf(faces.flat());
    const turned = faces.map((face) => {
        const lean = crossOf(minus(face[1], face[0]), minus(face[2], face[0]));
        const away = minus(middleOf(face), core);
        const outward = lean.x * away.x + lean.y * away.y + lean.z * away.z > 0;
        const size = Math.hypot(lean.x, lean.y, lean.z) || 1;
        const sign = outward ? 1 : -1;
        return {
            points: outward ? face : [...face].reverse(),
            normal: [
                (lean.x / size) * sign,
                (lean.y / size) * sign,
                (lean.z / size) * sign
            ]
        };
    });
    const starts = turned.map((_, index) => turned.slice(0, index).reduce((sum, { points }) => sum + points.length, 0));
    return new Geometry3D({
        positions: new Float32Array(turned.flatMap(({ points }) => points.flatMap(({ x, y, z }) => [x, y, z]))),
        normals: new Float32Array(turned.flatMap(({ points, normal }) => points.flatMap(() => normal))),
        uvs: new Float32Array(turned.flatMap(({ points }) => points.flatMap(({ x, z }) => [x, z]))),
        indices: new Uint32Array(turned.flatMap(({ points }, face) => range(points.length - 2).flatMap((index) => [
            starts[face],
            starts[face] + index + 1,
            starts[face] + index + 2
        ])))
    });
};
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const roundedBox = (halfX, halfY, round) => ([x, y]) => {
    const [overX, overY] = [
        Math.abs(x) - halfX + round,
        Math.abs(y) - halfY + round
    ];
    return (Math.hypot(Math.max(overX, 0), Math.max(overY, 0)) +
        Math.min(Math.max(overX, overY), 0) -
        round);
};
const roundedOutline = (halfX, halfY, round, steps) => [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1]
].flatMap(([signX, signY], corner) => range(steps + 1).map((step) => {
    const angle = ((corner + step / steps) * Math.PI) / 2;
    return [
        signX * (halfX - round) + round * Math.cos(angle),
        signY * (halfY - round) + round * Math.sin(angle)
    ];
}));
const frameGeometry = (stage, ring, slope, bottom, top) => {
    const count = ring.length;
    const corners = ring.flatMap(({ inner, outer }) => {
        const [outX, outY] = slope(outer);
        const up = { x: 0, y: 1, z: 0 };
        const out = { x: outX, y: 0, z: -outY };
        return [
            { at: stage.place(inner[0], inner[1], top), normal: up },
            { at: stage.place(outer[0], outer[1], top), normal: up },
            { at: stage.place(outer[0], outer[1], top), normal: out },
            { at: stage.place(outer[0], outer[1], bottom), normal: out }
        ];
    });
    return new Geometry3D({
        positions: new Float32Array(corners.flatMap(({ at }) => [at.x, at.y, at.z])),
        normals: new Float32Array(corners.flatMap(({ normal }) => [normal.x, normal.y, normal.z])),
        uvs: new Float32Array(corners.flatMap(({ at }) => [at.x, at.z])),
        indices: new Uint32Array(range(count).flatMap((index) => {
            const [here, next] = [index * 4, ((index + 1) % count) * 4];
            return [here, here + 1, next + 1, here, next + 1, next];
        }))
    });
};
const sweepGeometry = (stage, ring, runs, closed) => {
    const spans = closed ? ring.length : ring.length - 1;
    const strips = runs.map((run) => {
        const leans = run.map((_, index) => {
            const [beforeOut, beforeUp] = run[Math.max(0, index - 1)];
            const [afterOut, afterUp] = run[Math.min(run.length - 1, index + 1)];
            const [across, rise] = [afterOut - beforeOut, afterUp - beforeUp];
            const size = Math.hypot(across, rise) || 1;
            return [-rise / size, across / size];
        });
        return ring.map(({ at, out }) => run.map(([offset, height], index) => ({
            at: stage.place(at[0] + out[0] * offset, at[1] + out[1] * offset, height),
            normal: [
                out[0] * leans[index][0],
                leans[index][1],
                -out[1] * leans[index][0]
            ]
        })));
    });
    const starts = strips.map((_, index) => strips
        .slice(0, index)
        .reduce((sum, strip) => sum + strip.length * strip[0].length, 0));
    const corners = strips.flatMap((strip) => strip.flat());
    const probe = strips[0];
    const facing = range(spans)
        .map((index) => {
        const [a, b, c] = [
            probe[index][0],
            probe[(index + 1) % ring.length][0],
            probe[index][1]
        ];
        const lean = crossOf(minus(b.at, a.at), minus(c.at, a.at));
        return lean.x * a.normal[0] + lean.y * a.normal[1] + lean.z * a.normal[2];
    })
        .reduce((sum, value) => sum + value, 0);
    const forward = facing > 0;
    return new Geometry3D({
        positions: new Float32Array(corners.flatMap(({ at }) => [at.x, at.y, at.z])),
        normals: new Float32Array(corners.flatMap(({ normal }) => normal)),
        uvs: new Float32Array(corners.flatMap(({ at }) => [at.x, at.z])),
        indices: new Uint32Array(strips.flatMap((strip, run) => {
            const rows = strip[0].length;
            return range(spans).flatMap((index) => range(rows - 1).flatMap((row) => {
                const here = starts[run] + index * rows + row;
                const next = starts[run] + ((index + 1) % ring.length) * rows + row;
                return forward
                    ? [here, next, here + 1, next, next + 1, here + 1]
                    : [here, here + 1, next, next, here + 1, next + 1];
            }));
        }))
    });
};
const fanGeometry = (stage, hub, loop, height) => {
    const points = [hub, ...loop].map(([x, y]) => stage.place(x, y, height));
    const lean = crossOf(minus(points[1], points[0]), minus(points[2], points[0]));
    const count = loop.length;
    return new Geometry3D({
        positions: new Float32Array(points.flatMap(({ x, y, z }) => [x, y, z])),
        normals: new Float32Array(points.flatMap(() => [0, 1, 0])),
        uvs: new Float32Array(points.flatMap(({ x, z }) => [x, z])),
        indices: new Uint32Array(range(count).flatMap((index) => {
            const [here, next] = [index + 1, ((index + 1) % count) + 1];
            return lean.y > 0 ? [0, here, next] : [0, next, here];
        }))
    });
};
const scaled = (a, by) => ({
    x: a.x * by,
    y: a.y * by,
    z: a.z * by
});
const plus = (a, b) => ({
    x: a.x + b.x,
    y: a.y + b.y,
    z: a.z + b.z
});
const unitOf = (a) => {
    const size = Math.hypot(a.x, a.y, a.z) || 1;
    return scaled(a, 1 / size);
};
const dotOf = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const skinGeometry = (grid, outward) => {
    const [rows, columns] = [grid.length, grid[0].length];
    const knots = grid.flatMap((row, i) => row.map(({ at, normal }, j) => {
        if (normal)
            return { at, normal };
        const across = minus(grid[Math.min(rows - 1, i + 1)][j].at, grid[Math.max(0, i - 1)][j].at);
        const along = minus(row[Math.min(columns - 1, j + 1)].at, row[Math.max(0, j - 1)].at);
        const lean = unitOf(crossOf(across, along));
        return {
            at,
            normal: dotOf(lean, outward(at)) < 0 ? scaled(lean, -1) : lean
        };
    }));
    const facing = range(rows - 1)
        .flatMap((i) => range(columns - 1).map((j) => {
        const [a, b, c] = [
            knots[i * columns + j],
            knots[(i + 1) * columns + j],
            knots[i * columns + j + 1]
        ];
        return dotOf(crossOf(minus(b.at, a.at), minus(c.at, a.at)), a.normal);
    }))
        .reduce((sum, value) => sum + value, 0);
    return new Geometry3D({
        positions: new Float32Array(knots.flatMap(({ at }) => [at.x, at.y, at.z])),
        normals: new Float32Array(knots.flatMap(({ normal }) => [normal.x, normal.y, normal.z])),
        uvs: new Float32Array(knots.flatMap(({ at }) => [at.x, at.z])),
        indices: new Uint32Array(range(rows - 1).flatMap((i) => range(columns - 1).flatMap((j) => {
            const here = i * columns + j;
            const next = here + columns;
            return facing > 0
                ? [here, next, here + 1, next, next + 1, here + 1]
                : [here, here + 1, next, next, here + 1, next + 1];
        })))
    });
};
const tubeGrid = (path, radius, side, around = 14, section = () => 1) => path.map((at, index) => {
    const run = unitOf(minus(path[Math.min(path.length - 1, index + 1)], path[Math.max(0, index - 1)]));
    const flank = unitOf(crossOf(run, side));
    const other = unitOf(crossOf(run, flank));
    return range(around + 1).map((step) => {
        const angle = (step / around) * Math.PI * 2;
        const normal = plus(scaled(flank, Math.cos(angle)), scaled(other, Math.sin(angle)));
        return {
            at: plus(at, scaled(normal, radius(index) * section(angle))),
            normal
        };
    });
});
const smoothPath = (points, steps) => range(steps + 1).map((step) => {
    const place = (step / steps) * (points.length - 1);
    const index = Math.min(points.length - 2, Math.floor(place));
    const within = place - index;
    const [before, from, to, after] = [
        points[Math.max(0, index - 1)],
        points[index],
        points[index + 1],
        points[Math.min(points.length - 1, index + 2)]
    ];
    return from.map((value, lane) => 0.5 *
        (2 * value +
            (to[lane] - before[lane]) * within +
            (2 * before[lane] - 5 * value + 4 * to[lane] - after[lane]) *
                within ** 2 +
            (3 * value - before[lane] - 3 * to[lane] + after[lane]) * within ** 3));
});
/* ------------------------------------------------------------
   Table
------------------------------------------------------------ */
const netTexture = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (context) {
        context.strokeStyle = tokens.netPaint;
        context.lineWidth = 15;
        range(10).forEach((line) => {
            const offset = (line - 4) * 64;
            context.beginPath();
            context.moveTo(offset, 0);
            context.lineTo(offset + 256, 256);
            context.moveTo(offset + 256, 0);
            context.lineTo(offset, 256);
            context.stroke();
        });
        context.fillStyle = tokens.netPaint;
        context.fillRect(0, 0, 256, 14);
        context.fillRect(0, 236, 256, 20);
    }
    return new Texture({
        source: new CanvasSource({
            resource: canvas,
            autoGenerateMipmaps: true,
            scaleMode: "linear",
            mipmapFilter: "linear",
            addressMode: "repeat"
        })
    });
};
export const buildTableScene = (stage, table, specs) => {
    const room = new Container3D({ parent: stage.view.root });
    const { table: shape } = config;
    const cushionTop = specs.cushionHeight + 0.004;
    const railTop = cushionTop + shape.railLift;
    const reach = specs.cushionWidth + shape.railWidth;
    const byId = Object.fromEntries(table.linear.map((part) => [part.id, part]));
    const felted = (colour) => {
        const fabric = new Material3D({
            baseColor: colour,
            roughness: 1,
            sheen: { color: tokens.clothSheen, roughness: 0.8 },
            extraBits: [feltBit]
        });
        fabric.data.uFelt = [...shape.felt];
        return fabric;
    };
    const cloth = felted(tokens.cloth);
    const grained = (colour, gloss) => {
        const timber = new Material3D({
            baseColor: colour,
            roughness: 0.45,
            clearcoat: { factor: gloss, roughness: 0.16 },
            extraBits: [woodGrainBit]
        });
        timber.data.uGrain = [
            table.width / 2 + specs.cushionWidth,
            table.length / 2 + specs.cushionWidth,
            shape.grainRings,
            shape.grainPores
        ];
        timber.data.uGrainTone = [...tokens.railGrain, shape.grainRough];
        return timber;
    };
    const wood = grained(tokens.rail, 0.85);
    const apron = grained(tokens.apron, 0.85);
    const hidden = (roughness, coat, doubleSided) => {
        const skin = new Material3D({
            baseColor: tokens.leather,
            roughness,
            clearcoat: { factor: coat, roughness: 0.3 },
            doubleSided,
            extraBits: [leatherBit]
        });
        skin.data.uLeather = [...shape.leatherGrain, 0];
        return skin;
    };
    const hide = hidden(0.44, 0.4, true);
    const emblem = new SphereGeometry({
        radius: 0.03,
        widthSegments: 20,
        heightSegments: 14
    });
    const webbing = new Material3D({
        baseColorTexture: netTexture(),
        roughness: 0.6,
        alphaMode: "mask",
        doubleSided: true
    });
    const leather = hide;
    const lining = hidden(0.82, 0, true);
    const sockLeather = new Material3D({
        baseColor: tokens.leather,
        roughness: 0.96
    });
    const sock = lathe([
        [shape.sock.rim, shape.sock.lip],
        ...shape.net.map(([radius, height], index) => [
            index === shape.net.length - 1 ? radius : radius + shape.sock.wall,
            height - (index === 0 ? 0 : shape.sock.wall)
        ])
    ], 28);
    const cushionCloth = felted(tokens.cushion);
    const casting = new Material3D({
        baseColor: tokens.casting,
        metallic: 1,
        roughness: 0.32
    });
    const brass = new Material3D({
        baseColor: tokens.sight,
        roughness: 0.22,
        iridescence: { ior: 1.6 },
        clearcoat: { roughness: 0.05 },
        doubleSided: true
    });
    const floor = new Material3D({
        baseColor: tokens.floor,
        roughness: 0.95,
        extraBits: [weaveBit]
    });
    floor.data.uWeave = [...shape.carpetWeave];
    floor.data.uFade = [...shape.carpetFade, shape.weaveNear * 3, 0];
    const solid = (geometry, material, casts = true) => new Mesh3D({ geometry, material, castShadow: casts, parent: room });
    RAILS.forEach(([railId, nearId, farId]) => {
        const [rail, near, far] = [byId[railId], byId[nearId], byId[farId]];
        const [noseNear, noseFar] = [flat(rail.from), flat(rail.to)];
        const [backNear, backFar] = [flat(near.from), flat(far.from)];
        const under = (nose, back) => [
            nose[0] + (back[0] - nose[0]) * shape.cushionUnder,
            nose[1] + (back[1] - nose[1]) * shape.cushionUnder
        ];
        const at = ([x, y], height) => stage.place(x, y, height);
        const [underNear, underFar] = [
            under(noseNear, backNear),
            under(noseFar, backFar)
        ];
        const nose = specs.cushionHeight;
        const between = (from, to, share) => [
            from[0] + (to[0] - from[0]) * share,
            from[1] + (to[1] - from[1]) * share
        ];
        const section = (noseAt, backAt) => shape.cushion.map(([share, height]) => at(between(noseAt, backAt, share), height * nose));
        const [nearSection, farSection] = [
            section(noseNear, backNear),
            section(noseFar, backFar)
        ];
        const core = middleOf([...nearSection, ...farSection]);
        solid(skinGeometry([nearSection, farSection].map((row) => row.map((point) => ({ at: point }))), (point) => minus(point, core)), cushionCloth);
        solid(facets([
            [nearSection, at(backNear, 0)],
            [farSection, at(backFar, 0)]
        ].flatMap(([row, foot]) => range(row.length - 1).map((index) => [
            foot,
            row[index],
            row[index + 1]
        ]))), cushionCloth);
    });
    const centre = [table.width / 2, table.length / 2];
    const [halfX, halfY] = [table.width / 2 + reach, table.length / 2 + reach];
    const edge = roundedBox(halfX, halfY, shape.cornerRound);
    const fromCentre = ([x, y]) => [x - centre[0], y - centre[1]];
    const bearing = (point) => {
        const [x, y] = fromCentre(point);
        return Math.atan2(y, x);
    };
    const slope = (point) => {
        const [x, y] = fromCentre(point);
        const [riseX, riseY] = [
            edge([x + 0.001, y]) - edge([x - 0.001, y]),
            edge([x, y + 0.001]) - edge([x, y - 0.001])
        ];
        const size = Math.hypot(riseX, riseY) || 1;
        return [riseX / size, riseY / size];
    };
    const cast = (from, toward) => {
        const [runX, runY] = [toward[0] - from[0], toward[1] - from[1]];
        const size = Math.hypot(runX, runY) || 1;
        const at = (reach) => [
            from[0] + (runX / size) * reach,
            from[1] + (runY / size) * reach
        ];
        const [, far] = range(30).reduce(([near, beyond]) => {
            const middle = (near + beyond) / 2;
            return edge(fromCentre(at(middle))) < 0
                ? [middle, beyond]
                : [near, middle];
        }, [0, 1.5]);
        return at(far);
    };
    const spans = RAILS.map(([, nearId, farId]) => {
        const [near, far] = [flat(byId[nearId].from), flat(byId[farId].from)];
        return wrap(bearing(far) - bearing(near)) > 0 ? [near, far] : [far, near];
    }).sort(([nearA, farA], [nearB, farB]) => bearing([(nearA[0] + farA[0]) / 2, (nearA[1] + farA[1]) / 2]) -
        bearing([(nearB[0] + farB[0]) / 2, (nearB[1] + farB[1]) / 2]));
    const collars = spans.map(([, leave], index) => {
        const [arrive] = spans[(index + 1) % spans.length];
        const gap = [(leave[0] + arrive[0]) / 2, (leave[1] + arrive[1]) / 2];
        const pocket = table.pockets.reduce((best, next) => Math.hypot(next.x - gap[0], next.y - gap[1]) <
            Math.hypot(best.x - gap[0], best.y - gap[1])
            ? next
            : best);
        const hub = [pocket.x, pocket.y];
        const [offX, offY] = fromCentre(hub);
        const anchor = [
            hub[0] - Math.sign(offX) * shape.collarAnchor,
            hub[1] - (Math.abs(offY) < 0.1 ? 0 : Math.sign(offY)) * shape.collarAnchor
        ];
        const angleOf = (point) => Math.atan2(point[1] - hub[1], point[0] - hub[0]);
        const spread = (point) => Math.hypot(point[0] - hub[0], point[1] - hub[1]);
        const outward = Math.atan2(hub[1] - anchor[1], hub[0] - anchor[0]);
        const sweep = wrap(outward - angleOf(leave)) + wrap(angleOf(arrive) - outward);
        const bulged = (along) => {
            const straight = spread(leave) + (spread(arrive) - spread(leave)) * along;
            return (straight +
                Math.max(0, pocket.radius - straight) * Math.sin(Math.PI * along));
        };
        const around = (turn, along) => {
            const angle = angleOf(leave) + turn * along;
            return [
                hub[0] + bulged(along) * Math.cos(angle),
                hub[1] + bulged(along) * Math.sin(angle)
            ];
        };
        const squared = (inner) => {
            const out = slope(cast(anchor, inner));
            return cast(inner, [inner[0] + out[0], inner[1] + out[1]]);
        };
        const pairs = range(shape.collarSteps + 1).map((step) => {
            const inner = around(sweep, step / shape.collarSteps);
            const ends = step === 0 || step === shape.collarSteps;
            return { inner, outer: ends ? squared(inner) : cast(anchor, inner) };
        });
        const inward = sweep - Math.sign(sweep) * Math.PI * 2;
        return {
            hub,
            radius: pocket.radius,
            sweep,
            pairs,
            mouth: range(shape.collarSteps + 1).map((step) => around(inward, step / shape.collarSteps))
        };
    });
    const ring = collars.flatMap(({ pairs }) => pairs);
    const toward = (from, to) => {
        const [runX, runY] = [to[0] - from[0], to[1] - from[1]];
        const size = Math.hypot(runX, runY) || 1;
        return [runX / size, runY / size];
    };
    /* Rails */
    collars.forEach((collar, index) => {
        const next = collars[(index + 1) % collars.length];
        solid(frameGeometry(stage, [collar.pairs[collar.pairs.length - 1], next.pairs[0]], slope, railTop, railTop), wood);
    });
    const round = shape.bullnose;
    const blind = shape.blind;
    const nosing = [
        ...range(5).map((step) => {
            const angle = (step / 4) * (Math.PI / 2);
            return [round * Math.sin(angle), railTop - round * (1 - Math.cos(angle))];
        }),
        [round, railTop - 0.017]
    ];
    const edgeStations = ring.map(({ outer }) => ({
        at: outer,
        out: slope(outer)
    }));
    solid(sweepGeometry(stage, edgeStations, [
        nosing,
        [
            [round, railTop - 0.017],
            [round - 0.003, railTop - 0.019],
            [round - 0.003, railTop - 0.023],
            [round, railTop - 0.025]
        ],
        [
            [round, railTop - 0.025],
            [round, -blind + 0.016]
        ],
        [
            [round, -blind + 0.016],
            [round + 0.004, -blind + 0.013],
            [round + 0.004, -blind + 0.004],
            [round - 0.003, -blind]
        ],
        [
            [round - 0.003, -blind],
            [round - shape.blindReturn, -blind]
        ]
    ], true), wood);
    spans.forEach(([near, far]) => solid(sweepGeometry(stage, [near, far].map((at) => ({
        at,
        out: toward([(near[0] + far[0]) / 2, (near[1] + far[1]) / 2], centre)
    })), [
        [
            [0, railTop],
            [0, cushionTop - 0.004]
        ]
    ], false), wood, false));
    /* Bed */
    solid(fanGeometry(stage, centre, collars.flatMap(({ mouth }) => mouth), 0), cloth);
    /* Pockets */
    const nets = collars.map((collar) => {
        const facing = (points) => points.map((at) => ({ at, out: toward(at, collar.hub) }));
        solid(sweepGeometry(stage, facing(collar.mouth), [
            [
                [0, 0],
                [0, -shape.slate]
            ]
        ], false), lining, false);
        solid(sweepGeometry(stage, facing(collar.pairs.map(({ inner }) => inner)), [
            [
                [-0.007, railTop + 0.001],
                [-0.003, railTop - 0.006],
                [0, railTop - 0.016],
                [0.003, -shape.chute]
            ]
        ], false), lining, false);
        solid(sweepGeometry(stage, facing(collar.mouth), [
            [
                [0.001, -shape.slate],
                [0.001, -shape.chuteBack]
            ]
        ], false), lining, false);
        const [offX, offY] = fromCentre(collar.hub);
        const band = shape.iron;
        const ironLine = smoothPath(collar.pairs.map(({ inner }) => {
            const spread = Math.hypot(inner[0] - collar.hub[0], inner[1] - collar.hub[1]);
            const push = (spread + band.out) / spread;
            return [
                collar.hub[0] + (inner[0] - collar.hub[0]) * push,
                collar.hub[1] + (inner[1] - collar.hub[1]) * push
            ];
        }), band.steps);
        const ironRun = ironLine.reduce((runs, point, index) => [
            ...runs,
            index === 0
                ? 0
                : runs[index - 1] +
                    Math.hypot(point[0] - ironLine[index - 1][0], point[1] - ironLine[index - 1][1])
        ], []);
        const ironLength = ironRun[ironRun.length - 1];
        solid(skinGeometry(tubeGrid(ironLine.map(([x, y]) => stage.place(x, y, railTop + band.lift)), (index) => {
            const fromEnd = Math.min(ironRun[index], ironLength - ironRun[index]) / band.tube;
            return (band.tube *
                (fromEnd >= 1
                    ? 1
                    : Math.sqrt(Math.max(0.0004, 1 - (1 - fromEnd) ** 2))));
        }, { x: 0, y: 1, z: 0 }, 20), (point) => minus(point, stage.place(collar.hub[0], collar.hub[1], railTop))), leather);
        const corner = Math.abs(offY) > 0.1;
        const flap = corner ? shape.shield.corner : shape.shield.side;
        const count = collar.pairs.length;
        const hubPlace = stage.place(collar.hub[0], collar.hub[1], -0.25);
        const eased = (from, to, value) => {
            const along = Math.min(1, Math.max(0, (value - from) / (to - from)));
            return along * along * (3 - 2 * along);
        };
        const first = corner ? flap.wing : 0;
        const last = count - 1 - first;
        if (first > 0) {
            [collar.pairs.slice(0, first + 1), collar.pairs.slice(last)].forEach((wing) => solid(skinGeometry(wing.map(({ inner, outer }) => [inner, outer].map((point) => ({
                at: stage.place(point[0], point[1], railTop),
                normal: { x: 0, y: 1, z: 0 }
            }))), () => ({ x: 0, y: 1, z: 0 })), wood));
        }
        const lobe = (along, at, width) => Math.exp(-(((along - at) / width) ** 2));
        solid(skinGeometry(range(last - first + 3).map((step) => {
            const slot = first - 1 + step;
            const index = Math.min(last, Math.max(first, slot));
            const buried = slot !== index;
            const { inner, outer } = collar.pairs[index];
            const along = (index - first) / (last - first);
            const out = toward(collar.hub, outer);
            const taper = eased(0, 0.07, along) * eased(1, 0.93, along);
            const hang = taper * (0.5 + 0.5 * lobe(along, 0.5, 0.3));
            const drop = 0.03 + (flap.drop - 0.03) * hang;
            const tuck = buried ? -0.006 : 0.0025;
            const sink = buried ? -0.006 : 0;
            const at = (push, height) => ({
                at: stage.place(outer[0] + out[0] * (tuck + push * taper), outer[1] + out[1] * (tuck + push * taper), height + sink)
            });
            const across = (share, lift) => ({
                at: stage.place(inner[0] + (outer[0] - inner[0]) * share, inner[1] + (outer[1] - inner[1]) * share, railTop + 0.0006 + lift * taper + sink)
            });
            return [
                across(0, 0),
                across(0.3, 0.0035),
                across(0.7, 0.004),
                across(0.94, 0.003),
                at(0.006, railTop + 0.0015),
                at(0.013, railTop - 0.004),
                at(0.015, railTop - 0.013),
                at(0.012, railTop - 0.022),
                at(0.008, railTop - 0.028),
                at(0.011, -drop * 0.3),
                at(0.013, -drop * 0.62),
                at(0.011, -drop * 0.9),
                at(0.004, -drop)
            ];
        }), (point) => minus(point, hubPlace)), hide);
        const lean = corner
            ? [Math.sign(offX) * Math.SQRT1_2, Math.sign(offY) * Math.SQRT1_2]
            : [Math.sign(offX), 0];
        const rest = [
            collar.hub[0] + lean[0] * flap.offset,
            collar.hub[1] + lean[1] * flap.offset
        ];
        solid(lathe(shape.net, 28), webbing).position = stage.place(rest[0], rest[1], 0);
        solid(sock, sockLeather, false).position = stage.place(rest[0], rest[1], 0);
        return { hub: collar.hub, rest };
    });
    /* Sights */
    const diamond = (x, y, alongX) => {
        const [long, short] = [shape.sightLong / 2, shape.sightShort / 2];
        const [reachX, reachY] = alongX ? [long, short] : [short, long];
        solid(prism(stage, [
            [x - reachX, y],
            [x, y - reachY],
            [x + reachX, y],
            [x, y + reachY]
        ], railTop - 0.001, railTop + 0.0005), brass, false);
    };
    const offset = specs.cushionWidth + shape.railWidth / 2;
    [1, 2, 3, 5, 6, 7]
        .map((step) => (table.length * step) / 8)
        .forEach((mark) => {
        diamond(-offset, mark, false);
        diamond(table.width + offset, mark, false);
    });
    [1, 2, 3]
        .map((step) => (table.width * step) / 4)
        .forEach((mark) => {
        diamond(mark, -offset, true);
        diamond(mark, table.length + offset, true);
    });
    /* Cabinet */
    const body = shape.cabinet;
    const [topX, topZ] = [halfX - body.topInset, halfY - body.topInset];
    const [lowX, lowZ] = [halfX - body.sideInset, halfY - body.endInset];
    const topY = -blind + 0.004;
    const lowY = (along, arch) => topY - body.depth + arch * Math.sin(Math.PI * along) ** 1.4;
    const mix = (from, to, along) => from + (to - from) * along;
    const boardAt = body.board.drop / body.depth;
    solid(new CubeGeometry({
        width: (mix(topX, lowX, boardAt) - body.board.gap) * 2,
        height: body.board.thick,
        depth: (mix(topZ, lowZ, boardAt) - body.board.gap) * 2
    }), new Material3D({ baseColor: tokens.underside, roughness: 1 })).position.set(0, topY - body.board.drop, 0);
    const panels = [
        ...[-1, 1].map((side) => ({
            outward: { x: side, y: 0, z: 0 },
            arch: body.sideArch,
            top: (along) => ({
                x: side * topX,
                y: topY,
                z: mix(-topZ, topZ, along)
            }),
            low: (along) => ({
                x: side * lowX,
                y: lowY(along, body.sideArch),
                z: mix(-lowZ, lowZ, along)
            })
        })),
        ...[-1, 1].map((end) => ({
            outward: { x: 0, y: 0, z: end },
            arch: body.endArch,
            top: (along) => ({
                x: mix(-topX, topX, along),
                y: topY,
                z: end * topZ
            }),
            low: (along) => ({
                x: mix(-lowX, lowX, along),
                y: lowY(along, body.endArch),
                z: end * lowZ
            })
        }))
    ];
    const lerp3 = (from, to, along) => plus(from, scaled(minus(to, from), along));
    panels.forEach(({ outward, top, low }) => {
        const marks = range(body.steps + 1).map((step) => step / body.steps);
        solid(skinGeometry([top, low].map((edge) => marks.map((along) => ({ at: edge(along) }))), () => outward), apron);
        solid(skinGeometry(tubeGrid(marks.map((along) => plus(low(along), scaled(outward, 0.003))), () => body.bead, outward, 10), () => outward), apron);
        const framed = [
            ...marks.map((along) => lerp3(top(mix(0.1, 0.9, along)), low(mix(0.1, 0.9, along)), 0.16)),
            ...[...marks]
                .reverse()
                .map((along) => lerp3(top(mix(0.1, 0.9, along)), low(mix(0.1, 0.9, along)), 0.8))
        ];
        solid(skinGeometry(tubeGrid([...framed, framed[0]].map((point) => plus(point, scaled(outward, 0.002))), () => body.moulding, outward, 8), () => outward), apron, false);
    });
    const under = solid(new CubeGeometry({
        width: lowX * 2 - 0.02,
        height: 0.02,
        depth: lowZ * 2 - 0.02
    }), apron, false);
    under.position.y = topY - body.depth + body.sideArch - 0.02;
    /* Legs */
    const stand = shape.claw;
    const legTop = topY - body.depth;
    const legHeight = shape.floorDrop + legTop - stand.caps;
    const knuckle = new SphereGeometry({
        radius: stand.ball,
        widthSegments: 28,
        heightSegments: 18
    });
    [-1, 1].forEach((side) => [-1, 1].forEach((end) => {
        const out = unitOf({ x: side, y: 0, z: end });
        const flank = { x: -out.z, y: 0, z: out.x };
        const crown = {
            x: side * (lowX - stand.inset),
            y: legTop,
            z: end * (lowZ - stand.inset)
        };
        [
            [stand.cap, 0.02, 0.01],
            [stand.cap * 0.86, stand.caps - 0.02, 0.02 + (stand.caps - 0.02) / 2]
        ].forEach(([width, height, below]) => {
            const block = solid(new CubeGeometry({ width, height, depth: width }), apron);
            block.position.set(crown.x, crown.y - below, crown.z);
            block.rotation.y = Math.atan2(-out.z, out.x) + Math.PI / 4;
        });
        const spine = smoothPath(stand.spine, 30);
        const path = spine.map(([reach, fall]) => plus(crown, {
            x: out.x * reach,
            y: -stand.caps - fall * legHeight,
            z: out.z * reach
        }));
        solid(skinGeometry(tubeGrid(path, (index) => spine[index][2], flank, 28, (angle) => (Math.abs(Math.cos(angle + Math.PI / 4)) ** stand.square +
            Math.abs(Math.sin(angle + Math.PI / 4)) ** stand.square) **
            (-1 / stand.square) *
            0.92), () => out), apron);
        const last = stand.spine[stand.spine.length - 1];
        const ballAt = plus(crown, {
            x: out.x * last[0],
            y: -shape.floorDrop - legTop + stand.ball,
            z: out.z * last[0]
        });
        solid(knuckle, apron).position.set(ballAt.x, ballAt.y, ballAt.z);
        stand.claws.forEach((turn) => {
            const aim = {
                x: out.x * Math.cos(turn) - out.z * Math.sin(turn),
                y: 0,
                z: out.x * Math.sin(turn) + out.z * Math.cos(turn)
            };
            const side = { x: -aim.z, y: 0, z: aim.x };
            const marks = range(13).map((step) => step / 12);
            const sweepOf = (along) => (1.0 - along * 1.7) * (Math.PI / 2);
            solid(skinGeometry(tubeGrid(marks.map((along) => {
                const angle = sweepOf(along);
                const lift = stand.ball + stand.talon * 0.25;
                return plus(ballAt, {
                    x: aim.x * Math.cos(angle) * lift,
                    y: Math.sin(angle) * lift,
                    z: aim.z * Math.cos(angle) * lift
                });
            }), (index) => stand.talon *
                (1 - 0.8 * marks[index] ** 2.2) *
                (1 + 0.16 * Math.sin(marks[index] * Math.PI * 3) ** 2), side, 10), () => aim), apron);
        });
    }));
    const ground = solid(new PlaneGeometry({ width: shape.floorSize, height: shape.floorSize }), floor, false);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -shape.floorDrop;
    return {
        room,
        extent: { halfX, halfZ: halfY, railTop },
        nets
    };
};
