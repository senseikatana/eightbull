/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
/* ------------------------------------------------------------
   Wood grain
------------------------------------------------------------ */
export const woodGrainBit = {
    name: "eightBallWoodGrain",
    bindings: { material: { uGrain: "vec4<f32>", uGrainTone: "vec4<f32>" } },
    gpu: {
        header: /* wgsl */ `
fn eightBallHash(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(91.7, 257.3))) * 43758.5453);
}

fn eightBallNoise(p: vec2<f32>) -> f32 {
  let corner = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallHash(corner), eightBallHash(corner + vec2<f32>(1.0, 0.0)), eased.x),
    mix(eightBallHash(corner + vec2<f32>(0.0, 1.0)), eightBallHash(corner + vec2<f32>(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* wgsl */ `
  {
    let ground = input.vPosition.xz;
    let over = abs(ground) - material.uGrain.xy;
    let lengthwise = step(over.y, over.x);
    let along = mix(ground.x, ground.y, lengthwise);
    let across = mix(ground.y, ground.x, lengthwise) + input.vPosition.y * 0.7;
    let wander = eightBallNoise(vec2<f32>(along * 1.4, across * 7.0));
    let ribbon = eightBallNoise(vec2<f32>(along * 0.9 + wander * 0.6, across * 16.0 + wander * 2.0));
    let rings = sin(across * material.uGrain.z + wander * 9.0) * 0.5 + 0.5;
    let fibre = eightBallNoise(vec2<f32>(along * 9.0, across * 520.0)) * 0.6 + eightBallNoise(vec2<f32>(along * 22.0, across * 1400.0)) * 0.4;
    let pore = smoothstep(0.78, 0.95, eightBallNoise(vec2<f32>(along * 60.0, across * 900.0)));
    let figure = smoothstep(0.16, 0.88, ribbon * 0.44 + rings * 0.34 + fibre * 0.22);
    albedo = albedo * mix(material.uGrainTone.rgb, vec3<f32>(1.0), figure) * (1.0 - pore * material.uGrain.w);
    roughness = clamp(roughness + (1.0 - figure) * material.uGrainTone.w - pore * 0.05, 0.05, 1.0);
  }
`
        }
    },
    gl: {
        header: /* glsl */ `
float eightBallHash(vec2 p) {
  return fract(sin(dot(p, vec2(91.7, 257.3))) * 43758.5453);
}

float eightBallNoise(vec2 p) {
  vec2 corner = floor(p);
  vec2 within = fract(p);
  vec2 eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallHash(corner), eightBallHash(corner + vec2(1.0, 0.0)), eased.x),
    mix(eightBallHash(corner + vec2(0.0, 1.0)), eightBallHash(corner + vec2(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* glsl */ `
  {
    vec2 ground = vPosition.xz;
    vec2 over = abs(ground) - material.uGrain.xy;
    float lengthwise = step(over.y, over.x);
    float along = mix(ground.x, ground.y, lengthwise);
    float across = mix(ground.y, ground.x, lengthwise) + vPosition.y * 0.7;
    float wander = eightBallNoise(vec2(along * 1.4, across * 7.0));
    float ribbon = eightBallNoise(vec2(along * 0.9 + wander * 0.6, across * 16.0 + wander * 2.0));
    float rings = sin(across * material.uGrain.z + wander * 9.0) * 0.5 + 0.5;
    float fibre = eightBallNoise(vec2(along * 9.0, across * 520.0)) * 0.6 + eightBallNoise(vec2(along * 22.0, across * 1400.0)) * 0.4;
    float pore = smoothstep(0.78, 0.95, eightBallNoise(vec2(along * 60.0, across * 900.0)));
    float figure = smoothstep(0.16, 0.88, ribbon * 0.44 + rings * 0.34 + fibre * 0.22);
    albedo = albedo * mix(material.uGrainTone.rgb, vec3(1.0), figure) * (1.0 - pore * material.uGrain.w);
    roughness = clamp(roughness + (1.0 - figure) * material.uGrainTone.w - pore * 0.05, 0.05, 1.0);
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Leather
------------------------------------------------------------ */
export const leatherBit = {
    name: "eightBallLeather",
    bindings: { material: { uLeather: "vec4<f32>" } },
    gpu: {
        header: /* wgsl */ `
fn eightBallHideHash(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453);
}

fn eightBallHideNoise(p: vec2<f32>) -> f32 {
  let corner = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallHideHash(corner), eightBallHideHash(corner + vec2<f32>(1.0, 0.0)), eased.x),
    mix(eightBallHideHash(corner + vec2<f32>(0.0, 1.0)), eightBallHideHash(corner + vec2<f32>(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* wgsl */ `
  {
    let hidePoint = (input.vPosition.xz + input.vPosition.yy * vec2<f32>(0.83, 1.31)) * material.uLeather.x;
    let pebble = eightBallHideNoise(hidePoint) * 0.55 + eightBallHideNoise(hidePoint * 2.7 + 9.0) * 0.45;
    let hideTone = mix(1.0 - material.uLeather.y, 1.0 + material.uLeather.y * 0.5, pebble);
    albedo = albedo * hideTone;
    roughness = clamp(roughness + (0.5 - pebble) * material.uLeather.z, 0.05, 1.0);
  }
`
        }
    },
    gl: {
        header: /* glsl */ `
float eightBallHideHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float eightBallHideNoise(vec2 p) {
  vec2 corner = floor(p);
  vec2 within = fract(p);
  vec2 eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallHideHash(corner), eightBallHideHash(corner + vec2(1.0, 0.0)), eased.x),
    mix(eightBallHideHash(corner + vec2(0.0, 1.0)), eightBallHideHash(corner + vec2(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* glsl */ `
  {
    vec2 hidePoint = (vPosition.xz + vPosition.yy * vec2(0.83, 1.31)) * material.uLeather.x;
    float pebble = eightBallHideNoise(hidePoint) * 0.55 + eightBallHideNoise(hidePoint * 2.7 + 9.0) * 0.45;
    float hideTone = mix(1.0 - material.uLeather.y, 1.0 + material.uLeather.y * 0.5, pebble);
    albedo = albedo * hideTone;
    roughness = clamp(roughness + (0.5 - pebble) * material.uLeather.z, 0.05, 1.0);
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Felt
------------------------------------------------------------ */
export const feltBit = {
    name: "eightBallFelt",
    bindings: { material: { uFelt: "vec4<f32>" } },
    gpu: {
        header: /* wgsl */ `
fn eightBallNapHash(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(63.7, 181.3))) * 43758.5453);
}

fn eightBallNap(p: vec2<f32>) -> f32 {
  let corner = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallNapHash(corner), eightBallNapHash(corner + vec2<f32>(1.0, 0.0)), eased.x),
    mix(eightBallNapHash(corner + vec2<f32>(0.0, 1.0)), eightBallNapHash(corner + vec2<f32>(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* wgsl */ `
  {
    let nap = input.vPosition.xz + vec2<f32>(input.vPosition.y);
    let napAway = distance(camera.uCameraPosition, input.vPosition);
    let napClose = clamp(material.uFelt.w / max(napAway, 0.001), 0.0, 1.0);
    let napPitch = material.uFelt.x;
    let strandA = eightBallNap(vec2<f32>(nap.x * napPitch, nap.y * napPitch * 0.14));
    let strandB = eightBallNap(vec2<f32>((nap.x * 0.5 + nap.y * 0.866) * napPitch, (nap.y * 0.5 - nap.x * 0.866) * napPitch * 0.14) + 17.0);
    let strandC = eightBallNap(vec2<f32>((nap.x * 0.5 - nap.y * 0.866) * napPitch, (nap.y * 0.5 + nap.x * 0.866) * napPitch * 0.14) + 41.0);
    let matted = (strandA + strandB + strandC) / 3.0 - 0.5;
    let napFuzz = eightBallNap(nap * napPitch * 1.9) - 0.5;
    let mottle = eightBallNap(nap * material.uFelt.z) * 0.6 + eightBallNap(nap * material.uFelt.z * 3.3) * 0.4 - 0.5;
    albedo = albedo * (1.0 + (matted * 1.5 + napFuzz * 0.6) * material.uFelt.y * napClose + mottle * 0.09);
    roughness = 1.0;
  }
`
        }
    },
    gl: {
        header: /* glsl */ `
float eightBallNapHash(vec2 p) {
  return fract(sin(dot(p, vec2(63.7, 181.3))) * 43758.5453);
}

float eightBallNap(vec2 p) {
  vec2 corner = floor(p);
  vec2 within = fract(p);
  vec2 eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallNapHash(corner), eightBallNapHash(corner + vec2(1.0, 0.0)), eased.x),
    mix(eightBallNapHash(corner + vec2(0.0, 1.0)), eightBallNapHash(corner + vec2(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* glsl */ `
  {
    vec2 nap = vPosition.xz + vec2(vPosition.y);
    float napAway = distance(uCameraPosition, vPosition);
    float napClose = clamp(material.uFelt.w / max(napAway, 0.001), 0.0, 1.0);
    float napPitch = material.uFelt.x;
    float strandA = eightBallNap(vec2(nap.x * napPitch, nap.y * napPitch * 0.14));
    float strandB = eightBallNap(vec2((nap.x * 0.5 + nap.y * 0.866) * napPitch, (nap.y * 0.5 - nap.x * 0.866) * napPitch * 0.14) + 17.0);
    float strandC = eightBallNap(vec2((nap.x * 0.5 - nap.y * 0.866) * napPitch, (nap.y * 0.5 + nap.x * 0.866) * napPitch * 0.14) + 41.0);
    float matted = (strandA + strandB + strandC) / 3.0 - 0.5;
    float napFuzz = eightBallNap(nap * napPitch * 1.9) - 0.5;
    float mottle = eightBallNap(nap * material.uFelt.z) * 0.6 + eightBallNap(nap * material.uFelt.z * 3.3) * 0.4 - 0.5;
    albedo = albedo * (1.0 + (matted * 1.5 + napFuzz * 0.6) * material.uFelt.y * napClose + mottle * 0.09);
    roughness = 1.0;
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Weave
------------------------------------------------------------ */
export const weaveBit = {
    name: "eightBallWeave",
    bindings: { material: { uWeave: "vec4<f32>", uFade: "vec4<f32>" } },
    gpu: {
        header: /* wgsl */ `
fn eightBallFleck(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453);
}

fn eightBallCloud(p: vec2<f32>) -> f32 {
  let corner = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallFleck(corner), eightBallFleck(corner + vec2<f32>(1.0, 0.0)), eased.x),
    mix(eightBallFleck(corner + vec2<f32>(0.0, 1.0)), eightBallFleck(corner + vec2<f32>(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* wgsl */ `
  {
    let ground = input.vPosition.xz + vec2<f32>(input.vPosition.y);
    let away = distance(camera.uCameraPosition, input.vPosition);
    let close = clamp(material.uFade.z / max(away, 0.001), 0.0, 1.0);
    let pitch = material.uWeave.x;
    let twill = sin((ground.x + ground.y) * pitch) * sin((ground.x - ground.y) * pitch * 0.5);
    let fuzz = eightBallCloud(ground * pitch * 0.9) - 0.5;
    let wear = eightBallCloud(ground * material.uWeave.z) * 0.6 + eightBallCloud(ground * material.uWeave.z * 3.1) * 0.4 - 0.5;
    let lit = 1.0 - smoothstep(material.uFade.x, material.uFade.y, length(input.vPosition.xz));
    albedo = albedo * (1.0 + (twill * 0.6 + fuzz) * material.uWeave.y * close + wear * material.uWeave.w) * lit;
    fresnelF0 = fresnelF0 * lit;
    f90 = f90 * lit;
    occlusion = occlusion * lit;
  }
`
        }
    },
    gl: {
        header: /* glsl */ `
float eightBallFleck(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float eightBallCloud(vec2 p) {
  vec2 corner = floor(p);
  vec2 within = fract(p);
  vec2 eased = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(eightBallFleck(corner), eightBallFleck(corner + vec2(1.0, 0.0)), eased.x),
    mix(eightBallFleck(corner + vec2(0.0, 1.0)), eightBallFleck(corner + vec2(1.0, 1.0)), eased.x),
    eased.y
  );
}
`,
        fragment: {
            material: /* glsl */ `
  {
    vec2 ground = vPosition.xz + vec2(vPosition.y);
    float away = distance(uCameraPosition, vPosition);
    float close = clamp(material.uFade.z / max(away, 0.001), 0.0, 1.0);
    float pitch = material.uWeave.x;
    float twill = sin((ground.x + ground.y) * pitch) * sin((ground.x - ground.y) * pitch * 0.5);
    float fuzz = eightBallCloud(ground * pitch * 0.9) - 0.5;
    float wear = eightBallCloud(ground * material.uWeave.z) * 0.6 + eightBallCloud(ground * material.uWeave.z * 3.1) * 0.4 - 0.5;
    float lit = 1.0 - smoothstep(material.uFade.x, material.uFade.y, length(vPosition.xz));
    albedo = albedo * (1.0 + (twill * 0.6 + fuzz) * material.uWeave.y * close + wear * material.uWeave.w) * lit;
    fresnelF0 = fresnelF0 * lit;
    f90 = f90 * lit;
    occlusion = occlusion * lit;
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Marking
------------------------------------------------------------ */
/*
 * Lines, rings and discs drawn on the cloth (aim guide, ball-in-hand marker,
 * head string). The shape is cut analytically from the quad's UVs with a
 * one-pixel edge (measured on the signed distance, so the centre keeps its
 * derivative), so it stays crisp and even at any distance. Its on-screen
 * width is held between a least and a most pixel width; below the least it
 * fades instead, keeping its weight.
 *
 * uMark: x = brightness gain (1 / view exposure, so white draws as white),
 *        y = half-width of the shape in "across" units,
 *        z = least half-width in device pixels,
 *        w = ring radius in quad half-sizes; < 0 draws a straight line.
 * uMarkFade: x = alpha at u = 0, y = alpha at u = 1 (along a line),
 *            z = most half-width in device pixels, so a line close to the
 *            camera stays a hairline.
 */
export const markingBit = {
    name: "eightBallMarking",
    bindings: { material: { uMark: "vec4<f32>", uMarkFade: "vec4<f32>" } },
    gpu: {
        fragment: {
            material: /* wgsl */ `
  {
    let markUv = input.vUV;
    var markSigned = (markUv.y - 0.5) * 2.0;
    if (material.uMark.w >= 0.0) {
      markSigned = length(markUv - vec2<f32>(0.5)) * 2.0 - material.uMark.w;
    }
    let markAcross = abs(markSigned);
    let markPixel = max(fwidth(markSigned), 0.00001);
    let markLeast = material.uMark.z * markPixel;
    let markHalf = min(max(material.uMark.y, markLeast), material.uMarkFade.z * markPixel);
    let markCover = clamp(0.5 + (markHalf - markAcross) / markPixel, 0.0, 1.0);
    let markThin = clamp(material.uMark.y / max(markLeast, 0.00001), 0.0, 1.0);
    let markFade = mix(material.uMarkFade.x, material.uMarkFade.y, clamp(markUv.x, 0.0, 1.0));
    alpha = alpha * markCover * markThin * markFade;
    albedo = albedo * material.uMark.x;
  }
`
        }
    },
    gl: {
        fragment: {
            material: /* glsl */ `
  {
    vec2 markUv = vUV;
    float markSigned = (markUv.y - 0.5) * 2.0;
    if (material.uMark.w >= 0.0) {
      markSigned = length(markUv - vec2(0.5)) * 2.0 - material.uMark.w;
    }
    float markAcross = abs(markSigned);
    float markPixel = max(fwidth(markSigned), 0.00001);
    float markLeast = material.uMark.z * markPixel;
    float markHalf = min(max(material.uMark.y, markLeast), material.uMarkFade.z * markPixel);
    float markCover = clamp(0.5 + (markHalf - markAcross) / markPixel, 0.0, 1.0);
    float markThin = clamp(material.uMark.y / max(markLeast, 0.00001), 0.0, 1.0);
    float markFade = mix(material.uMarkFade.x, material.uMarkFade.y, clamp(markUv.x, 0.0, 1.0));
    alpha = alpha * markCover * markThin * markFade;
    albedo = albedo * material.uMark.x;
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Dust
------------------------------------------------------------ */
export const lampDustBit = {
    name: "eightBallLampDust",
    bindings: { material: { uLamp: "vec4<f32>", uDrift: "vec2<f32>" } },
    gpu: {
        vertex: {
            beforeTransform: /* wgsl */ `
  {
    position.x += sin(particleAge * material.uDrift.y + position.z * 2.3) * material.uDrift.x;
    position.z += cos(particleAge * material.uDrift.y * 0.8 + position.x * 1.9) * material.uDrift.x;
    let source = vec3<f32>(0.0, material.uLamp.x, clamp(position.z, -material.uLamp.y, material.uLamp.y));
    let below = dot(normalize(position.xyz - source), vec3<f32>(0.0, -1.0, 0.0));
    let inLight = smoothstep(material.uLamp.z, material.uLamp.w, below);
    particleColor.a *= inLight * sin(particleProgress * 3.14159265);
  }
`
        }
    },
    gl: {
        vertex: {
            beforeTransform: /* glsl */ `
  {
    position.x += sin(particleAge * material.uDrift.y + position.z * 2.3) * material.uDrift.x;
    position.z += cos(particleAge * material.uDrift.y * 0.8 + position.x * 1.9) * material.uDrift.x;
    vec3 source = vec3(0.0, material.uLamp.x, clamp(position.z, -material.uLamp.y, material.uLamp.y));
    float below = dot(normalize(position.xyz - source), vec3(0.0, -1.0, 0.0));
    float inLight = smoothstep(material.uLamp.z, material.uLamp.w, below);
    particleColor.a *= inLight * sin(particleProgress * 3.14159265);
  }
`
        }
    }
};
/* ------------------------------------------------------------
   Haze
------------------------------------------------------------ */
export const hazeFragment = {
    gpu: /* wgsl */ `
const HAZE_STEPS: i32 = 24;

fn hazeHash(p: vec3<f32>) -> f32 {
  return fract(sin(dot(p, vec3<f32>(127.1, 311.7, 74.7))) * 43758.5453);
}

fn hazeNoise(p: vec3<f32>) -> f32 {
  let corner = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  let low = mix(
    mix(hazeHash(corner), hazeHash(corner + vec3<f32>(1.0, 0.0, 0.0)), eased.x),
    mix(hazeHash(corner + vec3<f32>(0.0, 1.0, 0.0)), hazeHash(corner + vec3<f32>(1.0, 1.0, 0.0)), eased.x),
    eased.y
  );
  let high = mix(
    mix(hazeHash(corner + vec3<f32>(0.0, 0.0, 1.0)), hazeHash(corner + vec3<f32>(1.0, 0.0, 1.0)), eased.x),
    mix(hazeHash(corner + vec3<f32>(0.0, 1.0, 1.0)), hazeHash(corner + vec3<f32>(1.0, 1.0, 1.0)), eased.x),
    eased.y
  );
  return mix(low, high, eased.z);
}

fn lampGlow(p: vec3<f32>, lamp: vec3<f32>) -> f32 {
  let reach = p - lamp;
  let spread = dot(reach, reach) + 0.0004;
  let below = -reach.y / sqrt(spread);
  let fade = 1.0 - smoothstep(fx.uBoxHigh.w * 0.45, fx.uBoxHigh.w, sqrt(spread));
  return smoothstep(fx.uHaze.w, fx.uHaze.w + 0.3, below) * fade / (0.1 + spread);
}

fn rowGlow(p: vec3<f32>, row: vec4<f32>) -> f32 {
  return (
    lampGlow(p, vec3<f32>(row.x, row.y, -row.z)) +
    lampGlow(p, vec3<f32>(row.x, row.y, 0.0)) +
    lampGlow(p, vec3<f32>(row.x, row.y, row.z))
  ) * row.w;
}

fn effect(uv: vec2<f32>) -> vec4<f32> {
  let scene = sampleColor(uv);
  let seen = viewPos(uv);
  let world = fx.uEye.xyz + fx.uRight.xyz * seen.x + fx.uUp.xyz * seen.y - fx.uForward.xyz * seen.z;
  let span = world - fx.uEye.xyz;
  let reach = min(length(span), fx.uEye.w);
  let aim = normalize(span);
  let safe = aim + vec3<f32>(0.00001);
  let low = (fx.uBoxLow.xyz - fx.uEye.xyz) / safe;
  let high = (fx.uBoxHigh.xyz - fx.uEye.xyz) / safe;
  let nearest = min(low, high);
  let farthest = max(low, high);
  let enter = max(max(nearest.x, nearest.y), max(nearest.z, 0.0));
  let leave = min(min(farthest.x, farthest.y), min(farthest.z, reach));
  if (leave <= enter) { return scene; }
  let cell = uv / viewTexel();
  let jitter = fract(52.9829189 * fract(dot(cell, vec2<f32>(0.06711056, 0.00583715))));
  let stride = (leave - enter) / fx.uHaze.z;
  let drift = vec3<f32>(fx.uHaze.x * 0.03, -fx.uHaze.x * 0.05, fx.uHaze.x * 0.02);
  var gathered = 0.0;
  for (var i = 0; i < HAZE_STEPS; i = i + 1) {
    if (f32(i) >= fx.uHaze.z) { break; }
    let p = fx.uEye.xyz + aim * (enter + (f32(i) + jitter) * stride);
    let row = select(fx.uRowA, fx.uRowB, p.x > fx.uBoxLow.w);
    let glow = rowGlow(p, row);
    if (glow > 0.004) {
      let curl = hazeNoise(p * 2.1 + drift);
      gathered = gathered + glow * (0.12 + 2.2 * curl * curl * curl);
    }
  }
  return vec4<f32>(scene.rgb + fx.uTint.rgb * (gathered * stride * fx.uHaze.y), scene.a);
}
`,
    gl: /* glsl */ `
const int HAZE_STEPS = 24;

float hazeHash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float hazeNoise(vec3 p) {
  vec3 corner = floor(p);
  vec3 within = fract(p);
  vec3 eased = within * within * (3.0 - 2.0 * within);
  float low = mix(
    mix(hazeHash(corner), hazeHash(corner + vec3(1.0, 0.0, 0.0)), eased.x),
    mix(hazeHash(corner + vec3(0.0, 1.0, 0.0)), hazeHash(corner + vec3(1.0, 1.0, 0.0)), eased.x),
    eased.y
  );
  float high = mix(
    mix(hazeHash(corner + vec3(0.0, 0.0, 1.0)), hazeHash(corner + vec3(1.0, 0.0, 1.0)), eased.x),
    mix(hazeHash(corner + vec3(0.0, 1.0, 1.0)), hazeHash(corner + vec3(1.0, 1.0, 1.0)), eased.x),
    eased.y
  );
  return mix(low, high, eased.z);
}

float lampGlow(vec3 p, vec3 lamp) {
  vec3 reach = p - lamp;
  float spread = dot(reach, reach) + 0.0004;
  float below = -reach.y / sqrt(spread);
  float fade = 1.0 - smoothstep(uBoxHigh.w * 0.45, uBoxHigh.w, sqrt(spread));
  return smoothstep(uHaze.w, uHaze.w + 0.3, below) * fade / (0.1 + spread);
}

float rowGlow(vec3 p, vec4 row) {
  return (
    lampGlow(p, vec3(row.x, row.y, -row.z)) +
    lampGlow(p, vec3(row.x, row.y, 0.0)) +
    lampGlow(p, vec3(row.x, row.y, row.z))
  ) * row.w;
}

vec4 effect(vec2 uv) {
  vec4 scene = sampleColor(uv);
  vec3 seen = viewPos(uv);
  vec3 world = uEye.xyz + uRight.xyz * seen.x + uUp.xyz * seen.y - uForward.xyz * seen.z;
  vec3 span = world - uEye.xyz;
  float reach = min(length(span), uEye.w);
  vec3 aim = normalize(span);
  vec3 safe = aim + vec3(0.00001);
  vec3 low = (uBoxLow.xyz - uEye.xyz) / safe;
  vec3 high = (uBoxHigh.xyz - uEye.xyz) / safe;
  vec3 nearest = min(low, high);
  vec3 farthest = max(low, high);
  float enter = max(max(nearest.x, nearest.y), max(nearest.z, 0.0));
  float leave = min(min(farthest.x, farthest.y), min(farthest.z, reach));
  if (leave <= enter) { return scene; }
  vec2 cell = uv / viewTexel();
  float jitter = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
  float stride = (leave - enter) / uHaze.z;
  vec3 drift = vec3(uHaze.x * 0.03, -uHaze.x * 0.05, uHaze.x * 0.02);
  float gathered = 0.0;
  for (int i = 0; i < HAZE_STEPS; i++) {
    if (float(i) >= uHaze.z) { break; }
    vec3 p = uEye.xyz + aim * (enter + (float(i) + jitter) * stride);
    vec4 row = p.x > uBoxLow.w ? uRowB : uRowA;
    float glow = rowGlow(p, row);
    if (glow > 0.004) {
      float curl = hazeNoise(p * 2.1 + drift);
      gathered += glow * (0.12 + 2.2 * curl * curl * curl);
    }
  }
  return vec4(scene.rgb + uTint.rgb * (gathered * stride * uHaze.y), scene.a);
}
`
};
/* ------------------------------------------------------------
   Focus
------------------------------------------------------------ */
export const focusFragment = {
    gpu: /* wgsl */ `
const FOCUS_TAPS: i32 = 24;
const FOCUS_GOLDEN: f32 = 2.3999632;

fn focusRadius(depth: f32) -> f32 {
  return smoothstep(fx.uFocus.y, fx.uFocus.z, abs(depth - fx.uFocus.x)) * fx.uFocus.w;
}

fn effect(uv: vec2<f32>) -> vec4<f32> {
  let picture = sampleColor(uv);
  let centreDepth = linearDepth(sampleDepth(uv));
  let radius = focusRadius(centreDepth);
  if (radius < 0.5) { return picture; }
  let pixel = viewTexel();
  let cell = uv / pixel;
  let turn = fract(52.9829189 * fract(dot(cell, vec2<f32>(0.06711056, 0.00583715)))) * 6.2831853;
  var gathered = picture;
  var weight = 1.0;
  for (var i = 0; i < FOCUS_TAPS; i = i + 1) {
    if (f32(i) >= fx.uTaps) { break; }
    let spread = sqrt((f32(i) + 0.5) / fx.uTaps) * radius;
    let angle = f32(i) * FOCUS_GOLDEN + turn;
    let tapUv = uv + vec2<f32>(cos(angle), sin(angle)) * spread * pixel;
    let tapDepth = linearDepth(sampleDepth(tapUv));
    let reach = select(
      clamp(focusRadius(tapDepth) / max(spread, 0.5), 0.0, 1.0),
      1.0,
      tapDepth >= centreDepth
    );
    gathered = gathered + sampleColor(tapUv) * reach;
    weight = weight + reach;
  }
  return gathered / weight;
}
`,
    gl: /* glsl */ `
const int FOCUS_TAPS = 24;
const float FOCUS_GOLDEN = 2.3999632;

float focusRadius(float depth) {
  return smoothstep(uFocus.y, uFocus.z, abs(depth - uFocus.x)) * uFocus.w;
}

vec4 effect(vec2 uv) {
  vec4 picture = sampleColor(uv);
  float centreDepth = linearDepth(sampleDepth(uv));
  float radius = focusRadius(centreDepth);
  if (radius < 0.5) { return picture; }
  vec2 pixel = viewTexel();
  vec2 cell = uv / pixel;
  float turn = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec4 gathered = picture;
  float weight = 1.0;
  for (int i = 0; i < FOCUS_TAPS; i++) {
    if (float(i) >= uTaps) { break; }
    float spread = sqrt((float(i) + 0.5) / uTaps) * radius;
    float angle = float(i) * FOCUS_GOLDEN + turn;
    vec2 tapUv = uv + vec2(cos(angle), sin(angle)) * spread * pixel;
    float tapDepth = linearDepth(sampleDepth(tapUv));
    float reach = tapDepth >= centreDepth
      ? 1.0
      : clamp(focusRadius(tapDepth) / max(spread, 0.5), 0.0, 1.0);
    gathered += sampleColor(tapUv) * reach;
    weight += reach;
  }
  return gathered / weight;
}
`
};
/* ------------------------------------------------------------
   Grade
------------------------------------------------------------ */
export const gradeFragment = {
    gpu: /* wgsl */ `
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let soft = sampleColor(uv);
  let reach = inputTexel();
  let around = (
    sampleColor(uv + vec2<f32>(reach.x, 0.0)).rgb + sampleColor(uv - vec2<f32>(reach.x, 0.0)).rgb +
    sampleColor(uv + vec2<f32>(0.0, reach.y)).rgb + sampleColor(uv - vec2<f32>(0.0, reach.y)).rgb
  ) * 0.25;
  let picture = vec4<f32>(soft.rgb + (soft.rgb - around) * fx.uSharpen, soft.a);
  let fromCentre = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 0.86);
  let falloff = smoothstep(0.28, 0.82, length(fromCentre));
  let cell = uv * vec2<f32>(1273.1, 937.7) + vec2<f32>(fx.uFlicker, fx.uFlicker * 1.7);
  let speck = fract(sin(dot(cell, vec2<f32>(12.9898, 78.233))) * 43758.5453) - 0.5;
  let graded = picture.rgb * (1.0 - falloff * fx.uVignette) + vec3<f32>(speck * fx.uGrain);
  return vec4<f32>(max(graded, vec3<f32>(0.0)), picture.a);
}
`,
    gl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 soft = sampleColor(uv);
  vec2 reach = inputTexel();
  vec3 around = (
    sampleColor(uv + vec2(reach.x, 0.0)).rgb + sampleColor(uv - vec2(reach.x, 0.0)).rgb +
    sampleColor(uv + vec2(0.0, reach.y)).rgb + sampleColor(uv - vec2(0.0, reach.y)).rgb
  ) * 0.25;
  vec4 picture = vec4(soft.rgb + (soft.rgb - around) * uSharpen, soft.a);
  vec2 fromCentre = (uv - vec2(0.5)) * vec2(1.0, 0.86);
  float falloff = smoothstep(0.28, 0.82, length(fromCentre));
  vec2 cell = uv * vec2(1273.1, 937.7) + vec2(uFlicker, uFlicker * 1.7);
  float speck = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  vec3 graded = picture.rgb * (1.0 - falloff * uVignette) + vec3(speck * uGrain);
  return vec4(max(graded, vec3(0.0)), picture.a);
}
`
};
