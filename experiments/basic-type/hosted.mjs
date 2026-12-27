// SPDX-License-Identifier: BSD-3-Clause
import {createWasmSession} from '../../src/wasm-session.mjs';
import runtime from 'crispbasic-hosted:runtime';

export async function runHosted(source, {filename, input, signal} = {}) {
    const session = createWasmSession({
        ...runtime, timeoutMs: 30000, maxOutputBytes: 65536, sound: false
    });
    try {
        const {output, status, exitCode, error} = await session.run(source, {filename, input, signal});
        return {output, status, exitCode, ...(error ? {error} : {})};
    } finally {
        await session.dispose();
    }
}
