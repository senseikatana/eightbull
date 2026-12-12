/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: Tunable behavior of the pool hall: renderer budget, camera views, lamp, cue, shot power range, aiming sensitivity and playback.
export const config = {
    renderer: { minResolution: 0.6, maxResolution: 2 },
    quality: {
        order: ["full", "high", "balanced", "lean", "light"],
        tiers: {
            full: {
                pixels: 4_200_000,
                shadows: "ultra",
                contact: true,
                bloom: true,
                hazeSteps: 20,
                focusTaps: 16
            },
            high: {
                pixels: 2_600_000,
                shadows: "high",
                contact: true,
                bloom: true,
                hazeSteps: 14,
                focusTaps: 10
            },
            balanced: {
                pixels: 1_600_000,
                shadows: "high",
                contact: false,
                bloom: true,
                hazeSteps: 9,
                focusTaps: 0
            },
            lean: {
                pixels: 1_150_000,
                shadows: "high",
                contact: false,
                bloom: true,
                hazeSteps: 7,
                focusTaps: 0
            },
            light: {
                pixels: 1_000_000,
                shadows: "medium",
                contact: false,
                bloom: false,
                hazeSteps: 0,
                focusTaps: 0
            }
        },
        governor: {
            window: 20,
            settle: 10,
            leap: 3,
            gpuBudget: 11,
            frameBudget: 18.5,
            skipFrame: 250
        },
        storageKey: "eight-ball.quality.2"
    },
    save: { storageKey: "eight-ball.game", version: 1, wait: 400 },
    environment: { exposure: 0.17 },
    panorama: {
        width: 256,
        face: 128,
        ceiling: [0.04, 0.034, 0.028],
        walls: [0.1, 0.075, 0.06],
        floor: [0.95, 0.5, 0.36],
        bounce: 0.75,
        lamp: 70,
        lampSpread: 0.1,
        lampTint: [1, 0.86, 0.66]
    },
    cue: {
        mass: 0.567,
        endMass: 1e-9,
        length: 1.47,
        lean: {
            least: 0.03,
            most: 0.3,
            nose: 0.04,
            rail: 0.05,
            back: 0.05,
            ease: 9,
            clearance: 0.002,
            reach: 0.7
        },
        tip: 0.0065,
        butt: 0.014
    },
    opponent: {
        enabled: true,
        seat: 1,
        think: 3.2,
        thinkJitter: 1.2,
        minCut: 0.25,
        aimError: 0.015,
        basePower: 0.2,
        travelPower: 0.6,
        minPower: 0.25,
        maxPower: 0.85,
        levels: {
            easy: {
                aimError: 0.05,
                minCut: 0.45,
                powerError: 0.2,
                pick: 4
            },
            normal: {
                aimError: 0.015,
                minCut: 0.25,
                powerError: 0.06,
                pick: 1
            },
            hard: {
                aimError: 0.006,
                minCut: 0.15,
                powerError: 0.02,
                pick: 1
            }
        }
    },
    shot: {
        minSpeed: 0.4,
        maxSpeed: 4.6,
        curve: 1.7,
        pullBack: 0.3,
        grabLengths: [1.47, 1, 0.6, 0.3],
        grabShortest: 40,
        grabFallback: 500,
        grabMouse: 38,
        grabTouch: 56,
        armAt: 0.03,
        gripSlack: 7,
        swingBias: 1.15,
        handGain: 0.3,
        handCurve: 1.5,
        shortDraw: 0.5,
        flick: 0.5,
        sampleWindow: 70,
        sampleKeep: 240,
        heldDraw: 0.05,
        heldEase: 16,
        wheelDraw: 0.0006,
        wheelLead: 12,
        wheelWindow: 160,
        wheelQuiet: 180,
        wheelGain: 1,
        swipeGain: 1,
        swipeSpan: 24,
        gaugeHold: 2400,
        keyDraw: 0.32,
        feather: [0.026, 0.012, 2.4],
        breakPower: 0.94,
        playPower: 0.42,
        strokeTime: 0.3,
        tipLimit: 0.5,
        tipStep: 0.05,
        fineTipStep: 0.01,
        liftStep: 0.05,
        maxLift: 0.35,
        hopLift: 0.1,
        hopRange: 0.42,
        hopHeight: 0.045,
        ballMouse: 14,
        ballTouch: 26,
        ballReach: 1.15,
        mark: {
            radius: 0.0085,
            lift: 0.00025,
            glow: 0.3,
            size: 256,
            haze: 0.3,
            grains: 5600,
            grain: [0.5, 1.5],
            strength: [0.1, 0.62],
            lobes: 0.2,
            spread: 0.62
        }
    },
    placement: {
        reach: 2.6,
        rings: 6,
        around: 24,
        passes: 6,
        keyRate: 0.35,
        keyRamp: 0.2,
        keyFine: 0.3,
        ring: {
            radius: 1.55,
            width: 0.0032,
            fill: 0.07,
            rest: 0.32,
            swing: 0.22,
            held: 0.75,
            heldSize: 0.9
        },
        line: { width: 0.0032, alpha: 0.55 },
        wash: { alpha: 0.05, inset: 0.25 },
        blocked: { alpha: 1, fill: 0.45, size: 1.3, rgb: [255, 84, 68] },
        lift: { wash: 0.0003, line: 0.0005, ring: 0.0009, ghost: 0.002 },
        fade: 6
    },
    glow: { period: 2.4, swell: 0.03 },
    marking: { leastPixels: 0.6, mostPixels: 1.2 },
    calling: {
        rings: {
            size: 1.08,
            solid: 0.78,
            lift: 0.002,
            rest: 0.3,
            swing: 0.15,
            hover: 0.6
        },
        chalkRail: {
            inset: 0.05,
            fromCorner: 0.15,
            fromSide: 0.16,
            lift: 0.011,
            turn: 0.4
        },
        ease: 8,
        middle: 0.06
    },
    aim: {
        turnPerPixel: 0.0035,
        keyTurn: 0.01,
        fineKeyTurn: 0.002,
        keyRate: 1.1,
        fineKeyRate: 0.22,
        keyRamp: 0.25,
        wheelTurn: 0.0006,
        pathPoints: 9,
        pathTime: 0.9,
        objectLine: 0.3,
        previewEvents: 6,
        guide: {
            lift: 0.0007,
            width: 0.0038,
            thin: 0.8,
            spread: 3,
            approach: 0.55,
            ghost: 0.5,
            after: [0.38, 0.03],
            struck: [0.5, 0.12]
        }
    },
    camera: {
        fov: 30,
        near: 0.05,
        far: 40,
        marginAlong: 0.5,
        marginAcross: 0.24,
        elevation: 1.08,
        minElevation: 0.14,
        maxElevation: 1.38,
        minZoom: 0.4,
        maxZoom: 1.7,
        turnPerPixel: 0.006,
        liftPerPixel: 0.005,
        wheelZoom: 0.0012,
        behind: { back: 1.75, up: 0.8, ahead: 0.55, side: 0.24 },
        strike: { back: 0.36, up: 0.1, aim: 0.0286, turnPerPixel: 0.008 },
        ease: 6
    },
    effects: {
        bloom: { threshold: 1.15, intensity: 0.45, radius: 0.7, levels: 6 },
        contact: { radius: 0.11, intensity: 1.7, power: 1.5, samples: 20 },
        grade: { vignette: 0.5, grain: 0.02, sharpen: 0.12 },
        haze: {
            density: 0.013,
            overhead: 0.75,
            cone: 58,
            reach: 9,
            side: 1.5,
            length: 2.3,
            far: 1.6,
            floor: -0.05
        },
        focus: { near: 0.9, far: 3.2, maxBlur: 4 }
    },
    lamp: {
        height: 0.92,
        spread: 0.62,
        intensity: 11,
        range: 6,
        coneAngle: 64,
        penumbra: 0.85,
        bias: 0.0016,
        normalBias: 0.006,
        liningGlow: 1.6,
        bulbGlow: 9,
        beam: { angle: 42 },
        hideAbove: 0.35,
        warmFrames: 3
    },
    hall: { ceiling: 2.35 },
    dust: {
        rate: 90,
        life: [8, 14],
        size: [0.0008, 0.0024],
        speed: [0.004, 0.018],
        alpha: 0.32,
        box: { x: 2.2, y: 0.85, z: 3 },
        height: 0.45,
        sway: { reach: 0.03, pace: 0.4 }
    },
    table: {
        railWidth: 0.1,
        railLift: 0.006,
        cornerRound: 0.085,
        collarAnchor: 0.2,
        collarSteps: 22,
        linerDrop: 0.07,
        apronInset: 0.006,
        grainRings: 70,
        grainPores: 0.1,
        grainRough: 0.06,
        pocketGap: 0.028,
        rimTube: 0.007,
        rimOut: 0.004,
        cushionUnder: 0.62,
        bullnose: 0.006,
        blind: 0.1,
        blindReturn: 0.045,
        shield: {
            corner: { drop: 0.128, offset: 0.03, mark: 0.062, size: 0.5, wing: 5 },
            side: { drop: 0.112, offset: 0.02, mark: 0.056, size: 0.4, wing: 3 }
        },
        net: [
            [0.05, -0.04],
            [0.054, -0.1],
            [0.052, -0.14],
            [0.043, -0.178],
            [0.032, -0.202],
            [0.028, -0.212],
            [0.034, -0.218],
            [0.0005, -0.22]
        ],
        sock: { rim: 0.1, lip: -0.036, wall: 0.004 },
        leatherGrain: [5200, 0.05, 0.07],
        felt: [1050, 0.5, 7, 2.6],
        iron: { out: 0.011, tube: 0.011, lift: -0.0035, steps: 96 },
        cushion: [
            [1, 1.109],
            [0.6, 1.085],
            [0.28, 1.055],
            [0.1, 1.03],
            [0.025, 1.006],
            [0, 0.975],
            [0.02, 0.94],
            [0.1, 0.86],
            [0.3, 0.56],
            [0.5, 0.22],
            [0.6, 0]
        ],
        cabinet: {
            topInset: 0.14,
            sideInset: 0.165,
            endInset: 0.25,
            depth: 0.27,
            sideArch: 0.1,
            endArch: 0.055,
            steps: 28,
            board: { drop: 0.15, thick: 0.012, gap: 0.004 },
            bead: 0.008,
            moulding: 0.006
        },
        claw: {
            inset: 0.05,
            cap: 0.23,
            caps: 0.05,
            ball: 0.055,
            talon: 0.022,
            square: 3.4,
            claws: [-0.75, 0, 0.75, 3.14159],
            spine: [
                [0, -0.05, 0.088],
                [0.02, 0.05, 0.096],
                [0.05, 0.2, 0.09],
                [0.054, 0.38, 0.066],
                [0.026, 0.54, 0.043],
                [-0.008, 0.68, 0.033],
                [-0.014, 0.8, 0.036]
            ]
        },
        slate: 0.03,
        chute: 0.1,
        chuteBack: 0.23,
        ironOut: 0.011,
        ironTube: 0.011,
        sightLong: 0.026,
        sightShort: 0.012,
        carpetWeave: [420, 0.4, 1.4, 0.3],
        weaveNear: 0.45,
        carpetFade: [1.5, 3.1],
        apronDrop: 0.2,
        bedBelow: 0.02,
        sightEvery: 8,
        sightRadius: 0.006,
        legInset: 0.16,
        legWidth: 0.11,
        floorDrop: 0.78,
        floorSize: 14
    },
    balls: {
        segments: 56,
        textureSize: 1024,
        shade: 3.6,
        shadeLift: 0.0007,
        shadeStops: [
            [0, 0.62],
            [0.3, 0.5],
            [0.55, 0.2],
            [1, 0]
        ],
        pile: [
            [0, 0, -0.178],
            [0.014, 0.008, -0.128],
            [-0.012, -0.01, -0.079],
            [0.01, -0.008, -0.03]
        ],
        fall: { gravity: 9.81, slide: 0.2, bounce: 0.22 },
        roughness: 0.55,
        wear: {
            gloss: 0.18,
            smudges: 14,
            smudgeSize: [0.03, 0.11],
            smudgeDull: [0.1, 0.3],
            scratches: 46,
            scratchLength: [0.008, 0.06],
            scratchDull: [0.35, 0.8],
            scuffs: 260,
            paintScratch: 0.07,
            paintSmudge: 0.035,
            nicks: 9
        }
    },
    playback: { speed: 1, sink: 0.25, lead: 0.15, longestStep: 0.05 },
    sound: {
        recordings: {
            folder: "./game/sounds/",
            kinds: {
                strike: ["strike-1", "strike-2"],
                ball: ["clack-1", "clack-2", "clack-3"],
                pocket: ["pocket-1"]
            },
            levels: { strike: 0.75, ball: 0.85, pocket: 0.8 },
            wander: 0.04,
            dull: 2400,
            bright: 18000
        },
        level: 0.5,
        fullSpeed: 5,
        floor: 0.06,
        attack: 0.0007,
        lead: 0.012,
        tail: 8,
        crowd: { window: 0.03, most: 5, duck: 0.6 },
        limiter: {
            threshold: -16,
            knee: 10,
            ratio: 14,
            attack: 0.001,
            release: 0.12
        },
        clipPoints: 1024,
        clipDrive: 1.4
    }
};
