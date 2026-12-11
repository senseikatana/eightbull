/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
import { BoxShape, ParticleSystem3D } from "@pixi/3d/extras";
import { Texture } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { lampDustBit } from "/game/app/scene/shaders.3b42aedba20cf39942f2.js";
/* ------------------------------------------------------------
   Mote
------------------------------------------------------------ */
const moteTexture = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (context) {
        const glow = context.createRadialGradient(32, 32, 0, 32, 32, 32);
        glow.addColorStop(0, "rgba(255,255,255,1)");
        glow.addColorStop(0.3, "rgba(255,255,255,0.5)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = glow;
        context.fillRect(0, 0, 64, 64);
    }
    return Texture.from(canvas);
};
/* ------------------------------------------------------------
   Air
------------------------------------------------------------ */
export const fillAir = (room, lampHeight, lampSpread) => {
    const { dust, lamp } = config;
    const texture = moteTexture();
    const motes = new ParticleSystem3D({
        texture,
        blendMode: "add",
        capacity: Math.ceil(dust.rate * dust.life[1]) + 16,
        emitRate: dust.rate,
        shape: new BoxShape({
            width: dust.box.x,
            height: dust.box.y,
            depth: dust.box.z
        }),
        life: [...dust.life],
        speed: [...dust.speed],
        size: [...dust.size],
        alpha: dust.alpha,
        color: tokens.dust,
        extraBits: [lampDustBit],
        position: { x: 0, y: dust.height, z: 0 },
        parent: room
    });
    const edge = Math.cos((lamp.beam.angle * Math.PI) / 180);
    motes.uniforms.uLamp = [
        lampHeight,
        lampSpread,
        edge,
        edge + (1 - edge) * 0.6
    ];
    motes.uniforms.uDrift = [dust.sway.reach, dust.sway.pace];
};
