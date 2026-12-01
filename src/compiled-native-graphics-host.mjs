// SPDX-License-Identifier: BSD-3-Clause
// Native pipe/mailbox host bridge for compiled CrispBASIC graphics programs.
// Speaks the exact request ABI documented in docs/compiled-graphics-abi.md
// without embedding any BASIC interpreter parser or evaluator in the binary.
import {spawn} from 'node:child_process';

const REQUEST_MAGIC = 0x43424758; // "CBGX"
const RESPONSE_MAGIC = 0x43424752; // "CBGR"

function encodeResponse(status, results) {
    const out = Buffer.alloc(12 + results.length * 4);
    out.writeInt32LE(RESPONSE_MAGIC, 0);
    out.writeInt32LE(status | 0, 4);
    out.writeInt32LE(results.length | 0, 8);
    for (let i = 0; i < results.length; i++) out.writeInt32LE(results[i] | 0, 12 + i * 4);
    return out;
}

/**
 * Execute a compiled native CrispBASIC executable connected to a graphics
 * provider over the native pipe bridge (fd 3 requests, fd 4 responses).
 *
 * The provider may implement:
 * - `onOutput(chunk: Uint8Array)` — receives raw stdout/VDU bytes in order
 * - `request(operation, args, {resultCount, rawPayload, stdoutSoFar})` —
 *   returns either an array of int32 results, `{status, results}`, or a Promise
 *   resolving to either.
 */
export async function runCompiledNativeGraphics(
    executable,
    {
        args = [],
        cwd,
        env = {},
        input = '',
        provider,
        timeoutMs = 15000,
        maxOutputBytes = 1 << 20
    } = {}
) {
    if (!provider || typeof provider.request !== 'function')
        throw new TypeError('runCompiledNativeGraphics requires a provider with a request() method');

    return new Promise((resolve, reject) => {
        const child = spawn(executable, args, {
            cwd,
            shell: false,
            env: {
                ...process.env,
                ...env,
                CRISPBASIC_GFX_REQ_FD: '3',
                CRISPBASIC_GFX_RES_FD: '4'
            },
            stdio: ['pipe', 'pipe', 'pipe', 'pipe', 'pipe']
        });

        const stdoutChunks = [];
        const stderrChunks = [];
        const requests = [];
        let stdoutBytes = 0;
        let stderrBytes = 0;
        let settled = false;
        let reqBuffer = Buffer.alloc(0);
        let processing = Promise.resolve();

        const failAndKill = err => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { child.kill('SIGKILL'); } catch {}
            reject(err);
        };

        const timer = setTimeout(() => {
            failAndKill(new Error(`Compiled native graphics process timed out after ${timeoutMs} ms`));
        }, timeoutMs);

        child.on('error', failAndKill);

        child.stdout.on('data', chunk => {
            stdoutBytes += chunk.length;
            if (stdoutBytes > maxOutputBytes) {
                failAndKill(new Error(`Compiled native graphics stdout exceeded ${maxOutputBytes} bytes`));
                return;
            }
            stdoutChunks.push(chunk);
            if (typeof provider.onOutput === 'function') provider.onOutput(chunk);
        });

        child.stderr.on('data', chunk => {
            stderrBytes += chunk.length;
            if (stderrBytes <= maxOutputBytes) stderrChunks.push(chunk);
        });

        const handlePacket = async (operation, argCount, resultCount, payload) => {
            let parsedArgs;
            if (operation === 16) {
                parsedArgs = Buffer.from(payload);
            } else {
                parsedArgs = [];
                for (let i = 0; i < argCount; i++) parsedArgs.push(payload.readInt32LE(i * 4));
            }
            const stdoutSoFar = Buffer.concat(stdoutChunks);
            const record = {operation, args: parsedArgs, resultCount, stdoutBytes: stdoutSoFar.length};
            let status = 0;
            let results = new Array(resultCount).fill(0);
            try {
                const reply = await provider.request(operation, parsedArgs, {
                    resultCount,
                    rawPayload: payload,
                    stdoutSoFar
                });
                if (Array.isArray(reply)) {
                    results = reply.map(v => v | 0);
                } else if (reply && typeof reply === 'object') {
                    status = (reply.status ?? 0) | 0;
                    if (Array.isArray(reply.results)) results = reply.results.map(v => v | 0);
                }
            } catch {
                status = 1;
            }
            if (status === 0 && results.length !== resultCount) status = 1;
            record.status = status;
            record.results = results;
            requests.push(record);
            if (!settled && child.stdio[4] && !child.stdio[4].destroyed) {
                child.stdio[4].write(encodeResponse(status, status === 0 ? results : []));
            }
        };

        const drainBuffer = () => {
            while (reqBuffer.length >= 20) {
                const magic = reqBuffer.readInt32LE(0);
                if (magic !== REQUEST_MAGIC) {
                    failAndKill(new Error(`Invalid native graphics request magic: 0x${(magic >>> 0).toString(16)}`));
                    return;
                }
                const operation = reqBuffer.readInt32LE(4);
                const argCount = reqBuffer.readInt32LE(8);
                const resultCount = reqBuffer.readInt32LE(12);
                const payloadBytes = reqBuffer.readInt32LE(16);
                if (payloadBytes < 0 || payloadBytes > 65536 || resultCount < 0 || resultCount > 3) {
                    failAndKill(new Error(`Invalid native graphics packet bounds: payload=${payloadBytes}, results=${resultCount}`));
                    return;
                }
                if (reqBuffer.length < 20 + payloadBytes) return;
                const payload = Buffer.from(reqBuffer.subarray(20, 20 + payloadBytes));
                reqBuffer = reqBuffer.subarray(20 + payloadBytes);
                processing = processing.then(() => handlePacket(operation, argCount, resultCount, payload));
            }
        };

        child.stdio[3].on('data', chunk => {
            reqBuffer = reqBuffer.length ? Buffer.concat([reqBuffer, chunk]) : chunk;
            drainBuffer();
        });

        child.stdin.on('error', () => {});
        child.stdin.end(Buffer.from(input, 'latin1'));

        child.once('close', (exitCode, signal) => {
            processing.then(() => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve({
                    exitCode,
                    signal,
                    stdout: Buffer.concat(stdoutChunks),
                    stderr: Buffer.concat(stderrChunks),
                    requests
                });
            }, failAndKill);
        });
    });
}
