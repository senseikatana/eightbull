/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The sounds of the table: recorded cue strikes, ball clacks and pocket drops, with cushions and jaws synthesized in the browser, each as loud and as bright as the impact was hard, mixed through a limiter so a break never clips. Until the recordings load, every sound is synthesized.
import { config } from "/game/app/config.0a3fcec351e1d6385d72.js";
const voices = {
    strike: {
        partials: [
            [410, 0.6, 0.012],
            [960, 0.32, 0.007],
            [1650, 0.14, 0.004]
        ],
        burst: { filter: "bandpass", colour: 1700, level: 0.4, decay: 0.004 },
        wander: 0.03,
        level: 0.6
    },
    ball: {
        partials: [
            [1850, 0.5, 0.009],
            [3150, 0.4, 0.006],
            [4800, 0.26, 0.0035],
            [7100, 0.14, 0.002]
        ],
        burst: { filter: "highpass", colour: 2600, level: 0.55, decay: 0.0018 },
        wander: 0.035,
        level: 0.8
    },
    cushion: {
        partials: [
            [150, 0.7, 0.03],
            [96, 0.45, 0.045]
        ],
        burst: { filter: "lowpass", colour: 520, level: 0.5, decay: 0.02 },
        wander: 0.06,
        level: 0.7
    },
    jaw: {
        partials: [
            [240, 0.55, 0.022],
            [520, 0.2, 0.012]
        ],
        burst: { filter: "bandpass", colour: 900, level: 0.45, decay: 0.012 },
        wander: 0.06,
        level: 0.6
    },
    pocket: {
        partials: [
            [112, 0.6, 0.06],
            [70, 0.5, 0.09]
        ],
        burst: { filter: "lowpass", colour: 380, level: 0.7, decay: 0.07 },
        wander: 0.08,
        level: 0.8
    },
    transition: undefined
};
const recorded = config.sound.recordings;
const loadTakes = (desk) => Object.entries(recorded.kinds).forEach(([kind, names]) => void Promise.all(names.map((name) => fetch(`${recorded.folder}${name}.wav`)
    .then((response) => {
    if (!response.ok)
        throw new Error(`${name}: ${response.status}`);
    return response.arrayBuffer();
})
    .then((bytes) => desk.context.decodeAudioData(bytes))))
    .then((buffers) => {
    desk.takes[kind] = buffers;
})
    .catch(() => undefined));
const softClip = () => {
    const { clipPoints, clipDrive } = config.sound;
    return Float32Array.from({ length: clipPoints }, (_, index) => {
        const at = (index / (clipPoints - 1)) * 2 - 1;
        return Math.tanh(at * clipDrive) / Math.tanh(clipDrive);
    });
};
const openDesk = () => {
    const context = new AudioContext({ latencyHint: "interactive" });
    const hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
    hiss
        .getChannelData(0)
        .forEach((_, index, samples) => (samples[index] = Math.random() * 2 - 1));
    const bus = context.createGain();
    const limiter = context.createDynamicsCompressor();
    const ceiling = context.createWaveShaper();
    const { limiter: limit } = config.sound;
    bus.gain.value = config.sound.level;
    limiter.threshold.value = limit.threshold;
    limiter.knee.value = limit.knee;
    limiter.ratio.value = limit.ratio;
    limiter.attack.value = limit.attack;
    limiter.release.value = limit.release;
    ceiling.curve = softClip();
    ceiling.oversample = "2x";
    bus.connect(limiter).connect(ceiling).connect(context.destination);
    const desk = { context, hiss, bus, takes: {} };
    loadTakes(desk);
    return desk;
};
export const openSound = () => {
    const held = {
        desk: undefined,
        muted: false,
        recent: [],
        last: {}
    };
    const pickTake = (kind, takes) => {
        const previous = held.last[kind];
        const choices = takes
            .map((_, index) => index)
            .filter((index) => takes.length === 1 || index !== previous);
        const index = choices[Math.floor(Math.random() * choices.length)];
        held.last[kind] = index;
        return takes[index];
    };
    return {
        wake: () => {
            held.desk ??= openDesk();
            void held.desk.context.resume();
        },
        mute: (muted) => {
            held.muted = muted;
        },
        play: ({ event, speed, delay }) => {
            const voice = voices[event.kind];
            const { desk } = held;
            if (!voice || !desk || held.muted)
                return;
            const takes = desk.takes[event.kind];
            const { context, hiss, bus } = desk;
            const { attack, lead, crowd, tail, floor, fullSpeed } = config.sound;
            if (context.state !== "running")
                return;
            const starts = context.currentTime + lead + delay;
            held.recent = held.recent.filter((time) => starts - time < crowd.window);
            if (held.recent.length >= crowd.most)
                return;
            const strength = Math.min(1, speed / fullSpeed) ** 0.7;
            const loudness = (voice.level * (floor + (1 - floor) * strength)) /
                (1 + held.recent.length * crowd.duck);
            held.recent = [...held.recent, starts];
            const out = context.createGain();
            out.gain.value = loudness;
            out.connect(bus);
            if (takes && takes.length > 0) {
                const kind = event.kind;
                out.gain.value =
                    (recorded.levels[kind] * (floor + (1 - floor) * strength)) /
                        (1 + (held.recent.length - 1) * crowd.duck);
                const take = context.createBufferSource();
                const tone = context.createBiquadFilter();
                take.buffer = pickTake(event.kind, takes);
                take.playbackRate.value = 1 + (Math.random() * 2 - 1) * recorded.wander;
                tone.type = "lowpass";
                tone.Q.value = 0.5;
                tone.frequency.value =
                    recorded.dull * (recorded.bright / recorded.dull) ** strength;
                take.connect(tone).connect(out);
                take.onended = () => out.disconnect();
                take.start(starts);
                return;
            }
            const ring = (level, decay) => {
                const envelope = context.createGain();
                envelope.gain.setValueAtTime(0, starts);
                envelope.gain.linearRampToValueAtTime(level, starts + attack);
                envelope.gain.setTargetAtTime(0, starts + attack, decay);
                envelope.connect(out);
                return envelope;
            };
            const pitch = 1 + (Math.random() * 2 - 1) * voice.wander;
            const longest = Math.max(voice.burst.decay, ...voice.partials.map(([, , decay]) => decay));
            const closing = (source, decay) => {
                if (decay === longest)
                    source.onended = () => out.disconnect();
            };
            voice.partials.forEach(([tone, level, decay], index) => {
                const bright = index === 0 ? 1 : strength ** (index * 0.6);
                const partial = context.createOscillator();
                partial.frequency.value = tone * pitch;
                partial.connect(ring(level * bright, decay));
                partial.start(starts);
                partial.stop(starts + attack + decay * tail);
                closing(partial, decay);
            });
            const grain = context.createBufferSource();
            const filter = context.createBiquadFilter();
            grain.buffer = hiss;
            filter.type = voice.burst.filter;
            filter.frequency.value = voice.burst.colour * (0.6 + 0.4 * strength);
            grain.connect(filter).connect(ring(voice.burst.level, voice.burst.decay));
            grain.start(starts, Math.random() * 0.2, attack + voice.burst.decay * tail);
            closing(grain, voice.burst.decay);
        }
    };
};
