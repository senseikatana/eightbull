/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Post-processing for the pool hall: contact shading, volumetric lamp light in smoky air, bloom, depth of field that follows the camera, edge smoothing, and a final vignette-and-grain grade.
import { FullscreenPass, PostEffect } from "@pixi/3d";
import { BloomEffect, FxaaEffect, SsaoEffect } from "@pixi/3d/extras";
import { UniformGroup } from "pixi.js";
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
import { tokens } from "/game/app/tokens.65fab8e3566d8f938543.js";
import { focusFragment, gradeFragment, hazeFragment } from "/game/app/scene/shaders.3b42aedba20cf39942f2.js";
/* ------------------------------------------------------------
   Grade
------------------------------------------------------------ */
class GradeEffect extends PostEffect {
    uniforms = new UniformGroup({
        uVignette: { value: config.effects.grade.vignette, type: "f32" },
        uGrain: { value: config.effects.grade.grain, type: "f32" },
        uSharpen: { value: config.effects.grade.sharpen, type: "f32" },
        uFlicker: { value: 0, type: "f32" }
    });
    fragment = gradeFragment;
    constructor(options = {}) {
        super({ stage: "afterToneMapping", ...options });
    }
    set flicker(value) {
        this.uniforms.uniforms.uFlicker = value;
    }
}
/* ------------------------------------------------------------
   Depth passes
------------------------------------------------------------ */
class DepthEffect extends PostEffect {
    label;
    source;
    lens;
    constructor(label, source, lens) {
        super();
        this.label = label;
        this.source = source;
        this.lens = lens;
    }
    build(graph, io) {
        graph.addPass(new FullscreenPass({
            renderer: io.renderer,
            label: this.label,
            fragment: this.source,
            uniforms: this.lens,
            reads: { color: io.input, depth: graph.sceneDepth },
            writes: io.output
        }));
    }
}
const lane = (values) => new Float32Array(values);
const minus = (a, b) => ({
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z
});
const unit = (a) => {
    const size = Math.hypot(a.x, a.y, a.z) || 1;
    return { x: a.x / size, y: a.y / size, z: a.z / size };
};
const cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
});
export const createEffects = (stage) => {
    const { bloom, contact, focus, haze } = config.effects;
    const { lamp } = config;
    const grade = new GradeEffect();
    const occlusion = new SsaoEffect({ ...contact });
    const glow = new BloomEffect({ ...bloom });
    const air = new UniformGroup({
        uEye: { value: lane([0, 0, 0, haze.reach]), type: "vec4<f32>" },
        uRight: { value: lane([1, 0, 0, 0]), type: "vec4<f32>" },
        uUp: { value: lane([0, 1, 0, 0]), type: "vec4<f32>" },
        uForward: { value: lane([0, 0, -1, 0]), type: "vec4<f32>" },
        uRowA: {
            value: lane([0, lamp.height + 0.07, lamp.spread, 1]),
            type: "vec4<f32>"
        },
        uRowB: {
            value: lane([0, lamp.height + 0.07, lamp.spread, 0]),
            type: "vec4<f32>"
        },
        uHaze: {
            value: lane([
                0,
                haze.density,
                stage.tier().hazeSteps,
                Math.cos((haze.cone * Math.PI) / 180)
            ]),
            type: "vec4<f32>"
        },
        uTint: { value: lane([...tokens.haze, 0]), type: "vec4<f32>" },
        uBoxLow: {
            value: lane([-haze.side, haze.floor, -haze.length, 900]),
            type: "vec4<f32>"
        },
        uBoxHigh: {
            value: lane([haze.side, lamp.height + 0.07, haze.length, haze.far]),
            type: "vec4<f32>"
        }
    });
    const lens = new UniformGroup({
        uFocus: {
            value: lane([3, focus.near, focus.far, focus.maxBlur]),
            type: "vec4<f32>"
        },
        uTaps: { value: 1, type: "f32" }
    });
    const smoke = new DepthEffect("eightBallHaze", hazeFragment, air);
    const depthOfField = new DepthEffect("eightBallFocus", focusFragment, lens);
    const light = stage.floatTargets
        ? [occlusion, smoke, glow, depthOfField]
        : [];
    const fitTier = (tier) => {
        if (occlusion.enabled !== tier.contact)
            occlusion.enabled = tier.contact;
        if (glow.enabled !== tier.bloom)
            glow.enabled = tier.bloom;
        if (smoke.enabled !== tier.hazeSteps > 0) {
            smoke.enabled = tier.hazeSteps > 0;
        }
        if (depthOfField.enabled !== tier.focusTaps > 0) {
            depthOfField.enabled = tier.focusTaps > 0;
        }
        air.uniforms.uHaze[2] = Math.max(1, tier.hazeSteps);
        lens.uniforms.uTaps = Math.max(1, tier.focusTaps);
    };
    fitTier(stage.tier());
    stage.onTier(fitTier);
    return {
        passes: [...light, new FxaaEffect(), grade],
        develop: (seconds) => {
            const { from, at } = stage.eye();
            const forward = unit(minus(at, from));
            const right = unit(cross(forward, { x: 0, y: 1, z: 0 }));
            const up = cross(right, forward);
            const reach = minus(at, from);
            grade.flicker = seconds % 8;
            air.uniforms.uEye.set([from.x, from.y, from.z, haze.reach]);
            air.uniforms.uRight.set([right.x, right.y, right.z, 0]);
            air.uniforms.uUp.set([up.x, up.y, up.z, 0]);
            air.uniforms.uForward.set([forward.x, forward.y, forward.z, 0]);
            air.uniforms.uHaze[0] = seconds;
            air.uniforms.uHaze[1] =
                haze.density * (1 - haze.overhead * forward.y * forward.y);
            air.update();
            lens.uniforms.uFocus[0] = Math.hypot(reach.x, reach.y, reach.z);
            lens.update();
        }
    };
};
