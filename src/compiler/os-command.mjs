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

/** A C `sscanf("%i")` read into an int that starts at zero, as used by *SYS:
 * optional white space and sign, then 0x/0X hexadecimal, 0 octal or
 * decimal digits; no digits leaves zero. Returns null when the magnitude
 * reaches 2^31, where the stored value depends on the host C library. */
export function parseCInteger(argument) {
    let i = 0;
    while (i < argument.length && ' \t\n\v\f\r'.includes(argument[i])) i++;
    let negative = false;
    if (argument[i] === '+' || argument[i] === '-') negative = argument[i++] === '-';
    const rest = argument.slice(i);
    let digits, base;
    if (/^0[xX][0-9A-Fa-f]/.test(rest)) [digits, base] = [/^0[xX]([0-9A-Fa-f]+)/.exec(rest)[1], 16];
    else if (rest[0] === '0') [digits, base] = [/^0([0-7]*)/.exec(rest)[1] || '0', 8];
    else [digits, base] = [/^[0-9]*/.exec(rest)[0], 10];
    if (!digits) return {value: 0};
    const magnitude = BigInt(base === 10 ? digits : (base === 16 ? '0x' : '0o') + digits);
    if (magnitude >= 1n << 31n) return null;
    return {value: Number(negative ? -magnitude : magnitude)};
}

/** *KEY n text: strtol(base 10) for n, then the reference GSTRANS-like
 * parse(): leading spaces skipped; a run of leading quotes opens a quoted
 * string that ends at the next quote;
 * `|!` sets bit 7 of the next byte; `|c` maps '?'..'_' with c^64 and keeps
 * other bytes. Returns {key, bytes} with the parsed bytes (which may contain
 * NUL, stored as by the reference), or {error} for the reference's runtime
 * errors "Bad key"/"Bad string" and for an escape that reads past the end
 * of the line, whose reference behavior is undefined. */
export function parseKeyCommand(argument) {
    let i = 0;
    while (i < argument.length && ' \t\n\v\f\r'.includes(argument[i])) i++;
    const number = /^[+-]?[0-9]+/.exec(argument.slice(i));
    if (!number) return {error: 'bad-key'};
    const key = Number(number[0]);
    if (!Number.isSafeInteger(key) || key < 1 || key > 24) return {error: 'bad-key'};
    let src = i + number[0].length;
    const at = index => index < argument.length ? argument.charCodeAt(index) : 0x0d;
    while (at(src) === 0x20) src++;
    let term = 0;
    // parse() recurses for a quote at the start of each quoted call, so
    // every leading quote is skipped: `""` reaches the line end (Bad string).
    if (at(src) === 0x22) { term = 0x22; while (at(src) === 0x22) src++; }
    const bytes = [];
    while (at(src) !== 0x0d && at(src) !== term) {
        let c, m = 0;
        while ((c = at(src++)) === 0x7c) {
            if (src >= argument.length) return {error: 'escape-past-end'};
            c = at(src++);
            if (c === 0x21) { m = 0x80; if (src >= argument.length) return {error: 'escape-past-end'}; continue; }
            if (c >= 0x3f && c < 0x60) c ^= 0x40;
            break;
        }
        bytes.push((c | m) & 255);
    }
    if (term && at(src) !== term) return {error: 'bad-string'};
    return {key, bytes};
}
