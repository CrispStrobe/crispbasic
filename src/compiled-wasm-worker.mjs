// SPDX-License-Identifier: BSD-3-Clause
// Worker-owned command host. No source evaluation or runtime download occurs.
import {runCompiledWasm} from './compiled-wasm.mjs';

const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
const port = isNode ? (await import('node:worker_threads')).parentPort : null;
let started = false;

function send(message) {
    if (port) port.postMessage(message);
    else postMessage(message);
}

function failure(error) {
    const result = {
        code: typeof error?.code === 'string' ? error.code : 'application-error',
        message: String(error?.message || error).slice(0, 4096),
        stdout: error?.stdout instanceof Uint8Array ? error.stdout : new Uint8Array(),
        stderr: error?.stderr instanceof Uint8Array ? error.stderr : new Uint8Array()
    };
    for (const key of ['memoryBytes', 'exitCode', 'simulationTrace', 'simulationTimeMs']) {
        if (Object.hasOwn(error || {}, key)) result[key] = error[key];
    }
    return result;
}

async function execute(message) {
    if (started) return;
    started = true;
    const envelope = {version: 1, runId: message?.runId};
    try {
        if (!message || message.version !== 1 || message.type !== 'run' ||
            !Number.isSafeInteger(message.runId) || message.runId < 1 ||
            !message.options || typeof message.options !== 'object' ||
            Object.hasOwn(message.options, 'simulationHost')) {
            throw new TypeError('Invalid compiled WASM worker start record');
        }
        const result = await runCompiledWasm(message.wasm, message.options);
        send({...envelope, type: 'result', result});
    } catch (error) {
        send({...envelope, type: 'error', error: failure(error)});
    } finally {
        if (port) port.close();
        else close();
    }
}

if (port) port.once('message', execute);
else addEventListener('message', event => { void execute(event.data); }, {once: true});
