// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {body, scalar, n, ascii, sourceLine, sequence, variable, num, str, binary, add, sub, join,
    builtin, assign, loop, branch, matches} from './patterns.mjs';

const packed = (codes, mode, lines) => ({program: String.fromCodePoint(...codes, target.packedPrintBase + 96),
    mode, lines});

// Unroll constant loops. Leave the two colour registers independent of
// the letters so changing a control repaints all following cells.
function colourText(main) {
    const base = target.colourBase, codes = [], lines = [];
    let foreground = false, background = false, row = 0, column = 0;
    function expression(node, name, value) {
        if (name && scalar(node) === name) return value;
        if (node?.kind !== 'binary') return n(node);
        const a = expression(node.left, name, value), b = expression(node.right, name, value);
        return node.op === '+' ? a + b : node.op === '-' ? a - b : undefined;
    }
    function emit(statements, name, value) {
        for (const s of statements) {
            if (s.kind === 'for' && !name) {
                const counter = scalar(s.variable), first = expression(s.start), last = expression(s.end);
                if (!counter || counter.endsWith('$') || counter === '@%' || n(s.step) !== 1 ||
                    !(0 <= first && first <= last && last <= 255)) return false;
                for (let i = first; i <= last; i++) if (!emit(body(s.body), counter, i)) return false;
                continue;
            }
            if (s.kind === 'vdu-mode' && s === main[0] && n(s.mode) === 8) {
                codes.push(target.paletteBase);
                foreground = true;
            } else if (s.kind === 'vdu-colour' && s.args.length === 1) {
                const index = expression(s.args[0], name, value);
                if (index >= 0 && index < 16) {
                    codes.push(base + index);
                    foreground = true;
                } else if (index >= 128 && index < 128 + target.paperCount) {
                    codes.push(index < 144 ? base + 16 + index - 128 : target.paletteBase + 1 + index - 144);
                    background = true;
                } else return false;
            } else if (s.kind === 'print' && foreground && background) {
                for (const item of s.items) {
                    if (item.kind === 'semicolon') continue;
                    const text = ascii(item.value);
                    if (item.kind !== 'value' || text === undefined || column + text.length > target.columns) return false;
                    for (const ch of text) codes.push(base + 128 + row, base + ch.charCodeAt(0));
                    column += text.length;
                }
                if (s.items.at(-1)?.kind !== 'semicolon') {
                    codes.push(base + 160 + column);
                    column = 0;
                    row++;
                }
            } else return false;
            if (codes.length > 12000 || row > target.colourRows || (row === target.colourRows && column)) return false;
            lines.push(sourceLine(s));
        }
        return true;
    }
    if (emit(main) && foreground && background) return packed(codes, 'colour', lines);
}

function spiral(main) {
    const size = n(main[0]?.value);
    if (main.length !== 11 || !(size >= 1 && size <= target.cursorSize)) return;
    const table = main[6].variables?.[0]?.name;
    const names = [0, 2, 3, 4, 5, 7, 8, 9, 10].map(i => scalar(main[i].variable));
    if (![...names, table].every(v => v?.endsWith('%') && v !== '@%') || new Set([...names, table]).size !== 10) return;
    const [side, left, right, top, bottom, direction, x, y, index] = names.map(variable);
    const zero = num(0), one = num(1), width = variable('@%'), limit = sub(side, one);
    const last = sub(binary('*', side, side), one);
    const at = (...indices) => ({kind: 'variable', name: table, indices});
    function turn(d, coord, edge, step, next, shrink, change) {
        return {values: [num(d)], body: sequence(branch(binary(step === '+=' ? '<' : '>', coord, edge),
            [assign(coord, one, step)], [assign(direction, num((d + 1) % 4)), assign(next, one, change),
                assign(shrink, one, change)]))};
    }
    if (!matches(main, [
        assign(side, num(size)), assign(width, add(builtin('LEN', decimal(last)), one)),
        assign(left, zero), assign(right, limit), assign(top, zero), assign(bottom, limit),
        {kind: 'dim', variables: [at(right, bottom)]}, assign(direction, zero), assign(x, zero), assign(y, zero),
        loop(index, zero, last, [
            assign(at(x, y), index),
            {kind: 'print', items: [{kind: 'tab', args: [binary('*', x, width), y]}, {kind: 'value', value: index}]},
            {kind: 'case', value: direction, branches: [
                turn(0, x, right, '+=', y, top, '+='),
                turn(1, y, bottom, '+=', x, right, '-='),
                turn(2, x, left, '-=', y, bottom, '-='),
                turn(3, y, top, '-=', x, left, '+='),
            ], otherwise: sequence()},
        ]),
    ])) return;
    // Each edge shortens after two turns. Supply only unit moves and
    // loop indices. The cursor walks both axes and places the fields.
    const base = target.cursorBase, codes = [], digits = String(size * size - 1).length;
    let value = 0;
    function move(dx, dy) {
        codes.push(base + 1 + dx, base + 5 + digits, base + 4 + dy);
        codes.push(base + 10 * digits + value++, base + 7 + digits);
    }
    move(0, 0);
    const moves = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let edge = 0; value < size * size; edge++) {
        const length = size - 1 - Math.floor(Math.max(0, edge - 1) / 2);
        for (let i = 0; i < length; i++) move(...moves[edge % 4]);
    }
    return packed(codes, 'cursor', [sourceLine(main[10])]);
}

export function compileDisplay(parsed) {
    const main = body(parsed.main);
    const ended = main.at(-1)?.kind === 'end';
    if (ended) main.pop();
    if (parsed.parser.definitions.length)
        return ended ? matrixRows(main, parsed.parser.definitions) : undefined;
    return spiral(main) ?? ramps(main) ?? colourText(main);
}

const decimal = value => ({...builtin('STR$', value), hex: false});
const ref = name => ({kind: 'array-ref', name, indices: []});
const whole = name => ({kind: 'variable', name, indices: []});
const element = (name, i, j) => ({kind: 'variable', name, indices: [i, j]});
const bound = (name, axis) => ({kind: 'array-query', variable: whole(name), axis: num(axis)});
const returns = value => ({kind: 'return', value});
const list = (name, table) => ({kind: 'call', name, args: [ref(table)]});
const numeric = name => typeof name === 'string' && /^[a-zA-Z_]\w*$/.test(name);

// Recognise a row-major STR$ formatter and the optional element-wise
// power loop. Check the bodies as well as parameter roles and dimensions.
function routines(definitions) {
    const lists = new Set(), powers = new Map(), shows = new Map();
    for (const def of definitions) {
        if (def.params.some(p => p.returnParameter || p.struct) || !def.params[0]?.array) continue;
        const [a, b, c] = def.params.map(p => p.name);
        const [local, ...rest] = body(def.body);
        if (!numeric(a) || local?.kind !== 'local') continue;
        const [i, j, text] = local.variables.map(scalar);
        if (!i?.endsWith('%') || !j?.endsWith('%') || i === j) continue;
        const x = variable(i), y = variable(j), out = variable(text);
        const outer = (...steps) => loop(x, num(0), bound(a, 1), steps);
        const inner = step => loop(y, num(0), bound(a, 2), [step]);
        if (def.name.startsWith('FN') && def.params.length === 1 && text?.endsWith('$') &&
            local.variables.length === 3 && matches(rest, [
                assign(out, str('[')), outer(assign(out, str('['), '+='),
                    inner(assign(out, add(decimal(element(a, x, y)), str(', ')), '+=')),
                    assign(out, add(builtin('LEFT$', builtin('LEFT$', out)), str(']')))),
                returns(add(out, str(']'))),
            ])) lists.add(def.name);
        if (def.name.startsWith('PROC') && def.params.length === 3 && def.params[2].array &&
            numeric(b) && numeric(c) && new Set([a, b, c]).size === 3 && local.variables.length === 2) {
            const matrix = !!def.params[1].array;
            if (matches(rest, [outer(inner(assign(element(c, x, y),
                binary('^', element(a, x, y), matrix ? element(b, x, y) : variable(b)))))]))
                powers.set(def.name, matrix);
        }
    }
    for (const def of definitions) {
        if (!def.name.startsWith('FN') || def.params.length !== 4 ||
            def.params.some(p => p.returnParameter || p.struct)) continue;
        const [a, op, b, c] = def.params.map(p => p.name);
        if (!def.params[0].array || def.params[1].array || !def.params[3].array || !op.endsWith('$') ||
            ![a, b, c].every(numeric) || new Set([a, b, c]).size !== 3) continue;
        const matrix = !!def.params[2].array;
        for (const name of lists) {
            if (matches(body(def.body), [returns(join(list(name, a), str(' '), variable(op), str(' '),
                matrix ? list(name, b) : decimal(variable(b)), str(' = '), list(name, c)))]))
                shows.set(def.name, matrix);
        }
    }
    return {lists, powers, shows};
}

function matrixRows(main, definitions) {
    const [dim, ...statements] = main;
    if (dim?.kind !== 'dim' || dim.variables.length < 2 || !statements.some(s => s.kind === 'array-assign')) return;
    const [height, width] = dim.variables[0].indices?.map(n) ?? [];
    const count = (height + 1) * (width + 1), names = new Set();
    if (!(count <= 32)) return;
    for (const v of dim.variables) {
        if (!numeric(v.name) || names.has(v.name) || !matches(v.indices, [num(height), num(width)])) return;
        names.add(v.name);
    }
    const {lists, shows, powers} = routines(definitions);
    if (!lists.size) return;
    const data = new Map(), codes = [], lines = [];
    const text = s => { for (const ch of s) codes.push(target.packedPrintBase + ch.charCodeAt(0) - 32); };
    function matrix(write) {
        text('[');
        for (let i = 0; i <= height; i++) {
            text('[');
            for (let j = 0; j <= width; j++) {
                if (j) text(', ');
                write(i * (width + 1) + j);
            }
            text(']');
        }
        text(']');
    }
    for (let k = 0; k < statements.length; k++) {
        const s = statements[k];
        if (s.kind === 'array-assign') {
            const name = s.variable.name, values = s.values.map(n);
            if (!names.has(name) || !matches(s.variable, whole(name)) || values.length !== count ||
                !values.every(v => v >= 0 && v <= 9)) return;
            data.set(name, values);
            continue;
        }
        let a, b, c, op, paired;
        if (s.kind === 'array-expression-assign') {
            const [lhs, rhs] = s.operations;
            a = lhs?.array?.name;
            paired = !!rhs?.array;
            b = paired ? rhs.array.name : n(rhs?.value);
            c = s.variable.name;
            op = rhs?.op;
            if (!['+', '-', '*', '/'].includes(op) || !matches(s, {
                op: '=', variable: whole(c), values: [], operations: [{op: '=', array: whole(a)},
                    paired ? {op, array: whole(b)} : {op, value: num(b), firstOnly: false}],
            })) return;
        } else if (s.kind === 'procedure' && powers.has(s.name)) {
            paired = powers.get(s.name);
            a = s.args[0]?.name;
            b = paired ? s.args[1]?.name : n(s.args[1]);
            c = s.args[2]?.name;
            op = '^';
            if (!matches(s.args, [ref(a), paired ? ref(b) : num(b), ref(c)])) return;
        } else return;
        if (!data.has(a) || (paired ? !data.has(b) : !(b >= 0 && b <= 9)) ||
            !names.has(c) || c === a || c === b) return;
        const left = data.get(a), right = paired ? data.get(b) : Array(count).fill(b);
        if (op === '/' && right.includes(0)) return;
        data.delete(c);
        const output = statements[++k], call = output?.items?.[0]?.value;
        if (output?.kind !== 'print' || output.items[0]?.kind !== 'value' || call?.kind !== 'call' ||
            !output.items.slice(1).every(item => item.kind === 'newline')) return;
        if (shows.get(call.name) === paired && matches(call.args, [ref(a), str(op), paired ? ref(b) : num(b), ref(c)])) {
            matrix(i => text(String(left[i])));
            text(' ' + op + ' ');
            if (paired) matrix(i => text(String(right[i])));
            else text(String(b));
            text(' = ');
        } else if (!lists.has(call.name) || !matches(call.args, [ref(c)])) return;
        const base = target.digitMathBase, opcode = '+-*/^'.indexOf(op) + 1;
        matrix(i => codes.push(base + 10 * opcode + left[i], base + right[i]));
        for (const item of output.items) {
            codes.push(target.packedPrintBase + 95);
            lines.push(sourceLine(item) ?? sourceLine(output));
        }
        if (lines.length > target.rows) return;
    }
    if (lines.length) return packed(codes, 'element-wise', lines);
}

// A band exports only its direction and subdivision count. The font
// selects the ordered shades, tile widths and baseline when shaping it.
function ramps(main) {
    if (main.length !== 3 || main[2].kind !== 'for') return;
    const outer = main[2], [power, width, bottom, inner] = body(outer.body);
    const [intensity, invert] = body(inner?.body);
    const names = [outer, power, width, bottom, inner, intensity].map(s => scalar(s?.variable));
    if (names.some(name => !name?.endsWith('%') || name === '@%') || new Set(names).size !== names.length) return;
    const [row, count, span, y, bar, grey] = names.map(variable);
    const offset = n(power.value?.right?.right);
    if (!(offset <= 2)) return;
    const mul = (a, b) => binary('*', a, b), div = (a, b) => binary('/', a, b);
    const one = num(1), max = num(255), last = sub(count, one);
    const reversed = [];
    function selector(v) {
        if (v?.kind !== 'binary') return false;
        if (v.op === 'OR') return selector(v.left) && selector(v.right);
        if (v.op !== '=' || !matches(v.left, count) || !(n(v.right) <= 255)) return false;
        reversed.push(n(v.right));
        return true;
    }
    const test = invert?.clauses?.[0]?.[0]?.condition;
    if (!selector(test) || !matches(main, [
        {kind: 'vdu-mode', mode: num(8)}, {kind: 'vdu-gcol', args: [one]},
        loop(row, one, num(4), [
            assign(count, binary('^', num(2), add(row, num(offset)))),
            assign(span, div(num(1280), count)),
            assign(y, mul(num(256), sub(num(4), row))),
            loop(bar, num(0), last, [
                assign(grey, div(mul(max, bar), last)),
                branch(test, [assign(grey, sub(max, grey))]),
                {kind: 'vdu-colour', args: [one, grey, grey, grey]},
                {kind: 'vdu-rectangle', mode: 'FILL', x: mul(span, bar), y, w: span, h: num(256), dx: null, dy: null},
            ]),
        ]),
    ])) return;
    const base = target.rampBase, codes = [base];
    for (let r = 0; r < 4; r++) {
        const exponent = r + 1 + offset;
        codes.push(base + (reversed.includes(2 ** exponent) ? 2 : 1), base + 8 + r * 8 + exponent);
    }
    return packed(codes, 'ramps', [sourceLine(outer)]);
}
