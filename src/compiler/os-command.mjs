// SPDX-License-Identifier: BSD-3-Clause
// Independent model of the pinned BBCSDL star-command lookup. The table and
// its order are observable: a binary search, '.' abbreviation and a RUN
// fallback decide which command executes. This module only classifies the
// literal command text; executing a command is the generator's decision.

// Sorted exactly as the reference table (byte order of lowercase ASCII).
export const OS_COMMANDS = Object.freeze([
    'bye', 'cd', 'chdir', 'copy', 'del', 'delete', 'dir', 'display',
    'dump', 'ega', 'era', 'erase', 'esc', 'exec', 'float', 'font', 'fx',
    'gsave', 'help', 'hex', 'input', 'key', 'list', 'load', 'lock', 'lowercase',
    'md', 'mdisplay', 'mkdir', 'noega', 'osk', 'output', 'quit', 'rd', 'refresh',
    'ren', 'rename', 'rmdir', 'run', 'save', 'screensave', 'spool', 'spoolon',
    'stereo', 'sys', 'tempo', 'timer', 'tv', 'type', 'unlock', 'voice'
]);
const POWR2 = 32;

const lower = text => text.replace(/[A-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 32));
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // Code-unit order; text is Latin-1 bytes.

/** Classify star-command text: the bytes after `*` up to the end of the
 * physical line. Returns {kind: 'empty'} for a blank or `|` comment command,
 * otherwise {kind: 'command', name, argumentOffset}, where name is the
 * reference table entry, 'dir' for a leading '.', or 'run' for an unmatched
 * name, and argumentOffset indexes the first argument byte in text. */
export function resolveOSCommand(text) {
    let start = 0;
    while (text[start] === ' ') start++;
    if (start === text.length || text[start] === '|') return {kind: 'empty'};
    const cpy = lower(text.slice(start));
    let b = 0;
    for (let h = POWR2; h > 0; h >>= 1)
        if (b + h < OS_COMMANDS.length && compare(cpy, OS_COMMANDS[b + h]) >= 0) b += h;
    // Without a dot the reference subtracts a null pointer; the resulting
    // index is neither zero nor a usable abbreviation length.
    const dot = cpy.indexOf('.');
    if (dot > 0 && b + 1 < OS_COMMANDS.length && dot <= OS_COMMANDS[b + 1].length &&
        OS_COMMANDS[b + 1].startsWith(cpy.slice(0, dot)))
        b++;
    let p = 0, q = 0;
    const name = OS_COMMANDS[b];
    while (p < cpy.length && q < name.length && cpy[p] === name[q]) { p++; q++; }
    let command = name;
    if (cpy[p] === '.') p++;
    else if (q < name.length) {
        command = 'run';
        p = cpy[0] === '*' || cpy[0] === '/' ? 1 : 0;
    }
    if (dot === 0) command = 'dir';
    let argumentOffset = start + p;
    while (text[argumentOffset] === ' ') argumentOffset++;
    return {kind: 'command', name: command, argumentOffset};
}

/** The reference ON/OFF argument rule: skip one byte whose bits match 'O',
 * then read a C `%x` integer; the command is ON exactly when that integer is
 * zero or absent. Returns null when more than eight significant hex digits
 * would make the stored value depend on the host C library. */
export function parseOnOff(argument) {
    let i = 0;
    if (argument.length && (argument.charCodeAt(0) & 0x5f) === 0x4f) i++;
    while (i < argument.length && ' \t\n\v\f\r'.includes(argument[i])) i++;
    if (argument[i] === '+' || argument[i] === '-') i++;
    const hex = /^(?:0[xX](?=[0-9A-Fa-f]))?([0-9A-Fa-f]*)/.exec(argument.slice(i))[1];
    const significant = hex.replace(/^0+/, '');
    if (significant.length > 8) return null;
    return {on: significant.length === 0};
}
