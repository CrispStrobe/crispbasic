// SPDX-License-Identifier: BSD-3-Clause
// Shared constants and validators for CrispBASIC's source-level debug protocol v1.

export const DEBUG_PROTOCOL_VERSION = 1;
export const MAX_DEBUG_BREAKPOINTS = 64;

export const DEBUG_COMMANDS = Object.freeze([
    'setBreakpoints',
    'continue',
    'step',
    'next',
    'stepOut',
    'inspect',
    'terminate'
]);

export function validateBreakpoints(lines) {
    if (!Array.isArray(lines)) throw new TypeError('breakpoints must be an array of positive line numbers');
    if (lines.length > MAX_DEBUG_BREAKPOINTS)
        throw new RangeError(`at most ${MAX_DEBUG_BREAKPOINTS} breakpoints are supported`);
    const normalized = [];
    const seen = new Set();
    for (const line of lines) {
        if (!Number.isSafeInteger(line) || line < 1)
            throw new TypeError(`invalid breakpoint line: ${line}`);
        if (!seen.has(line)) {
            seen.add(line);
            normalized.push(line);
        }
    }
    return normalized;
}

export function encodeDebugCommand(cmd, payload = {}) {
    if (!DEBUG_COMMANDS.includes(cmd)) throw new TypeError(`unknown debug command: ${cmd}`);
    return JSON.stringify({cmd, ...payload}) + '\n';
}

export function parseDebugEvent(line) {
    const parsed = JSON.parse(line);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.event !== 'string')
        throw new Error(`malformed debug event: ${line}`);
    return parsed;
}
