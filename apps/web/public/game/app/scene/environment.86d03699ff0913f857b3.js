/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The hall as its surfaces see it: a painted high-dynamic-range panorama of a dark room with the lamps overhead, used for ambient light and reflections.
import { equirectToCube } from "@pixi/3d";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { range } from "/game/app/lib/utils.6b5f87b3c82311eafcf4.js";
const unit = ([x, y, z]) => {
    const size = Math.hypot(x, y, z) || 1;
    return [x / size, y / size, z / size];
};
const nearness = (from, to, spread) => {
    const facing = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
    const angle = Math.acos(Math.min(1, Math.max(-1, facing)));
    return Math.exp(-((angle / spread) ** 2));
};
export const paintEnvironment = () => {
    const { panorama, lamp } = config;
    const [width, height] = [panorama.width, panorama.width / 2];
    const bulbs = [-lamp.spread, 0, lamp.spread].map((along) => ({
        aim: unit([0, lamp.height, along]),
        power: panorama.lamp
    }));
    const pixels = range(width * height).flatMap((index) => {
        const [column, row] = [index % width, Math.floor(index / width)];
        const turn = ((column + 0.5) / width) * Math.PI * 2;
        const tilt = ((row + 0.5) / height) * Math.PI;
        const aim = [
            Math.sin(tilt) * Math.cos(turn),
            Math.cos(tilt),
            Math.sin(tilt) * Math.sin(turn)
        ];
        const below = nearness(aim, [0, -1, 0], panorama.bounce);
        const room = aim[1] > 0.4
            ? panorama.ceiling
            : aim[1] < -0.05
                ? panorama.floor.map((value) => value * below)
                : panorama.walls;
        const lit = bulbs.reduce((sum, { aim: bulb, power }) => sum +
            power * nearness(aim, bulb, panorama.lampSpread) +
            power * 0.02 * nearness(aim, bulb, panorama.lampSpread * 4), 0);
        return range(3).map((channel) => room[channel] + lit * panorama.lampTint[channel]);
    });
    return equirectToCube({ width, height, data: new Float32Array(pixels) }, panorama.face, "eight-ball-hall");
};
