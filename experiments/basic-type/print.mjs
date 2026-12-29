// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};

const defaultFormat = 0x90A;
const unchanged = Symbol('unchanged print column');
const holdLine = s => s.items.at(-1)?.kind === 'semicolon';
const clears = s => s.kind === 'vdu-bytes' && s.bytes.length === 1 && s.bytes[0] === 12;
const remainder = column => typeof column === 'number' ? column % 10 : column?.remainder;

function join(a, b) {
    if (a === b) return a;
    const shared = remainder(a);
    return shared !== undefined && shared === remainder(b) ? {remainder: shared} : null;
}

function integer(node) {
    if (node?.kind === 'unary' && ['+', '-'].includes(node.op)) {
        const magnitude = integer(node.value);
        return magnitude === undefined ? undefined : node.op === '-' ? -magnitude : magnitude;
    }
    if (node?.kind !== 'number' || !/^[+-]?\d+$/.test(node.value)) return undefined;
    const value = Number(node.value);
    return Number.isSafeInteger(value) ? value : undefined;
}

function stringLength(node) {
    if (node.kind === 'string') return /^[ -~£]*$/.test(node.value) ? node.value.length : null;
    if (node.kind === 'builtin' && node.name === 'CHR$') {
        const byte = integer(node.args[0]);
        if (byte >= 32 && byte <= 126 || byte === 163) return 1;
    }
    return null;
}

function layout(s, column, format, refuse, formatNumber) {
    const width = format & 255;
    const precision = format & 0xffff00;
    const segments = [];
    let field = width, values = [];
    const advance = n => {
        if (column === null || n === null) column = null;
        else if (typeof column === 'number') column += n;
        else column = {remainder: (column.remainder + n) % 10};
    };
    const text = (value, t) => {
        if (value) values.push({kind: 'value', field: false, value: {kind: 'string', value, t}});
        advance(value.length);
    };
    const spaces = (count, t) => text(' '.repeat(count), t);
    const newline = () => {
        segments.push({values, hold: false});
        values = [];
        column = 0;
    };
    for (const item of s.items) {
        const t = item.t ?? s.t;
        switch (item.kind) {
        case 'semicolon': field = 0; break;
        case 'comma': {
            if (width) {
                const position = typeof column === 'number' ? column : 10 % width === 0 ? remainder(column) : undefined;
                if (position === undefined) refuse(s, 'Comma requires a known or aligned PRINT column');
                spaces((width - position % width) % width, t);
            }
            field = width;
            break;
        }
        case 'newline': newline(); break;
        case 'spaces': {
            const count = integer(item.args[0]);
            if (count === undefined || count > target.columns) refuse(item, `Use a constant SPC count up to ${target.columns}`);
            spaces(Math.max(0, count), t);
            break;
        }
        case 'tab': {
            if (item.args.length === 2) {
                values.push({...item, field: false});
                break;
            }
            const stop = integer(item.args[0]);
            if (stop === undefined || stop < 0 || stop > target.columns)
                refuse(item, `Use a constant TAB column from 0 to ${target.columns}`);
            if (typeof column !== 'number') refuse(item, 'One-argument TAB requires a known PRINT column');
            if (stop < column) newline();
            spaces(stop - column, t);
            break;
        }
        case 'value': {
            const node = item.value;
            if (['string', 'runtime-string'].includes(node.kind) || (node.kind === 'builtin' && node.name.endsWith('$'))) {
                values.push({...item, field: false});
                advance(stringLength(node));
                break;
            }
            const formatted = formatNumber?.(node, format);
            if (formatted !== undefined) {
                text(formatted.padStart(field), node.t);
                break;
            }
            if (precision !== 0 && precision !== 0x900)
                refuse(s, 'This @% format requires a supported numeric literal');
            const literal = integer(node);
            const length = literal === undefined ? node.fieldLength ?? null : String(literal).length;
            if (field && field !== 10) {
                if (length === null) refuse(s, 'Custom PRINT fields require known numeric values');
                spaces(Math.max(0, field - length), t);
            }
            values.push({...item, field: field === 10});
            // Both font machines' default integer fields fit in ten columns.
            advance(field === 10 ? 10 : length);
            break;
        }
        default: refuse(s, 'Unsupported PRINT format (' + item.kind + ')');
        }
    }
    const hold = holdLine(s);
    segments.push({values, hold});
    return {segments, column: hold ? column : 0};
}

function lineEffect(body) {
    let effect = unchanged;
    for (const s of body) {
        if (s.kind === 'print') effect = holdLine(s) ? null : 0;
        else if (clears(s)) effect = 0;
        else if (s.kind === 'if') {
            const branches = join(lineEffect(s.yes), lineEffect(s.no));
            if (branches !== unchanged) effect = branches;
        } else if (s.kind === 'for' && lineEffect(s.body) !== unchanged) effect = null;
    }
    return effect;
}

export function formatFields(main, refuse, formatNumber) {
    let format = defaultFormat;
    function block(body, column, topLevel = false) {
        const statements = [];
        for (const s of body) {
            if (s.variable?.name === '@%') {
                const value = integer(s.value);
                if (!topLevel || s.kind !== 'assign' || s.op !== '=' || s.variable.indices ||
                        value === undefined || value < 0 || value > 0xffffff) {
                    refuse(s, '@% requires an unconditional literal format word');
                }
                format = value;
            } else if (s.kind === 'print') {
                const result = layout(s, column, format, refuse, formatNumber);
                column = result.column;
                for (const printLayout of result.segments) statements.push({...s, printLayout});
            } else if (s.kind === 'for') {
                const effect = lineEffect(s.body);
                const previousRemainder = remainder(column);
                const entry = effect === unchanged ? column : effect === 0 ? join(column, 0) :
                    previousRemainder === undefined ? null : {remainder: previousRemainder};
                let result = block(s.body, entry);
                // A held row can grow with each iteration while retaining its
                // field alignment. Recheck from an unknown column if it does not.
                if (entry && typeof entry === 'object' && join(column, result.column) === null)
                    result = block(s.body, null);
                column = join(column, result.column);
                statements.push({...s, body: result.statements});
            } else if (s.kind === 'if') {
                const yes = block(s.yes, column), no = block(s.no, column);
                column = join(yes.column, no.column);
                statements.push({...s, yes: yes.statements, no: no.statements});
            } else {
                if (clears(s)) column = 0;
                statements.push(s);
            }
        }
        return {statements, column};
    }
    return block(main, 0, true).statements;
}

export function printItems(s, refuse) {
    if (s.printLayout) return s.printLayout;
    const {segments} = layout(s, 0, defaultFormat, refuse);
    if (segments.length !== 1) refuse(s, 'PRINT row breaks require the formatting pass');
    return segments[0];
}
