/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
// Intended use: The main thread's side of the shot worker: starts a shot, hands each batch of events to the caller, and drops a shot that a newer one or a new rack has replaced. Falls back to working the shot out in place when a worker cannot start.
import { simulate } from "/game/app/physics/simulate.01393a75a3a2cea74af5.js";
const inPlace = () => ({
    run: (shot, receive) => receive(simulate(shot), true),
    warm: () => undefined,
    cancel: () => undefined
});
export const openShotRunner = () => {
    const held = {
        worker: undefined,
        id: 0,
        busy: false,
        broken: false,
        shot: undefined,
        receive: undefined
    };
    const fallback = inPlace();
    const rescue = () => {
        held.broken = true;
        held.worker?.terminate();
        held.worker = undefined;
        if (!held.busy || !held.shot || !held.receive)
            return;
        held.busy = false;
        fallback.run(held.shot, held.receive);
    };
    const start = () => {
        try {
            const worker = new Worker(new URL("/game/app/physics/worker.f5a9275c8ad257c49a20.js", import.meta.url), {
                type: "module"
            });
            worker.addEventListener("message", (message) => {
                const { id, frames, done } = message.data;
                if (id !== held.id || !held.receive)
                    return;
                if (done)
                    held.busy = false;
                held.receive(frames, done);
            });
            worker.addEventListener("error", rescue);
            worker.addEventListener("messageerror", rescue);
            return worker;
        }
        catch {
            return undefined;
        }
    };
    const stop = () => {
        held.worker?.terminate();
        held.worker = undefined;
        held.busy = false;
    };
    held.worker = start();
    return {
        run: (shot, receive) => {
            held.id += 1;
            held.receive = receive;
            held.shot = shot;
            if (held.busy)
                stop();
            if (!held.broken)
                held.worker ??= start();
            if (!held.worker) {
                fallback.run(shot, receive);
                return;
            }
            held.busy = true;
            const ask = { id: held.id, shot };
            held.worker.postMessage(ask);
        },
        warm: (shot) => {
            if (held.busy || !held.worker)
                return;
            const ask = { id: -1, shot };
            held.worker.postMessage(ask);
        },
        cancel: () => {
            held.id += 1;
            held.receive = undefined;
            if (held.busy)
                stop();
        }
    };
};
