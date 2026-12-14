// SPDX-License-Identifier: BSD-3-Clause
import {detokenizeBbc} from './detokenize.mjs';

export const SDLIDE_DEBUG_STATUS = '/tmp/sdldebug.dat';
export const SDLIDE_DEBUG_COMMAND = '/tmp/sdldebug.cmd';
const STATUS_WORD = 0, COMMAND_WORD = 1, PRELUDE_BYTES = 512;
const PAUSED = 2, FINISHED = 3;
const PAUSE = 1, CONTINUE = 2, STEP = 3, STOP = 4, RUN_TO_RANGE = 5;

export function sdlideDebugMailbox(buffer) {
    if (typeof SharedArrayBuffer !== 'function' || !(buffer instanceof SharedArrayBuffer) || buffer.byteLength !== 16)
        throw new TypeError('SDLIDE debugging requires a 16-byte SharedArrayBuffer');
    return new BigInt64Array(buffer);
}

export function readSDLIDEDebugStatus(mailbox) {
    const word = Atomics.load(mailbox, STATUS_WORD);
    if (word === 0n) return null;
    const bytes = new Uint8Array(10);
    const view = new DataView(bytes.buffer);
    view.setInt32(0, Number(BigInt.asIntN(32, word)), true);
    view.setInt32(4, -1, true); // No error-line offset in the portable status.
    view.setUint16(8, Number(word >> 32n), true);
    return bytes;
}

export function writeSDLIDEDebugCommand(mailbox, bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, 8);
    Atomics.store(mailbox, COMMAND_WORD, view.getBigInt64(0, true));
}

/** Preserve every program offset recorded by the editor. Only the locked
 * debug prelude is replaced, and profiling and ordinary Run keep their bytes. */
export function prepareSDLIDEDebugProgram({path, program}) {
    if (!path.startsWith('/tmp/') || !path.endsWith('.tmp') || program.length <= PRELUDE_BYTES) return null;
    const length = program[0];
    if (length < 4 || program[length - 1] !== 13 || program[1] !== 0 || program[2] !== 0) return null;
    const entryLength = program[PRELUDE_BYTES];
    if (entryLength < 4 || program[PRELUDE_BYTES + entryLength - 1] !== 13) return null;
    const first = Uint8Array.of(...program.subarray(0, length), 0, 255, 255);
    if (detokenizeBbc(first).trim() !== 'P% = FALSE : CALL @lib$+"sdldebug"') return null;
    const bytes = Uint8Array.from(program);
    bytes.fill(32, 3, length - 1);
    // The pinned desktop debugger waits 20 centiseconds for the editor's
    // initial Run to Cursor command. Keep that handoff before PAGE moves.
    bytes.set([0x0b, 32, 50, 48], 3); // WAIT 20
    return {program: bytes, environment: {CRISP_BASIC_DEBUG: '1', CRISP_BASIC_DEBUG_ENTRY_OFFSET: '512'}};
}

function sendCommand(runtime, word, state) {
    const low = Number(BigInt.asIntN(32, word)), high = Number(word >> 32n);
    if (low === -1) return runtime._crisp_sdl_debug_command(STOP);
    if (high === 0x10000000) {
        if (low === 0) return state !== PAUSED || runtime._crisp_sdl_debug_command(CONTINUE);
        if (low === 1) return runtime._crisp_sdl_debug_command(state === PAUSED ? STEP : PAUSE);
    }
    if (low >= PRELUDE_BYTES && high > low)
        return runtime._crisp_sdl_debug_command(RUN_TO_RANGE, low - PRELUDE_BYTES, high - PRELUDE_BYTES);
    return true; // An unsupported command has no effect on the child.
}

/** Values are the interpreter's display strings. Reading them does not
 * evaluate BASIC expressions or read live variable storage. */
export function readSDLIDEWebVariables(runtime) {
    if (typeof runtime._crisp_sdl_debug_variables_epoch !== 'function' ||
        runtime._crisp_sdl_debug_state() !== PAUSED) return null;
    const epoch = runtime._crisp_sdl_debug_variables_epoch();
    if (!epoch || epoch % 2) return null;
    const length = runtime._crisp_sdl_debug_variables_length(), start = runtime._crisp_sdl_debug_variables();
    const heap = runtime.HEAPU8;
    if (!ArrayBuffer.isView(heap) || heap.BYTES_PER_ELEMENT !== 1 ||
        !Number.isInteger(start) || start < 0 || !Number.isInteger(length) ||
        length < 1 || length > 16384 || start + length > heap.length) return null;
    const bytes = new Uint8Array(heap.buffer, heap.byteOffset + start, length).slice();
    if (runtime._crisp_sdl_debug_state() !== PAUSED ||
        runtime._crisp_sdl_debug_variables_epoch() !== epoch) return null;
    const decoder = new TextDecoder();
    const variables = [];
    for (let offset = 1; offset < bytes.length;) {
        const name = bytes[offset++], value = bytes[offset++];
        const endOfName = offset + name, endOfValue = endOfName + value;
        if (!name || !value || endOfValue > bytes.length) return null;
        variables.push({name: decoder.decode(bytes.subarray(offset, endOfName)),
            value: decoder.decode(bytes.subarray(endOfName, endOfValue))});
        offset = endOfValue;
    }
    return {variables, limited: Boolean(bytes[0])};
}

/** A host owns one mailbox per editor and binds it to its current debug
 * child. The returned disconnect function is safe to call again. */
export function createSDLIDEWebDebugger({onVariables} = {}) {
    if (onVariables !== undefined && typeof onVariables !== 'function')
        throw new TypeError('onVariables must be a function');
    const buffer = new SharedArrayBuffer(16);
    const mailbox = sdlideDebugMailbox(buffer);
    let disconnect;
    return {
        editorOptions: {sdlideDebugMailbox: buffer},
        connect(runtime) {
            disconnect?.();
            if (typeof runtime._crisp_sdl_debug_state !== 'function' ||
                typeof runtime._crisp_sdl_debug_position !== 'function' ||
                typeof runtime._crisp_sdl_debug_command !== 'function')
                throw new Error('SDLIDE debugging requires an SDL web runtime with interpreter debugger controls');
            Atomics.store(mailbox, COMMAND_WORD, 0n);
            let heartbeat = 0, variableEpoch = 0;
            const timer = setInterval(() => {
                const state = runtime._crisp_sdl_debug_state();
                if (state === FINISHED) return close();
                if (!state) return;
                heartbeat = (heartbeat + 2) & 255;
                const flags = heartbeat | (state === PAUSED ? 0x200 : 0);
                const position = PRELUDE_BYTES + runtime._crisp_sdl_debug_position();
                Atomics.store(mailbox, STATUS_WORD, (BigInt(flags) << 32n) | BigInt.asUintN(32, BigInt(position)));
                const command = Atomics.load(mailbox, COMMAND_WORD);
                if (command && sendCommand(runtime, command, state))
                    Atomics.compareExchange(mailbox, COMMAND_WORD, command, 0n);
                if (onVariables) {
                    const epoch = state === PAUSED ? runtime._crisp_sdl_debug_variables_epoch?.() ?? 0 : 0;
                    if (epoch !== variableEpoch) {
                        const snapshot = epoch ? readSDLIDEWebVariables(runtime) : null;
                        if (!epoch || snapshot) {
                            variableEpoch = epoch;
                            onVariables(snapshot);
                        }
                    }
                }
            }, 25);
            function close() {
                clearInterval(timer);
                if (disconnect !== close) return;
                Atomics.store(mailbox, STATUS_WORD, 0n);
                Atomics.store(mailbox, COMMAND_WORD, 0n);
                disconnect = undefined;
                if (variableEpoch) onVariables?.(null);
            }
            disconnect = close;
            return close;
        }
    };
}
