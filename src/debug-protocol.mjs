// SPDX-License-Identifier: BSD-3-Clause
// Shared, bounded protocol for compiled POSIX debug sessions.
export const DEBUG_PROTOCOL_VERSION = 1;
export const MAX_DEBUG_BREAKPOINTS = 64;
export const MAX_DEBUG_LINE = 0x7fffffff;
export const MAX_DEBUG_COMMAND_BYTES = 2048;
export const DEBUG_COMMANDS = Object.freeze([
    'setBreakpoints', 'continue', 'step', 'next', 'stepOut', 'inspect', 'terminate'
]);

export function validateBreakpoints(lines) {
    if (!Array.isArray(lines)) throw new TypeError('breakpoints must be an array of positive line numbers');
    if (lines.length > MAX_DEBUG_BREAKPOINTS)
        throw new RangeError(`at most ${MAX_DEBUG_BREAKPOINTS} breakpoints are supported`);
    for (const line of lines)
        if (!Number.isSafeInteger(line) || line < 1 || line > MAX_DEBUG_LINE)
            throw new TypeError(`invalid breakpoint line: ${line}`);
    return [...new Set(lines)];
}

export function encodeDebugCommand(cmd, payload = {}) {
    if (!DEBUG_COMMANDS.includes(cmd)) throw new TypeError(`unknown debug command: ${cmd}`);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
        Object.keys(payload).some(key => cmd !== 'setBreakpoints' || key !== 'lines'))
        throw new TypeError('unexpected debug command payload');
    const command = cmd === 'setBreakpoints' ? {cmd, lines: validateBreakpoints(payload.lines)} : {cmd};
    return JSON.stringify(command) + '\n';
}

export function parseDebugEvent(line) {
    const event = JSON.parse(line);
    const object = value => value && typeof value === 'object' && !Array.isArray(value);
    const keys = (value, expected) => Object.keys(value).length === expected.length &&
        expected.every(key => Object.hasOwn(value, key));
    const integer = (value, min = 1) => Number.isSafeInteger(value) && value >= min && value <= MAX_DEBUG_LINE;
    let valid = object(event);
    if (valid && event.event === 'stopped') {
        valid = keys(event, ['event', 'reason', 'line', 'basicLine', 'depth']) &&
            ['entry', 'step', 'breakpoint'].includes(event.reason) && integer(event.line) &&
            integer(event.basicLine) && integer(event.depth, 0);
    } else if (valid && event.event === 'variables') {
        valid = keys(event, ['event', 'variables']) && Array.isArray(event.variables) &&
            event.variables.every(variable => object(variable) && keys(variable, ['name', 'kind', 'value']) &&
                typeof variable.name === 'string' && variable.name.length > 0 &&
                ['string', 'integer', 'real'].includes(variable.kind) && typeof variable.value === 'string' &&
                (variable.kind !== 'integer' || /^(?:0|-[1-9]\d*|[1-9]\d*)$/.test(variable.value)) &&
                (variable.kind !== 'real' || /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(variable.value)));
    } else valid = false;
    if (!valid) throw new Error('Malformed or unsupported debug event');
    return event;
}
