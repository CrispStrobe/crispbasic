// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {numberText} from './numeric-format.mjs';

const body = items => (items ?? []).filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null && !v.struct ? v.name : undefined;
const array = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 && v.name.endsWith('$')
    ? v.name : undefined;
const n = v => v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : undefined;
const ascii = v => v?.kind === 'string' && !/[^ -~]/.test(v.value) ? v.value : undefined;
const sourceLine = v => v.t?.line ?? v.lineEntry;

const block = Symbol('body');
const sequence = (...items) => ({[block]: items});
const variable = name => ({kind: 'variable', name, indices: null});
const num = value => ({kind: 'number', value});
const str = value => ({kind: 'string', value});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const add = (a, b) => binary('+', a, b);
const sub = (a, b) => binary('-', a, b);
const join = (...items) => items.reduce(add);
const cell = (name, index) => ({kind: 'variable', name, indices: [index]});
const extent = name => ({kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: num(1)});
const builtin = (name, ...args) => ({kind: 'builtin', name, args});
const assign = (variable, value, op = '=') => ({kind: 'assign', variable, value, op});
const loop = (variable, start, end, items, step = 1) =>
    ({kind: 'for', variable, start, end, step: num(step), body: sequence(...items)});
const branch = (condition, yes, no = []) => ({kind: 'if', condition, yes: sequence(...yes), no: sequence(...no)});
const print = value => ({kind: 'print', items: [{kind: 'value', value}]});

function matches(node, pattern) {
    if (pattern?.[block]) return Array.isArray(node) && matches(body(node), pattern[block]);
    if (pattern?.kind === 'number') return n(node) === pattern.value;
    if (pattern?.kind === 'if') {
        if (node?.kind === 'if' && (node.physicalEmptyThen || node.sharedEndif)) return false;
        if (node?.kind === 'inline-if') {
            const [[test, ...yes], no = []] = node.clauses;
            if (test?.kind !== 'inline-if-guard' || node.clauses.length > 2) return false;
            node = {kind: 'if', condition: test.condition, yes, no};
        }
    }
    if (Array.isArray(pattern))
        return Array.isArray(node) && node.length === pattern.length && pattern.every((p, i) => matches(node[i], p));
    if (pattern && typeof pattern === 'object')
        return !!node && Object.keys(pattern).every(key => matches(node[key], pattern[key]));
    return node === pattern;
}

function locals(statement, parameter, integers, strings) {
    const names = [...integers, ...strings];
    if (statement?.kind !== 'local' || !integers.every(v => v?.endsWith('%')) ||
        !strings.every(v => v?.endsWith('$')) || new Set([parameter, ...names]).size !== names.length + 1) return false;
    const actual = statement.variables.map(scalar);
    return actual.length === names.length && names.every(v => actual.includes(v));
}

function subsequenceModel(def) {
    const parameter = array(def.params[0]);
    if (!parameter || !def.params[0].array || !def.name.startsWith('PROC')) return;
    const [local, count, starts, ...extra] = body(def.body);
    const [gaps] = body(starts?.body);
    const [open, prefix, skips] = body(gaps?.body);
    const [bits, masks] = body(skips?.body);
    const [copy, select, output] = body(masks?.body);
    const [append] = body(prefix?.body);
    const integers = [starts?.variable, gaps?.variable, skips?.variable, bits?.variable,
        masks?.variable, select?.variable, count?.variable].map(scalar);
    const strings = [open?.variable, copy?.variable].map(scalar);
    const startText = ascii(open?.value), separator = ascii(append?.value?.right);
    const endText = ascii(output?.items?.[0]?.value?.right);
    if (extra.length || !locals(local, parameter, integers, strings) || startText === undefined ||
        separator?.length !== 2 || endText === undefined) return;
    const [s, g, w, r, i, j, last, a, b] = [...integers, ...strings].map(variable);
    const appendItem = (dst, index) => assign(dst, add(cell(parameter, index), str(separator)), '+=');
    const optional = loop(j, num(0), sub(r, num(1)), [
        branch(binary('AND', i, binary('^', num(2), j)), [appendItem(b, add(add(g, w), j))]),
    ]);
    const cases = loop(i, num(1), sub(binary('^', num(2), r), num(1)), [
        assign(b, a), optional, print(add(builtin('LEFT$', builtin('LEFT$', b)), str(endText))),
    ], 2);
    const schedule = loop(s, num(0), sub(last, num(2)), [
        loop(g, add(s, num(1)), sub(last, num(1)), [
            assign(a, str(startText)), loop(i, s, sub(g, num(1)), [appendItem(a, i)]),
            loop(w, num(1), sub(last, g), [assign(r, sub(sub(add(last, num(1)), g), w)), cases]),
        ]),
    ]);
    if (matches(count, assign(last, extent(parameter))) && matches(starts, schedule))
        return {startText, separator, endText};
}

const flag = i => String.fromCodePoint(0xf0200 + i);
const encode = (text, bank = 4) => [...text].map(ch => flag(bank + ch.charCodeAt(0) - 32)).join('');

function subsequences(main, def) {
    const model = subsequenceModel(def);
    if (!model) return;
    const tables = new Map(), lines = [];
    let program = '', used = false;
    function row(instructions, width, statement) {
        if (width > target.columns || lines.length >= target.rows || program.length + instructions.length > 16384)
            return false;
        program += instructions + flag(3) + flag(99);
        lines.push(sourceLine(statement));
        return true;
    }
    for (const statement of main) {
        if (statement.kind === 'dim') {
            if (statement.variables.length !== 1) return;
            const [table] = statement.variables, bound = n(table.indices?.[0]);
            if (!table.name.endsWith('$') || table.indices?.length !== 1 || !(bound >= 2 && bound <= 8) ||
                tables.has(table.name)) return;
            tables.set(table.name, {bound});
        } else if (statement.kind === 'array-assign') {
            const table = tables.get(array(statement.variable));
            const values = statement.values.map(ascii);
            if (!table || values.includes(undefined) || values.length !== table.bound + 1) return;
            table.values = values;
        } else if (statement.kind === 'print') {
            const text = ascii(statement.items[0]?.value);
            if (statement.items.length !== 1 || text === undefined || !row(flag(3) + encode(text), text.length, statement))
                return;
        } else if (statement.kind === 'procedure') {
            const table = tables.get(array(statement.args[0])), {startText, separator, endText} = model;
            if (statement.name !== def.name || statement.args.length !== 1 || !table?.values) return;
            const {bound: last, values} = table;
            const item = index => flag(105) + encode(separator, 128) + encode(values[index]);
            for (let start = 0; start <= last - 2; start++) {
                for (let gap = start + 1; gap <= last - 1; gap++) {
                    let prefix = flag(104) + flag(3) + encode(startText);
                    for (let i = start; i < gap; i++) prefix += flag(3) + item(i);
                    for (let skip = 1; skip <= last - gap; skip++) {
                        const bits = last + 1 - gap - skip;
                        const possible = [...values.slice(start, gap), ...values.slice(gap + skip)];
                        const width = startText.length + possible.join(separator).length + endText.length;
                        for (let mask = 1; mask < (1 << bits); mask += 2) {
                            let output = prefix;
                            for (let j = 0; j < bits; j++) output += flag(256 + mask) + flag(108 + j) + item(gap + skip + j);
                            if (!row(output + flag(3) + encode(endText), width, statement)) return;
                        }
                    }
                }
            }
            used = true;
        } else return;
    }
    if (used) return {program: program + flag(2), wide: false, mode: 'sets', lines};
}

function rangeModel(def) {
    const parameter = scalar(def.params[0]);
    if (!parameter?.endsWith('$') || !def.name.startsWith('FN')) return;
    const [local, initialize, repeat, result, ...extra] = body(def.body);
    const [search, read, condition] = body(repeat?.body);
    const [select, reset] = body(condition?.no);
    const integers = [initialize?.variable, search?.variable, reset?.variable, read?.variable].map(scalar);
    const output = scalar(select?.otherwise?.find(s => s.kind === 'assign')?.variable);
    if (extra.length || !locals(local, parameter, integers, [output])) return;
    const [first, index, length, next, text] = [...integers, output].map(variable);
    const input = variable(parameter), comma = str(','), start = builtin('STR$', first);
    const end = builtin('STR$', add(first, length));
    const append = (...items) => assign(text, join(...items, comma), '+=');
    const choices = {kind: 'case', value: length, branches: [
        {values: [num(0)], body: sequence(append(start))},
        {values: [num(1)], body: sequence(append(start, comma, end))},
    ], otherwise: sequence(append(start, str('-'), end))};
    return matches(initialize, assign(first, builtin('VAL', input))) &&
        matches(repeat, {kind: 'repeat', condition: binary('=', index, num(0)), body: sequence(
            assign(index, builtin('INSTR', input, comma, add(index, num(1)))),
            assign(next, builtin('VAL', builtin('MID$', input, add(index, num(1))))),
            branch(binary('=', next, add(add(first, length), num(1))), [assign(length, num(1), '+=')],
                [choices, assign(length, num(0)), assign(first, next)]),
        )}) && matches(result, {kind: 'return', value: builtin('LEFT$', text)});
}

function literalText(node) {
    if (node?.kind !== 'binary' || node.op !== '+') return ascii(node);
    const left = literalText(node.left), right = literalText(node.right);
    if (left !== undefined && right !== undefined) return left + right;
}

function ranges(main, def) {
    const [load, output] = main;
    const name = scalar(load?.variable), value = literalText(load?.value);
    if (main.length !== 2 || load.kind !== 'assign' || load.op !== '=' || !name?.endsWith('$') ||
        value === undefined || !matches(output, print({kind: 'call', name: def.name, args: [variable(name)]})) ||
        !rangeModel(def)) return;
    const fields = value.split(',').map(s => s.trim());
    if (!fields.every(s => /^[+-]?\d+$/.test(s))) return;
    const values = fields.map(Number);
    if (!values.every(x => Math.abs(x) < 10000)) return;

    // A holds the first value of the run and its delimiter state. Negative
    // codes open the first run, while positive codes follow earlier output.
    // B becomes zero on adjacency, or receives the encoded run start on a gap.
    const code = ['A=' + (values[0] - 40000)];
    for (const [i, previous] of values.entries()) {
        const next = values[i + 1] ?? values[0]; // VAL(MID$(input,1)) when INSTR returns zero.
        code.push('B=' + previous, 'C=' + next, 'C=C-B', 'C=C-1', 'B=0',
            'IF C<>0 THEN', 'B=A', 'ENDIF',
            'IF B>0 THEN', 'PRINT ",";', 'ENDIF',
            'C=60000', 'IF B<0 THEN', 'B=B+C', 'ENDIF', 'C=30000', 'B=B-C',
            'IF B>0 THEN', 'C=20000', 'B=B-C', 'ENDIF', 'C=30000', 'B=B+C',
            'IF B<>0 THEN', 'A=' + (next + 40000), 'C=20000', 'B=B-C', 'PRINT ;B;',
            'C=' + previous, 'C=C-B', 'B=C', 'B=B-1', 'ELSE', 'B=-2', 'ENDIF',
            'IF B>0 THEN', 'PRINT "-";', 'ENDIF',
            'IF B=0 THEN', 'PRINT ",";', 'ENDIF',
            'IF B>=0 THEN', 'B=' + previous, 'PRINT ;B;', 'ENDIF');
    }
    code.push('PRINT', 'END');
    if (code.length > target.wideSteps || values.reduce((width, v) => width + String(v).length + 1, -1) > target.columns)
        return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'ranges',
        lines: code.map(() => sourceLine(output))};
}

function zigzag(main) {
    const [size, dim, first, second, fill, format, display, ...extra] = main;
    if (extra.length && (extra.length !== 1 || extra[0].kind !== 'end')) return;
    const side = n(size?.value), word = n(format?.value);
    if (!(side >= 1 && side <= 6) || word === undefined || (word & 0xffff00) !== 0x900) return;
    const width = word & 255;
    if (width > 10 || word !== 0x900 + width) return;
    const [array] = dim?.variables ?? [];
    const [columns] = body(display?.body);
    const names = [size?.variable, first?.variable, second?.variable, fill?.variable,
        display?.variable, columns?.variable].map(scalar);
    if (!names.every(name => name?.endsWith('%')) || !array?.name.endsWith('%') ||
            new Set([...names, array.name]).size !== 7) return;
    const [length, row, col, entry, r, c] = names.map(variable);
    const one = num(1), two = num(2), zero = num(0);
    const bound = sub(length, one);
    const pair = (a, b) => ({kind: 'variable', name: array.name, indices: [a, b]});
    const advance = (a, b) => [
        branch(binary('<', a, length), [assign(a, one, '+=')], [assign(b, two, '+=')]),
        branch(binary('>', b, one), [assign(b, one, '-=')]),
    ];
    const output = {kind: 'print', items: [{kind: 'value', value: pair(r, c)}, {kind: 'semicolon'}]};
    if (!matches(size, assign(length, num(side))) ||
        !matches(dim, {kind: 'dim', variables: [pair(bound, bound)]}) ||
        !matches(first, assign(row, one)) || !matches(second, assign(col, one)) ||
        !matches(fill, loop(entry, zero, sub(binary('^', length, two), one), [
            assign(pair(sub(row, one), sub(col, one)), entry),
            branch(binary('=', binary('AND', add(row, col), one), zero), advance(col, row), advance(row, col)),
        ])) ||
        !matches(format, assign(variable('@%'), num(word))) ||
        !matches(display, loop(r, zero, bound, [loop(c, zero, bound, [output]), {kind: 'print', items: []}]))) return;

    // Visit output cells in row order. The font computes the triangular
    // number for each diagonal and adds the offset along that diagonal.
    // Beyond the middle diagonal, reflect the cell and reverse the index.
    const code = [];
    for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
            const reflect = x + y >= side;
            const i = reflect ? side - 1 - y : y, j = reflect ? side - 1 - x : x;
            const diagonal = i + j;
            const a = diagonal % 2 ? diagonal : diagonal / 2;
            const b = diagonal % 2 ? (diagonal + 1) / 2 : diagonal + 1;
            code.push(`A=${a}*${b}+${diagonal % 2 ? i : j}`);
            if (reflect) code.push(`A=${side * side - 1}-A`);
            if (width >= 2) code.push('IF A<10 THEN', 'PRINT " ";', 'ENDIF');
            const padding = width > 2 ? '"' + ' '.repeat(width - 2) + '";' : '';
            code.push('PRINT ' + padding + ';A;');
        }
        code.push('PRINT');
    }
    if (code.length > target.standaloneSteps) return;
    return {program: code.join(target.separator), lines: code.map(() => sourceLine(display))};
}

function duration(main, def) {
    const parameter = scalar(def.params[0]);
    if (!def.name.startsWith('FN') || !parameter?.endsWith('%') || !main.length) return;
    const [local, dimUnits, dimLabels, setUnits, setLabels, clear, iterate, result, ...extra] = body(def.body);
    const units = setUnits?.values?.map(n), labels = setLabels?.values?.map(ascii);
    if (extra.length || !units?.length || units.length > 8 || labels?.length !== units.length ||
            units.at(-1) !== 1 || units.some((v, i) => !(v >= 1 && v <= target.wideMax) || (i && units[i - 1] <= v)) ||
            labels.some(s => s === undefined || s.length > 16 || s.includes('"'))) return;
    const denomination = setUnits.variable?.name, label = array(setLabels.variable);
    const [test] = body(iterate?.body), [divide] = body(test?.yes);
    const names = [scalar(iterate?.variable), scalar(divide?.variable), scalar(clear?.variable)];
    const [index, count, text] = names.map(variable);
    const last = num(units.length - 1), seconds = variable(parameter);
    const distinct = [parameter, denomination, label, ...names];
    if (!denomination?.endsWith('%') || !label || !names[0]?.endsWith('%') ||
            !names[1]?.endsWith('%') || !names[2]?.endsWith('$') ||
            new Set(distinct).size !== distinct.length || local?.kind !== 'local' ||
            local.variables.length !== distinct.length - 1 ||
            ![{...variable(denomination), indices: []}, {...variable(label), indices: []}, index, count, text]
                .every(expected => local.variables.some(v => matches(v, expected)))) return;
    const divisor = cell(denomination, index);
    const joiner = test?.yes?.[3]?.clauses?.[0]?.[1]?.value ?? test?.yes?.[3]?.yes?.[0]?.value;
    const separator = ascii(joiner);
    if (separator === undefined || separator.length > 8 || separator.includes('"')) return;
    const append = value => assign(text, value, '+=');
    const declaration = name => ({kind: 'dim', variables: [cell(name, last)]});
    const initializer = (name, values) => ({kind: 'array-assign', variable: {...variable(name), indices: []}, values});
    if (!matches(dimUnits, declaration(denomination)) || !matches(dimLabels, declaration(label)) ||
        !matches(setUnits, initializer(denomination, units.map(num))) ||
        !matches(setLabels, initializer(label, labels.map(str))) || !matches(clear, assign(text, str(''))) ||
        !matches(iterate, loop(index, num(0), last, [branch(binary('>=', seconds, divisor), [
            assign(count, binary('DIV', seconds, divisor)),
            assign(seconds, binary('MOD', seconds, divisor)),
            append(join({...builtin('STR$', count), hex: false}, str(' '), cell(label, index))),
            branch(binary('AND', binary('<', index, last), binary('>', seconds, num(0))), [append(str(separator))]),
        ])])) || !matches(result, {kind: 'return', value: text})) return;

    const code = [], lines = [];
    for (const statement of main) {
        const amount = n(statement.items?.[0]?.value?.args?.[0]);
        if (!(amount >= 0 && amount <= target.wideMax) ||
                !matches(statement, print({kind: 'call', name: def.name, args: [num(amount)]}))) return;
        const put = (...items) => {
            for (const instruction of items) {
                code.push(instruction);
                // WIDE emits one opcode per character in a quoted PRINT.
                const text = /^PRINT "(.*)";$/.exec(instruction);
                const count = text ? text[1].length : 1;
                for (let i = 0; i < count; i++) lines.push(sourceLine(statement));
            }
        };
        const maxWidth = units.reduce((width, unit, i) => {
            const bound = i ? Math.min(amount, units[i - 1] - 1) : amount;
            return width + String(Math.floor(bound / unit)).length + 1 + labels[i].length + separator.length;
        }, 0);
        if (maxWidth > target.columns) return;
        put('A=' + amount);
        for (const [i, unit] of units.entries()) {
            const bound = i ? Math.min(amount, units[i - 1] - 1) : amount;
            if (unit > bound) continue;
            if (unit === 1) put('C=A');
            else {
                put('C=0');
                // Try powers of two in descending order. A retains the
                // remainder and C accumulates the accepted quotient bits.
                const weights = [];
                for (let bit = 1; bit * unit <= bound; bit *= 2) weights.push(bit);
                for (const bit of weights.reverse()) {
                    put('B=' + bit * unit, 'A=A-B', 'IF A<0 THEN', 'A=A+B',
                        'ELSE', 'B=' + bit, 'C=C+B', 'ENDIF');
                }
            }
            put('IF C>0 THEN', 'PRINT ;C;', 'PRINT " ' + labels[i] + '";', 'ENDIF');
            if (unit !== 1 && separator)
                put('B=0', 'IF C>0 THEN', 'B=A', 'ENDIF', 'IF B>0 THEN', 'PRINT "' + separator + '";', 'ENDIF');
        }
        put('PRINT');
    }
    if (lines.length > target.wideSteps || main.length > target.rows) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'duration', lines};
}

function concatenatedIntegers(main, def) {
    const [dim, ...calls] = main;
    const [table] = dim?.variables ?? [];
    const capacity = n(table?.indices?.[0]) + 1;
    const parameter = scalar(def.params[0]);
    if (!def.name.startsWith('FN') || !parameter?.endsWith('%') ||
        !table?.name.endsWith('%') || !(capacity >= 2 && capacity <= 32) ||
        !matches(dim, {kind: 'dim', variables: [cell(table.name, num(capacity - 1))]}) ||
        !calls.length || calls.length % 2 || calls.length / 2 > target.rows) return;
    const [local, sort, collect, result, ...extra] = body(def.body);
    const [, sweep] = body(sort?.body);
    const [left, right] = body(sweep?.body);
    const integers = [scalar(sweep?.variable), scalar(sort?.condition)];
    const strings = [scalar(left?.variable), scalar(right?.variable), scalar(result?.value)];
    if (extra.length || !locals(local, parameter, integers, strings) ||
            [...integers, ...strings, parameter].includes(table.name)) return;
    const [i, sorted, a, b, text] = [...integers, ...strings].map(variable);
    const count = variable(parameter), one = num(1), zero = num(0);
    const at = cell(table.name, i), next = cell(table.name, add(i, one));
    const show = value => ({...builtin('STR$', value), hex: false});
    const boolean = value => ({kind: 'constant', value});
    if (!matches(sort, {kind: 'repeat', condition: sorted, body: sequence(
        assign(sorted, boolean('TRUE')),
        loop(i, zero, sub(count, num(2)), [
            assign(a, show(at)), assign(b, show(next)),
            branch(binary('<', add(a, b), add(b, a)), [
                {kind: 'swap', left: at, right: next}, assign(sorted, boolean('FALSE')),
            ]),
        ]),
    )}) || !matches(collect, loop(i, zero, sub(count, one), [assign(text, show(at), '+=')])) ||
        !matches(result, {kind: 'return', value: text})) return;

    const code = [], lines = [];
    const slots = 'ABCDEFGHIJKLMNOP';
    for (let k = 0; k < calls.length; k += 2) {
        const [load, output] = calls.slice(k, k + 2);
        const values = load.values?.map(n), size = values?.length;
        if (!(size >= 2 && size <= Math.min(8, capacity)) || !values.every(v => v >= 0 && v <= 999) ||
            !matches(load, {kind: 'array-assign', variable: {...variable(table.name), indices: []}, values: values.map(num)}) ||
            !matches(output, print({kind: 'call', name: def.name, args: [num(size)]}))) return;
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(output)));
        };
        const key = i => 'M' + slots[i];
        const item = i => 'M' + slots[i + 8];
        for (const [i, value] of values.entries()) {
            // Comparing ab with ba orders the infinite repetitions of a
            // and b. Six digits cover every period for lengths 1, 2 and 3.
            const repeated = String(value).repeat(6).slice(0, 6);
            put('A=' + Number(repeated), key(i) + '=A', 'A=' + value, item(i) + '=A');
        }
        for (let end = size - 1; end > 0; end--) {
            for (let i = 0; i < end; i++) {
                const leftKey = key(i), rightKey = key(i + 1);
                const leftValue = item(i), rightValue = item(i + 1);
                put('A=' + leftKey, 'B=A', 'A=' + rightKey, 'C=A', 'A=A-B', 'IF A>0 THEN',
                    'A=C', leftKey + '=A', 'A=B', rightKey + '=A',
                    'A=' + leftValue, 'B=A', 'A=' + rightValue, leftValue + '=A', 'A=B', rightValue + '=A', 'ENDIF');
            }
        }
        for (let i = 0; i < size; i++) put('A=' + item(i), 'PRINT ;A;');
        put('PRINT');
    }
    if (code.length > target.wideSteps) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'concatenation', lines};
}

function weightedCheckDigit(main, def) {
    const parameter = scalar(def.params[0]);
    if (!def.name.startsWith('FN') || !parameter?.endsWith('$') ||
        !main.length || main.length > target.rows) return;
    const [local, dim, load, accumulate, result, ...extra] = body(def.body);
    const [decode, product] = body(accumulate?.body);
    const table = load?.variable?.name, weights = load?.values?.map(n), end = (weights?.length ?? 0) - 1;
    const names = [scalar(decode?.variable), scalar(accumulate?.variable), scalar(product?.variable)];
    const distinct = [parameter, table, ...names];
    if (extra.length || !table?.endsWith('%') || !(end >= 1 && end <= 10) ||
        !weights.every(w => w >= 0 && w <= 9) || !names.every(name => name?.endsWith('%')) ||
        new Set(distinct).size !== distinct.length || local?.kind !== 'local' || local.variables.length !== 4 ||
        ![...names.map(variable), {...variable(table), indices: []}]
            .every(expected => local.variables.some(v => matches(v, expected)))) return;
    const [value, i, sum] = names.map(variable), input = variable(parameter);
    const digit = num(48), ten = num(10);
    const character = (name, ...args) => ({...builtin(name, ...args), hex: false});
    const residue = x => binary('MOD', x, ten);
    if (!matches(dim, {kind: 'dim', variables: [cell(table, num(end))]}) ||
        !matches(load, {kind: 'array-assign', variable: {...variable(table), indices: []}, values: weights.map(num)}) ||
        !matches(accumulate, loop(i, num(1), num(end), [
            assign(value, sub(character('ASC', character('MID$', input, i)), digit)),
            assign(sum, binary('*', add(value, binary('*', num(7), binary('>', value, num(9)))), cell(table, i)), '+='),
        ])) || !matches(result, {kind: 'return', value: add(input, character('CHR$', add(digit, residue(sub(ten, residue(sum))))))}))
        return;

    const code = [], lines = [];
    for (const statement of main) {
        const label = ascii(statement.items?.[0]?.value?.args?.[0]);
        if (label?.length !== end || /[^0-9A-Z]/.test(label) ||
                !matches(statement, print({kind: 'call', name: def.name, args: [str(label)]}))) return;
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(statement)));
        };
        put('A=0');
        for (const [j, letter] of [...label].entries()) {
            const weight = weights[j + 1];
            if (!weight) continue;
            // Decode the literal alphabet. The weighted sum is computed
            // in the decimal machine using doubles and adds.
            put('B=' + parseInt(letter, 36));
            const bits = weight.toString(2).slice(1);
            if (bits.includes('1')) put('C=B');
            for (const bit of bits) {
                put('B=B+B');
                if (bit === '1') put('B=B+C');
            }
            put('A=A+B');
        }
        // Reduce modulo ten using descending binary multiples of ten.
        const multiples = [], maximum = weights.slice(1).reduce((sum, w) => sum + 35 * w, 0);
        for (let multiple = 10; multiple <= maximum; multiple *= 2) multiples.push(multiple);
        for (const multiple of multiples.reverse()) put('B=' + multiple, 'A=A-B', 'IF A<0 THEN', 'A=A+B', 'ENDIF');
        put('IF A>0 THEN', 'B=10', 'B=B-A', 'A=B', 'ENDIF', 'PRINT "' + label + '";', 'PRINT ;A');
        for (let j = 1; j < label.length; j++) lines.push(sourceLine(statement));
    }
    if (lines.length > target.wideSteps) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'check-digit', lines};
}

function editDistance(main, def) {
    const [left, right] = def.params.map(scalar);
    if (!def.name.startsWith('FN') || ![left, right].every(name => name?.endsWith('$')) ||
            !main.length || main.length % 2 || main.length / 2 > target.rows) return;
    const [local, dim, column, row, rows, result, ...extra] = body(def.body);
    const [inner] = body(rows?.body);
    const [choose] = body(inner?.body);
    const [minimum] = body(choose?.no);
    const table = dim?.variables?.[0]?.name;
    const names = [scalar(column?.variable), scalar(row?.variable), scalar(minimum?.variable)];
    if (extra.length || !table?.endsWith('%') || !names.every(name => name?.endsWith('%')) ||
            new Set([left, right, table, ...names]).size !== 6 || local?.kind !== 'local' ||
            local.variables.length !== 4 || ![...names.map(variable), {...variable(table), indices: []}]
                .every(expected => local.variables.some(v => matches(v, expected)))) return;
    const [i, j, m] = names.map(variable), zero = num(0), one = num(1);
    const s = variable(left), t = variable(right);
    const array = (x, y) => ({...variable(table), indices: [x, y]});
    const extent = axis => ({kind: 'array-query', variable: {...variable(table), indices: []}, axis: num(axis)});
    const x = sub(i, one), y = sub(j, one);
    const diag = array(x, y), above = array(i, y), west = array(x, j);
    const minWith = value => branch(binary('<', value, m), [assign(m, value)]);
    if (!matches(dim, {kind: 'dim', variables: [array(builtin('LEN', s), builtin('LEN', t))]}) ||
        !matches(column, loop(i, zero, extent(1), [assign(array(i, zero), i)])) ||
        !matches(row, loop(j, zero, extent(2), [assign(array(zero, j), j)])) ||
        !matches(rows, loop(j, one, extent(2), [loop(i, one, extent(1), [
            branch(binary('=', builtin('MID$', s, i, one), builtin('MID$', t, j, one)),
                [assign(array(i, j), diag)],
                [assign(m, diag), minWith(above), minWith(west), assign(array(i, j), add(m, one))]),
        ])])) || !matches(result, {kind: 'return', value: diag})) return;

    const code = [], lines = [];
    for (let k = 0; k < main.length; k += 2) {
        const [heading, output] = main.slice(k, k + 2);
        const call = output.items?.[1]?.value, label = ascii(heading.items?.[0]?.value);
        if (call?.args?.length !== 2 || label === undefined || label.includes('"') || label.length + 2 > target.columns)
            return;
        const [first, second] = call.args.map(ascii);
        if (!first?.length || !second?.length || Math.min(first.length, second.length) > 15 ||
                Math.max(first.length, second.length) > 32 ||
                !matches(heading, {kind: 'print', items: [{kind: 'value', value: str(label)}, {kind: 'semicolon'}]}) ||
                !matches(output, {kind: 'print', items: [{kind: 'semicolon'},
                    {kind: 'value', value: {kind: 'call', name: def.name, args: [str(first), str(second)]}}]})) return;
        const [columns, rows] = first.length <= second.length ? [first, second] : [second, first];
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(output)));
        };
        const cell = i => 'M' + 'ABCDEFGHIJKLMNOP'[i];
        if (label) {
            put('PRINT "' + label + '";');
            for (let i = 1; i < label.length; i++) lines.push(sourceLine(heading));
        }
        for (let i = 0; i <= columns.length; i++) put('A=' + i, cell(i) + '=A');
        for (let j = 0; j < rows.length; j++) {
            put('C=' + j, 'A=' + (j + 1), cell(0) + '=A');
            for (let i = 0; i < columns.length; i++) {
                // B preserves the old cell as the next diagonal. Cell i
                // already holds the new value to the left of the cursor.
                const current = cell(i + 1), previous = cell(i);
                put('A=' + current, 'B=A');
                if (columns[i] === rows[j]) put('A=C');
                else put('A=A-' + previous, 'IF A>0 THEN', 'A=' + previous,
                    'ELSE', 'A=B', 'ENDIF', 'A=A-C', 'IF A>0 THEN', 'A=C',
                    'ELSE', 'A=A+C', 'ENDIF', 'A=A+1');
                put(current + '=A', 'C=B');
            }
        }
        put('PRINT ;A');
    }
    if (lines.length > target.wideSteps) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'edit-distance', lines};
}

function modes(main, def) {
    const [input, output] = def.params;
    if (!def.name.startsWith('FN') || ![input, output].every(v => v?.array && !v.name.endsWith('$'))) return;
    const [local, size, singleton, dim, count, reset, select, result, ...extra] = body(def.body);
    const [inner, update] = body(count?.body);
    const [c] = dim?.variables ?? [];
    const names = [count?.variable, inner?.variable, size?.variable,
        body(update?.kind === 'inline-if' ? update.clauses?.[0]?.slice(1) : update?.yes)[0]?.variable].map(scalar);
    if (extra.length || !c?.name.endsWith('%') || !names.every(name => name?.endsWith('%')) ||
            new Set([input.name, output.name, c.name, ...names]).size !== 7 ||
            local?.kind !== 'local' || local.variables.length !== 5 ||
            ![...names.map(variable), {...variable(c.name), indices: []}]
                .every(expected => local.variables.some(v => matches(v, expected)))) return;
    const [i, j, last, max] = names.map(variable), zero = num(0), one = num(1);
    const at = k => cell(input.name, k), out = k => cell(output.name, k);
    const hits = cell(c.name, i);
    if (!matches(size, assign(last, extent(input.name))) ||
        !matches(singleton, branch(binary('=', last, zero), [assign(out(one), at(zero)), {kind: 'return', value: one}])) ||
        !matches(dim, {kind: 'dim', variables: [cell(c.name, last)]}) ||
        !matches(count, loop(i, zero, sub(last, one), [
            loop(j, add(i, one), last, [branch(binary('=', at(i), at(j)), [assign(hits, one, '+=')])]),
            branch(binary('>', hits, max), [assign(max, hits)]),
        ])) || !matches(reset, assign(j, zero)) ||
        !matches(select, loop(i, zero, last, [
            branch(binary('=', hits, max), [assign(j, one, '+='), assign(out(j), at(i))]),
        ])) || !matches(result, {kind: 'return', value: j})) return;

    const [declarations] = main;
    if (declarations?.kind !== 'dim' || !declarations.variables.length) return;
    const arrays = new Map(), ref = name => ({kind: 'array-ref', name, indices: []});
    for (const v of declarations.variables) {
        const bound = n(v.indices?.[0]);
        if (!(bound >= 0 && bound < 16) || !matches(v, cell(v.name, num(bound))) ||
            v.name.endsWith('$') || arrays.has(v.name)) return;
        arrays.set(v.name, {bound});
    }
    let cursor = 1;
    while (main[cursor]?.kind === 'array-assign') {
        const load = main[cursor++], a = arrays.get(load.variable.name), values = load.values.map(n);
        if (!a || a.values || values.length !== a.bound + 1 ||
            !values.every(v => v >= 0 && v <= target.wideMax) ||
            !matches(load.variable, {...variable(load.variable.name), indices: []})) return;
        a.values = values;
    }
    const [outDim] = main[cursor]?.variables ?? [];
    const outBound = n(outDim?.indices?.[0]);
    if (!(outBound >= 1 && outBound <= 16) || outDim.name.endsWith('$') || arrays.has(outDim.name) ||
            !matches(main[cursor++], {kind: 'dim', variables: [cell(outDim.name, num(outBound))]})) return;
    const code = [], lines = [];
    let printed = 0;
    while (cursor < main.length) {
        const [heading, display, newline] = main.slice(cursor, cursor+3);
        cursor += 3;
        const label = ascii(heading?.items?.[0]?.value), index = scalar(display?.variable);
        const arrayName = display?.end?.args?.[0]?.name;
        const values = arrays.get(arrayName)?.values;
        if (!values || label === undefined || label.includes('"') || !index?.endsWith('%') ||
                label.length + values.reduce((width, v) => width + String(v).length + 1, 0) > target.columns ||
                !matches(heading, {kind: 'print', items: [{kind: 'value', value: str(label)}, {kind: 'semicolon'}]}) ||
                !matches(display, loop(variable(index), one, {kind: 'call', name: def.name, paren: true,
                    args: [ref(arrayName), ref(outDim.name)]}, [{kind: 'print', items: [
                    {kind: 'semicolon'}, {kind: 'value', value: cell(outDim.name, variable(index))},
                    {kind: 'value', value: str(' ')}, {kind: 'semicolon'},
                ]}])) || !matches(newline, {kind: 'print', items: []})) return;
        // A repeated value guarantees each mode occurs at least twice.
        // Use that fact only to check the destination capacity.
        if (outBound < values.length &&
                (outBound < Math.floor(values.length / 2) || new Set(values).size === values.length)) return;
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(display)));
        };
        if (label) {
            code.push('PRINT "' + label + '";');
            for (const _ of label) lines.push(sourceLine(heading));
        }
        const slot = k => 'M' + 'ABCDEFGHIJKLMNO'[k];
        if (values.length >= 16) return;
        put('A=0', 'MP=A');
        for (const [k, value] of values.entries()) {
            put('C=0', 'B=' + value);
            for (const next of values.slice(k+1))
                put('A=' + next, 'A=A-B', 'IF A=0 THEN', 'C=C+1', 'ENDIF');
            put('A=C', slot(k) + '=A', 'A=A-MP', 'IF A>0 THEN', 'A=C', 'MP=A', 'ENDIF');
        }
        for (const [k, value] of values.entries())
            put('A=' + slot(k), 'A=A-MP', 'IF A=0 THEN', 'A=' + value, 'PRINT ;A;', 'PRINT " ";', 'ENDIF');
        put('PRINT');
        if (++printed > target.rows || lines.length > target.wideSteps) return;
    }
    if (printed) return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'modes', lines};
}

function maximumSubarray(main, definitions) {
    const ref = name => ({kind: 'array-ref', name, indices: []});
    const one = num(1), zero = num(0);
    const parameter = def => def?.name.startsWith('FN') && def.paren && def.params.length === 1 &&
        def.params[0].array && !def.params[0].returnParameter ? def.params[0].name : undefined;
    const shapeList = (name, i, text, first, last) => loop(i, first, last, [
        assign(text, add({...builtin('STR$', cell(name, i)), hex: false}, str(', ')), '+='),
    ]);
    const listResult = text => ({kind: 'return', value: add(builtin('LEFT$', builtin('LEFT$', text)), str(']'))});
    const [, , firstPrint] = main;
    const [showCall, joiner, maxCall] = firstPrint?.items ?? [];
    const label = ascii(joiner?.value);
    if (label === undefined || label.includes('"')) return;
    const show = definitions.find(d => d.name === showCall?.value?.name);
    const best = definitions.find(d => d.name === maxCall?.value?.name);
    const src = parameter(show), data = parameter(best);
    if (!src?.endsWith('%') || !data?.endsWith('%') || show === best) return;
    const [showLocal, showInit, showLoop, showReturn, ...showExtra] = body(show.body);
    const outName = scalar(showInit?.variable), showVar = scalar(showLoop?.variable);
    const out = variable(outName);
    if (showExtra.length || !locals(showLocal, src, [showVar], [outName]) ||
        !matches(showInit, assign(out, str('['))) ||
        !matches(showLoop, shapeList(src, variable(showVar), out, zero, extent(src))) ||
        !matches(showReturn, listResult(out))) return;
    const [local, initialize, outer, empty, open, collect, done, ...extra] = body(best.body);
    const [clear, inner] = body(outer?.body);
    const [, compare] = body(inner?.body);
    const [save] = body(compare?.yes);
    const integers = [initialize?.variable, collect?.end, outer?.variable,
        inner?.variable, save?.variable, clear?.variable].map(scalar);
    const textName = scalar(open?.variable);
    if (extra.length || !locals(local, undefined, integers, [textName])) return;
    const [start, end, i, j, maximum, sum] = integers.map(variable);
    const text = variable(textName);
    if (!matches(initialize, assign(start, one)) ||
        !matches(outer, loop(i, zero, extent(data), [assign(sum, zero), loop(j, i, extent(data), [
            assign(sum, cell(data, j), '+='),
            branch(binary('>', sum, maximum), [assign(maximum, sum), assign(start, i), assign(end, j)]),
        ])])) ||
        !matches(empty, branch(binary('>', start, end), [{kind: 'return', value: str('[]')}])) ||
        !matches(open, assign(text, str('['))) ||
        !matches(collect, shapeList(data, i, text, start, end)) ||
        !matches(done, listResult(text))) return;

    const code = [], lines = [], tables = new Set();
    if (!main.length || main.length % 3 || main.length / 3 > target.rows) return;
    for (let k = 0; k < main.length; k += 3) {
        const [dim, load, print] = main.slice(k, k+3);
        const [table] = dim?.variables ?? [];
        const name = table?.name;
        const values = load?.values?.map(v => v.kind === 'unary' && v.op === '-' ? -n(v.value) : n(v));
        if (!name?.endsWith('%') || tables.has(name) || !(values?.length >= 1 && values.length <= 16) ||
            !values.every(v => Number.isInteger(v) && Math.abs(v) <= 99999) ||
            !matches(dim, {kind: 'dim', variables: [cell(name, num(values.length - 1))]}) ||
            !matches(load, {kind: 'array-assign', variable: {...variable(name), indices: []}}) ||
            !matches(print, {kind: 'print', items: [show, label, best].map(value => ({
                kind: 'value', value: typeof value === 'string' ? str(value) :
                    {kind: 'call', name: value.name, paren: true, args: [ref(name)]},
            }))})) return;
        tables.add(name);
        const input = '[' + values.join(', ') + ']' + label + '[';
        if (input.length + values.join(', ').length + 1 > target.columns) return;
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(print)));
        };
        code.push('PRINT "' + input + '";');
        for (const _ of input) lines.push(sourceLine(print));
        put('A=0', 'ML=A', 'MM=A', 'MN=A', 'MP=A', 'A=1', 'MO=A');
        // A negative prefix can only reduce a later sum. Retain zero
        // prefixes to keep the earliest start when two windows tie.
        for (const [index, value] of values.entries()) {
            put('A=MM', 'IF A<0 THEN', 'A=0', 'MM=A', 'A=' + index, 'MN=A', 'ENDIF',
                'A=' + value, 'A=A+MM', 'MM=A', 'A=A-ML',
                'IF A>0 THEN', 'A=MM', 'ML=A', 'A=MN', 'MO=A', 'A=' + index, 'MP=A', 'ENDIF');
        }
        for (const [index, value] of values.entries()) {
            put('B=0', 'A=' + index, 'A=A-MO', 'IF A>=0 THEN', 'B=1', 'ENDIF',
                'A=' + index, 'A=A-MP', 'IF A>0 THEN', 'B=0', 'ENDIF',
                'IF B>0 THEN', 'A=' + value, 'PRINT ;A;', 'A=' + index,
                'A=A-MP', 'ELSE', 'A=0', 'ENDIF',
                'IF A<0 THEN', 'PRINT ", ";', 'ENDIF');
            lines.push(sourceLine(print));
        }
        put('PRINT "]"');
        lines.push(sourceLine(print));
    }
    if (lines.length > target.wideSteps) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'maximum-subarray', lines};
}

function recursiveFactorial(main, def) {
    const name = scalar(def.params[0]);
    if (!name || name.endsWith('$') || !def.name.startsWith('FN') ||
        !main.length || main.length > target.rows) return;
    const argument = variable(name), one = num(1);
    const call = value => ({kind: 'call', name: def.name, paren: true, args: [value]});
    if (!matches(body(def.body), [branch(binary('<=', argument, one),
        [{kind: 'return', value: one}],
        [{kind: 'return', value: binary('*', argument, call(sub(argument, one)))}])])) return;

    const code = [], lines = [];
    for (const statement of main) {
        const [, item] = statement.items ?? [];
        const count = n(item?.value?.args?.[0]);
        if (!(count >= 0 && count <= target.factorialMax) || !matches(statement, {
            kind: 'print',
            items: [{kind: 'semicolon'}, {kind: 'value', value: call(num(count))}],
        })) return;
        code.push(target.factorialBase + count);
        lines.push(sourceLine(statement));
    }
    code.push(target.packedPrintBase + 96);
    // Reserve room for the expanded decimal cells in document shapers.
    const program = String.fromCodePoint(...code) + '\u{F2203}'.repeat(Math.max(0, 12 - code.length));
    return {program, mode: 'recursive-factorial', lines};
}

function collatz(main) {
    const [initialize, reset, repeat, display, end, ...extra] = main;
    const names = [initialize?.variable, reset?.variable].map(scalar);
    const seed = n(initialize?.value);
    if (extra.length || (end && end.kind !== 'end') || names[0] === names[1] ||
        !names.every(name => name?.endsWith('%')) || !(seed >= 1 && seed <= target.collatzSeedMax)) return;
    const [value, count] = names.map(variable);
    const zero = num(0), one = num(1), two = num(2), three = num(3);
    const [change, advance, ...other] = body(repeat?.body);
    const parity = binary('=', binary('MOD', value, two), zero);
    const halve = assign(value, binary('DIV', value, two));
    const triple = factor => assign(value, add(binary('*', ...factor), one));
    if (other.length || !matches(initialize, assign(value, num(seed))) || !matches(reset, assign(count, zero)) ||
        !matches(repeat, {kind: 'while', condition: binary('<>', value, one)}) ||
        !(matches(change, branch(parity, [halve], [triple([three, value])])) ||
          matches(change, branch(parity, [halve], [triple([value, three])]))) ||
        !(matches(advance, assign(count, one, '+=')) || matches(advance, assign(count, add(count, one)))) ||
        !matches(display, {kind: 'print', items: [{kind: 'semicolon'}, {kind: 'value', value: count}]})) return;
    return {program: String.fromCodePoint(target.collatzBase + seed), mode: 'collatz', lines: [sourceLine(repeat)]};
}

function boundedFibonacci(main) {
    const [initialize, seed, repeat, end, ...extra] = main;
    const [display, remember] = body(repeat?.body);
    const names = [initialize?.variable, seed?.variable, remember?.variable].map(scalar);
    const a = n(initialize?.value), b = n(seed?.value), bound = n(repeat?.condition?.right);
    const size = target.fibonacciSeedSize, profile = target.fibonacciBounds.indexOf(bound);
    if (extra.length || (end && end.kind !== 'end') || new Set(names).size !== 3 ||
        !names.every(name => name && !name.endsWith('$')) ||
        !(profile >= 0 && a >= 0 && a < bound && b >= 1 && b < size && a <= b)) return;
    const [left, right, previous] = names.map(variable);
    const row = {kind: 'print', items: [{kind: 'semicolon'}, {kind: 'value', value: left}]};
    if (!matches(initialize, assign(left, num(a))) || !matches(seed, assign(right, num(b))) ||
        !matches(repeat, {kind: 'while', condition: binary('<', left, num(bound)), body: sequence(
            row, assign(previous, left), assign(left, right), assign(right, add(right, previous)),
        )})) return;
    // Reserve room for the rows in shapers that limit expansion relative
    // to the input length. The existing packed WIDE pad carries no state.
    const seedCode = target.fibonacciBase + (profile * size + a) * size + b;
    const program = String.fromCodePoint(seedCode) + '\u{F2203}'.repeat(32);
    return {program, mode: 'additive-recurrence', lines: [sourceLine(display)]};
}

function smallSortRows(main) {
    const [dim, initialize, sort, display, end, ...extra] = main;
    const name = dim?.variables?.[0]?.name;
    const last = n(dim?.variables?.[0]?.indices?.[0]);
    const [inner] = body(sort?.body);
    const names = [sort?.variable, inner?.variable, display?.variable].map(scalar);
    if (extra.length || (end && end.kind !== 'end') || !name?.endsWith('%') ||
        new Set([name, ...names]).size !== 4 || !names.every(name => name?.endsWith('%')) ||
        !(last >= 1 && last < target.smallSortSize)) return;
    const [i, j, k] = names.map(variable);
    const zero = num(0), one = num(1), limit = num(last);
    const values = initialize?.values?.map(n);
    if (!matches(dim, {kind: 'dim', variables: [cell(name, limit)]}) ||
        !matches(initialize, {kind: 'array-assign', variable: {...variable(name), indices: []}}) ||
        values?.length !== last + 1 || !values.every(value => value >= 0 && value <= target.smallSortMax)) return;
    const at = index => cell(name, index);
    const exchange = (left, right) => branch(binary('>', at(left), at(right)), [
        {kind: 'swap', left: at(left), right: at(right)},
    ]);
    const bubble = loop(i, one, limit, [loop(j, zero, sub(limit, i), [exchange(j, add(j, one))])]);
    const selection = loop(i, zero, num(last - 1), [loop(j, add(i, one), limit, [exchange(i, j)])]);
    const row = {kind: 'print', items: [{kind: 'semicolon'}, {kind: 'value', value: at(k)}]};
    if (!(matches(sort, bubble) || matches(sort, selection)) || !matches(display, loop(k, zero, limit, [row])))
        return;
    const width = target.smallSortMax + 1, base = target.smallSortBase;
    const program = String.fromCodePoint(...values.map((value, slot) => base + slot * width + value),
        target.packedPrintBase + 96);
    return {program, mode: 'small-sort', lines: [sourceLine(sort), sourceLine(display)]};
}

function productRows(main) {
    const [repeat, end, ...extra] = main;
    const index = scalar(repeat?.variable);
    const first = n(repeat?.start), last = n(repeat?.end);
    const [row, ...more] = body(repeat?.body);
    if (extra.length || (end && end.kind !== 'end') || more.length || row?.kind !== 'print' ||
        !index || index.endsWith('$') || repeat.kind !== 'for' || n(repeat.step) !== 1 ||
        !(first >= 0 && last >= first && last < 16) || row.items.at(-1)?.kind === 'semicolon') return;

    const operands = [], base = target.packedPrintBase;
    const supported = value => scalar(value) === index || (n(value) >= 0 && n(value) < 16);
    let columns = 0, compact = false, products = 0;
    for (const item of row.items) {
        if (item.kind === 'semicolon') { compact = true; continue; }
        if (item.kind !== 'value') return;
        const value = item.value, text = ascii(value);
        if (text !== undefined) {
            operands.push({text});
            columns += text.length;
        } else if (compact && supported(value)) {
            operands.push({value});
            columns += 2;
        } else if (compact && value.kind === 'binary' && value.op === '*' &&
                   supported(value.left) && supported(value.right)) {
            operands.push({left: value.left, right: value.right});
            columns += 3;
            products++;
        } else return;
    }
    if (!products || columns > target.columns) return;

    const program = [], lines = [];
    const [heading, spacer, pair] = operands;
    const key = value => scalar(value) ?? n(value);
    let multiplier;
    if (operands.length === 3 && heading.value && spacer.text === ' ' && pair.left) {
        if (key(heading.value) === key(pair.left)) multiplier = pair.right;
        if (key(heading.value) === key(pair.right)) multiplier = pair.left;
    }
    for (let i = first; i <= last; i++) {
        const evaluateOperand = value => scalar(value) === index ? i : n(value);
        if (multiplier) {
            program.push(target.productRowsBase + 16 * evaluateOperand(heading.value) + evaluateOperand(multiplier));
        } else {
            for (const item of operands) {
                if (item.text !== undefined) {
                    for (const c of item.text) program.push(base + c.charCodeAt(0) - 32);
                } else if (item.value) program.push(base + 112 + evaluateOperand(item.value));
                else program.push(base + 128 + evaluateOperand(item.left), base + 144 + evaluateOperand(item.right));
            }
            program.push(base + 95);
        }
        lines.push(sourceLine(row));
    }
    program.push(base + 96);
    return {program: String.fromCodePoint(...program), mode: 'product-rows', lines};
}

function packDecisionRows(first, last, choicesAt) {
    const program = [], lines = [];
    const size = target.decisionSize, base = target.decisionBase;
    for (let i = first; i <= last; i++) {
        for (const {fields, line, divisor} of choicesAt(i)) {
            program.push(base + (divisor ? 128 + (divisor - 1) * size + i : 96));
            if (fields) {
                for (const field of fields)
                    for (const c of field ?? String(i)) program.push(base + c.charCodeAt(0) - 32);
                program.push(base + 95);
            }
            lines.push(line);
        }
        program.push(base + 97);
    }
    program.push(target.packedPrintBase + 96);
    return {program: String.fromCodePoint(...program), mode: 'decision-rows', lines};
}

function packPairedDivision(first, last, choices) {
    if (choices.length !== 4) return;
    const [both, left, right, otherwise] = choices;
    const [a, b] = target.pairedDivisors;
    if (left.divisor !== a || right.divisor !== b || both.divisor !== a * b ||
        !matches(otherwise.fields, [null]) ||
        [both, left, right].some(choice => choice.fields.includes(null)) ||
        both.fields.join('') !== left.fields.join('') + right.fields.join('')) return;
    const base = target.pairedDivisionBase, text = base + target.decisionSize;
    const field = row => Array.from(row.fields.join(''), char => text + char.charCodeAt(0) - 32);
    const leftText = field(left), rightText = field(right), program = [], lines = [];
    for (let i = first; i <= last; i++) {
        program.push(base + i, ...leftText, text + 95, ...rightText, text + 96);
        lines.push(both.line);
    }
    program.push(target.packedPrintBase + 96);
    return {program: String.fromCodePoint(...program), mode: 'decision-rows', lines};
}

function decisionRows(main) {
    const [repeat, end, ...extra] = main;
    const index = scalar(repeat?.variable);
    const first = n(repeat?.start), last = n(repeat?.end);
    const size = target.decisionSize;
    if (extra.length || (end && end.kind !== 'end') || repeat?.kind !== 'for' ||
        !index || index.endsWith('$') || n(repeat.step) !== 1 ||
        !(first >= 0 && last >= first && last < size)) return;

    const choices = [];
    let remaining = body(repeat.body);
    function printRow(statements) {
        const [row] = statements;
        if (statements.length !== 1 || row.kind !== 'print' || row.items.at(-1)?.kind === 'semicolon') return;
        const fields = [];
        let columns = 0, compact = false;
        for (const item of row.items) {
            if (item.kind === 'semicolon') { compact = true; continue; }
            if (item.kind !== 'value') return;
            const text = ascii(item.value);
            if (text !== undefined) {
                columns += text.length;
                fields.push(text);
            } else if (compact && scalar(item.value) === index) {
                columns += String(last).length;
                fields.push(null);
            } else return;
        }
        if (columns <= target.columns) return {fields, line: sourceLine(row)};
    }

    while (remaining.length === 1) {
        const [test] = remaining;
        let condition, yes, no;
        if (test.kind === 'if' && !test.physicalEmptyThen && !test.sharedEndif) {
            ({condition, yes, no} = test);
        } else if (test.kind === 'inline-if' && test.clauses.length <= 2) {
            const [[guard, ...branch], other = []] = test.clauses;
            if (guard?.kind !== 'inline-if-guard') return;
            condition = guard.condition;
            yes = branch;
            no = other;
        } else break;
        const divisor = n(condition?.left?.right);
        const row = printRow(body(yes));
        if (!(divisor >= 1 && divisor <= size) || !row ||
            !matches(condition, binary('=', binary('MOD', variable(index), num(divisor)), num(0)))) return;
        choices.push({...row, divisor});
        if (choices.length > target.ifDepth) return;
        remaining = body(no);
    }
    if (!choices.length) return;
    const fallback = printRow(remaining);
    if (!fallback) return;
    choices.push(fallback);
    return packPairedDivision(first, last, choices) ?? packDecisionRows(first, last, () => choices);
}

function trialDivisionRows(main) {
    const [repeat, end, ...extra] = main;
    const [reset, check, display] = body(repeat?.body);
    const [trial] = body(check?.yes);
    const names = [repeat?.variable, trial?.variable, reset?.variable].map(scalar);
    const first = n(repeat?.start), last = n(repeat?.end);
    if (extra.length || (end && end.kind !== 'end') || new Set(names).size !== 3 ||
        !names.every(name => name?.endsWith('%')) || !(first >= 2 && last >= first && last < target.decisionSize))
        return;
    const [candidate, divisor, prime] = names.map(variable);
    const zero = num(0), one = num(1), two = num(2);
    const markComposite = branch(binary('=', binary('MOD', candidate, divisor), zero), [assign(prime, zero)]);
    const trials = loop(divisor, two, sub(candidate, one), [markComposite]);
    const printed = {kind: 'print', items: [{kind: 'semicolon'}, {kind: 'value', value: candidate}]};
    if (!matches(repeat, loop(candidate, num(first), num(last), [
        assign(prime, one),
        branch(binary('>', candidate, two), [trials]),
        branch(prime, [printed]),
    ]))) return;
    // Each successful divisibility test selects an empty branch. Layout
    // prints the fallback only when no divisor divided the candidate.
    return packDecisionRows(first, last, value => [
        ...Array.from({length: value - 2}, (_, i) => ({divisor: i + 2, line: sourceLine(trial)})),
        {fields: [null], line: sourceLine(display)},
    ]);
}

function logicPuzzleRows(main) {
    const [initialize, dim, enumerate, end, ...extra] = main;
    const statements = target.logicPuzzleStatements, size = statements.length;
    const [postulate, ...rest] = body(enumerate?.body), display = rest.pop();
    const resultArray = dim?.variables?.[0]?.name, truthArray = dim?.variables?.[1]?.name;
    const [sizeName, candidateName, indexName] = [initialize?.variable, enumerate?.variable, postulate?.variable].map(scalar);
    const [nearBranch] = display?.branches ?? [];
    const [, identify] = body(nearBranch?.body);
    const [, identifyMiss] = body(identify?.body);
    const missName = scalar(identifyMiss?.yes?.[0]?.variable ?? identifyMiss?.clauses?.[0]?.[1]?.variable);
    const names = [sizeName, candidateName, indexName, resultArray, truthArray, missName];
    if (extra.length || end?.kind !== 'end' || !names.every(name => name?.endsWith('%')) ||
        new Set(names).size !== names.length || rest.length !== size) return;
    const [length, candidate, index, miss] = [sizeName, candidateName, indexName, missName].map(variable);
    const one = num(1), two = num(2), zero = num(0), last = num(size);
    const truth = at => cell(truthArray, at), pass = at => cell(resultArray, at);
    const negate = value => ({kind: 'unary', op: 'NOT', value});
    const negative = value => ({kind: 'unary', op: '-', value: num(value)});
    function formula(expression) {
        if (typeof expression === 'number') return truth(num(expression));
        const [operator, ...args] = expression;
        if (operator === 'size') return binary('=', length, num(args[0]));
        if (operator === 'count') {
            const [count, ...bits] = args;
            return binary('=', bits.map(formula).reduce(add), negative(count));
        }
        if (operator === 'not') return negate(formula(args[0]));
        return binary(operator === 'xor' ? 'EOR' : operator.toUpperCase(), ...args.map(formula));
    }
    const predicates = statements.map((expression, i) => {
        const at = num(i + 1);
        return assign(pass(at), binary('=', truth(at), formula(expression)));
    });
    const field = value => ({kind: 'value', value}), semi = {kind: 'semicolon'};
    const printHeld = text => ({kind: 'print', items: [field(str(text)), semi]});
    const printIndex = branch(truth(index), [{kind: 'print', items: [semi, field(index), field(str(' ')), semi]}]);
    const report = {kind: 'case', value: {kind: 'array-reduce', name: 'SUM',
        variable: {kind: 'variable', name: resultArray, indices: []}},
        branches: [
            {values: [negative(size - 1)], body: sequence(
                printHeld('Near miss with statements '),
                loop(index, one, last, [printIndex, branch(negate(pass(index)), [assign(miss, index)])]),
                {kind: 'print', items: [field(str('true (failed ')), semi, field(miss), field(str(').'))]},
            )},
            {values: [negative(size)], body: sequence(
                printHeld('Solution! with statements '), loop(index, one, last, [printIndex]), print(str('true.')),
            )},
        ],
        otherwise: sequence(),
    };
    const postulateBits = loop(index, one, last, [assign(truth(index),
        binary('<>', binary('AND', candidate, binary('^', two, sub(index, one))), zero))]);
    if (!matches(initialize, assign(length, last)) ||
        !matches(dim, {kind: 'dim', variables: [pass(length), truth(length)]}) ||
        !matches(enumerate, loop(candidate, zero, sub(binary('^', two, length), one),
            [postulateBits, ...predicates, report]))) return;
    // One glyph per assignment keeps the amount of initial substitution
    // small enough for desktop shapers. The font still checks every statement.
    const masks = Array.from({length: 1 << size}, (_, i) => target.logicPuzzleBase + i);
    const program = String.fromCodePoint(...masks, target.packedPrintBase + 96);
    return {program, mode: 'logic-puzzle', lines: masks.map(() => sourceLine(enumerate))};
}

function insertionRows(main, data) {
    const [input, read, output, insert, display, end, ...extra] = main;
    const source = input?.variables?.[0]?.name, sorted = output?.variables?.[0]?.name;
    const size = n(input?.variables?.[0]?.indices?.[0]);
    const [shift, store] = body(insert?.body);
    const names = [read?.variable, insert?.variable, shift?.variable, display?.variable].map(scalar);
    if (extra.length || end?.kind !== 'end' || !source?.endsWith('$') || !sorted?.endsWith('$') || source === sorted ||
        !(size >= 1 && size <= target.decisionEqualitySize) || !names.every(name => name?.endsWith('%')) ||
        new Set(names.slice(0, 3)).size !== 3 || !Number.isInteger(store?.lineEntry)) return;
    const [readAt, next, cursor, showAt] = names.map(variable);
    const one = num(1), limit = num(size), declaration = name => ({kind: 'dim', variables: [cell(name, limit)]});
    const previous = cell(sorted, sub(cursor, one)), current = cell(source, next), slot = cell(sorted, cursor);
    const backward = {
        ...loop(cursor, next, one, [
            branch(binary('>', previous, current), [assign(slot, previous)], [{kind: 'goto', target: num(store.lineEntry)}]),
        ]),
        step: {kind: 'unary', op: '-', value: one},
    };
    if (!matches(input, declaration(source)) || !matches(output, declaration(sorted)) ||
        !matches(read, loop(readAt, one, limit, [{kind: 'read', variables: [cell(source, readAt)]}])) ||
        !matches(insert, loop(next, one, limit, [backward, assign(slot, current)])) ||
        !matches(display, loop(showAt, one, limit, [print(cell(sorted, showAt))]))) return;

    const records = data.flatMap(entry => entry.value.split(',')).map(field => field.replace(/^ +| +$/g, ''));
    if (records.length !== size || records.some(s => s.length > target.columns || !/^[A-Z][A-Za-z ]*$/.test(s))) return;
    const letter = s => s.charCodeAt(0) - 65;
    if (new Set(records.map(letter)).size !== size) return;
    const base = target.decisionBase, equality = target.decisionEqualityBase, count = target.decisionEqualitySize;
    const program = [], lines = [];
    // Distinct initials determine the lexical order. Group by coarse ranges
    // to shorten the stream, and send each range's records in source order.
    // The font checks each exact initial and omits the unoccupied rows.
    for (let first = 0; first < count; first += 8) {
        const last = Math.min(first + 8, count);
        const candidates = records.filter(record => letter(record) >= first && letter(record) < last);
        for (let key = first; key < last; key++) {
            for (const record of candidates) {
                program.push(equality + key, equality + count + letter(record));
                for (const ch of record) program.push(base + ch.charCodeAt(0) - 32);
                program.push(base + 95);
                lines.push(sourceLine(display));
            }
            program.push(base + 97);
        }
    }
    program.push(target.packedPrintBase + 96);
    return {program: String.fromCodePoint(...program), mode: 'string-sort', lines};
}

function alignedColumns(main, definitions, data) {
    const [initialize, readCount, measure, formatting, reset, rereadCount, display, ...extra] = main;
    const [readText, scan] = body(measure?.body);
    const [next] = body(scan?.body);
    const [, printing] = body(display?.body);
    const [, field] = body(printing?.body);
    const fetch = next?.value, justify = field?.items?.[0]?.value;
    const tokenizer = definitions.find(def => def.paren && def.name === fetch?.name && def.params.length === 2);
    const alignment = definitions.find(def => def.paren && def.name === justify?.name && def.params.length === 3);
    const delimiter = ascii(fetch?.args?.[1]);
    if (extra.length || delimiter?.length !== 1 || !tokenizer || !alignment ||
        [tokenizer, alignment].some(def => def.params.some(p => p.returnParameter || p.struct))) return;
    const names = [initialize?.variable, readCount?.variables?.[0], measure?.variable,
        readText?.variables?.[0], next?.variable].map(scalar);
    if (!names.slice(0, 3).every(name => name?.endsWith('%')) ||
        !names.slice(3).every(name => name?.endsWith('$')) || new Set(names).size !== names.length) return;
    const [width, count, position, text, word] = names.map(variable);
    const one = num(1), zero = num(0), empty = str('');
    const read = variable => ({kind: 'read', variables: [variable]});
    const repeat = (...statements) => ({kind: 'repeat', condition: binary('=', word, empty), body: sequence(...statements)});
    const call = (def, ...args) => ({kind: 'call', name: def.name, paren: true, args});
    const getWord = assign(word, call(tokenizer, text, str(delimiter)));
    const length = builtin('LEN', word);
    const printField = {kind: 'print', items: [{kind: 'value', value: call(alignment, word, width, str('left'))},
        {kind: 'comma'}, {kind: 'semicolon'}]};
    if (!matches(main, [
        assign(width, zero), read(count), loop(position, one, count, [
            read(text), repeat(getWord, branch(binary('>', length, width), [assign(width, length)])),
        ]),
        assign(variable('@%'), width), {kind: 'restore', line: null}, read(count),
        loop(position, one, count, [read(text), repeat(getWord, printField), {kind: 'print', items: []}]),
    ])) return;

    const aligned = alignment.sharedBody ? definitions.find(def => def.sharedRoutine && def.name === alignment.name) : alignment;
    const [alignedWord, fieldSize, mode] = alignment.params.map(scalar);
    if (!aligned || definitions.length !== (aligned === alignment ? 2 : 3) ||
        !alignedWord?.endsWith('$') || !fieldSize?.endsWith('%') || !mode?.endsWith('$') ||
        new Set([alignedWord, fieldSize, mode]).size !== 3 ||
        (aligned !== alignment && !matches(body(alignment.body), [
            {kind: 'return', value: {kind: 'call', key: aligned.key, args: []}},
        ]))) return;
    const inputWord = variable(alignedWord), [blank, choice, returned, ...tail] = body(aligned.body);
    const result = value => ({kind: 'return', value});
    if (tail.length || !matches(blank, branch(binary('=', inputWord, empty), [result(empty)])) ||
        !matches(choice, {kind: 'case', value: variable(mode), otherwise: sequence()}) ||
        choice.branches.some(arm => arm.values.some(value => ascii(value) === undefined || ascii(value) === 'left')) ||
        !matches(returned, result(inputWord))) return;

    const [sourceName, separatorName] = tokenizer.params.map(scalar);
    const [save, local, , , , fallthrough] = body(tokenizer.body);
    const cursorName = scalar(save?.variables?.[0]), previousName = scalar(local?.variables?.[0]);
    if (![sourceName, separatorName].every(name => name?.endsWith('$')) ||
        ![cursorName, previousName].every(name => name?.endsWith('%')) ||
        new Set([sourceName, separatorName, cursorName, previousName]).size !== 4) return;
    const [source, separator, cursor, previous] = [sourceName, separatorName, cursorName, previousName].map(variable);
    const cursorEmpty = binary('=', cursor, zero);
    const split = [
        {kind: 'private', variables: [cursor]}, {kind: 'local', variables: [previous]},
        branch(cursorEmpty, [assign(previous, one)], [assign(previous, add(cursor, builtin('LEN', separator)))]),
        assign(cursor, builtin('INSTR', add(source, separator), separator, previous)),
        branch(cursorEmpty, [result(empty)], [result(add(builtin('MID$', source, previous, sub(cursor, previous)), str(' ')))]),
    ];
    if (fallthrough && aligned !== alignment) split.push(result({kind: 'call', key: aligned.key, args: []}));
    if (!matches(body(tokenizer.body), split)) return;

    const [lineCount, ...records] = data.map(entry => entry.value);
    if (!/^ *\d+ *$/.test(lineCount) || Number(lineCount) !== records.length ||
        !records.length || records.length > target.rows) return;
    const rows = records.map(record => /^ *"([ -!#-~]*)" *$/.exec(record)?.[1]);
    if (rows.includes(undefined)) return;
    const fields = rows.map(row => row.split(delimiter).map(token => token + ' '));
    const longest = Math.max(...fields.flat().map(token => token.length));
    if (longest > target.alignedFieldsMax || fields.some(row => row.length * longest > target.columns)) return;
    const base = target.alignedFieldsBase, eol = target.packedPrintBase + 95, stop = eol + 1, code = [];
    for (const row of fields) {
        for (const token of row) {
            code.push(base + 95);
            for (const ch of token) code.push(base + ch.charCodeAt(0) - 32);
            code.push(base + 96);
        }
        code.push(eol);
    }
    code.push(stop);
    return {program: String.fromCodePoint(...code), mode: 'aligned-fields',
        lines: rows.map(() => sourceLine(field))};
}

function orderedPartitions(main, definitions) {
    const format = definitions.find(def => body(def.body).some(s => s.kind === 'repeat'));
    const advance = definitions.find(def => def !== format);
    if (!format || !advance || [format, advance].some(def => !def.name.startsWith('FN') ||
        !def.paren || def.params.length !== 1 || !def.params[0].array ||
        def.params[0].returnParameter || def.params[0].struct ||
        !def.params[0].name.endsWith('%'))) return;
    const whole = (kind, name) => ({kind, name, indices: []});
    const localSet = (statement, expected) => statement?.kind === 'local' &&
        statement.variables.length === expected.length &&
        expected.every(v => statement.variables.some(actual => matches(actual, v)));
    const [advanceLocals, pivot, , setRight] = body(advance.body);
    const names = [scalar(pivot?.variable), scalar(setRight?.variable)];
    const arrayName = advance.params[0].name, one = num(1), zero = num(0);
    if (!names.every(name => name?.endsWith('%')) || new Set([...names, arrayName]).size !== 3) return;
    const [i, j] = names.map(variable);
    const last = extent(arrayName), item = index => cell(arrayName, index);
    const swap = {kind: 'swap', left: item(i), right: item(j)};
    const result = value => ({kind: 'return', value});
    const constant = value => ({kind: 'constant', value});
    const backward = {
        ...loop(i, sub(last, one), zero, [
            branch(binary('<', item(i), item(add(i, one))), [{kind: 'exit', loop: 'for', variable: null}]),
        ]),
        step: {kind: 'unary', op: '-', value: one},
    };
    const whileLoop = (condition, ...items) => ({kind: 'while', condition, body: sequence(...items)});
    if (!localSet(advanceLocals, [i, j]) || !matches(body(advance.body), [
        {kind: 'local'}, backward, branch(binary('<', i, zero), [result(constant('FALSE'))]),
        assign(j, last), whileLoop(binary('<=', item(j), item(i)), assign(j, one, '-=')),
        swap, assign(i, one, '+='), assign(j, last),
        whileLoop(binary('<', i, j), swap, assign(i, one, '+='), assign(j, one, '-=')),
        result(constant('TRUE')),
    ])) return;

    const [local, dimensions, allocate, initialize, , returned] = body(format.body);
    const [copy] = body(initialize?.body);
    const copyBody = body(body(copy?.yes)[0]?.body);
    const countsName = format.params[0].name, tuple = allocate?.variables?.[0]?.name;
    const loopNames = [scalar(initialize?.variable), scalar(body(copy?.yes)[0]?.variable),
        scalar(dimensions?.variable), scalar(copyBody[1]?.variable)];
    const output = scalar(returned?.value);
    if (!tuple?.endsWith('%') || !output?.endsWith('$') || !loopNames.every(name => name?.endsWith('%')) ||
        new Set([countsName, tuple, output, ...loopNames]).size !== 7) return;
    const [group, position, bound, cursor] = loopNames.map(variable), text = variable(output);
    const count = cell(countsName, group), append = value => assign(text, value, '+=');
    const sum = {kind: 'array-reduce', name: 'SUM', variable: whole('variable', countsName)};
    const advanceCall = {kind: 'call', name: advance.name, paren: true, args: [whole('array-ref', tuple)]};
    if (!localSet(local, [group, position, bound, cursor, text, whole('variable', tuple)]) ||
        !matches(body(format.body), [
            {kind: 'local'}, assign(bound, extent(countsName)),
            {kind: 'dim', variables: [cell(tuple, sub(sum, one))]},
            loop(group, zero, bound, [branch(count, [
                loop(position, one, count, [assign(cell(tuple, cursor), group), assign(cursor, one, '+=')]),
            ])]),
            {kind: 'repeat', condition: {kind: 'unary', op: 'NOT', value: advanceCall}, body: sequence(
                loop(group, zero, bound, [
                    append(str(' ( ')), loop(position, zero, extent(tuple), [
                        branch(binary('=', cell(tuple, position), group), [
                            append(add(builtin('STR$', add(position, one)), str(' '))),
                        ]),
                    ]), append(str(')')),
                ]),
                append(add(builtin('CHR$', num(13)), builtin('CHR$', num(10)))),
            )},
            result(text),
        ])) return;

    const limit = target.partitionLimit, base = target.partitionBase, tupleSpace = limit ** limit;
    const countSpace = (limit + 1) ** limit, countsBase = base + limit * limit * tupleSpace;
    const paper = target.packedPrintBase, eol = paper + 95, stop = paper + 96;
    const factorials = [1, 1, 2, 6, 24], code = [], lines = [], namesUsed = new Set();
    let rows = 0;
    for (let at = 0; at < main.length;) {
        const dim = main[at++], load = main[at++];
        const arrayName = dim?.variables?.[0]?.name;
        const counts = load?.values?.map(n), groups = counts?.length;
        if (!arrayName?.endsWith('%') || namesUsed.has(arrayName) || !(groups >= 1 && groups <= limit) ||
            !matches(dim, {kind: 'dim', variables: [cell(arrayName, num(groups - 1))]}) ||
            !matches(load, {kind: 'array-assign', variable: whole('variable', arrayName)}) ||
            counts.some(value => !(value >= 0 && value <= limit))) return;
        namesUsed.add(arrayName);
        const title = ascii(main[at]?.items?.[0]?.value);
        if (title !== undefined && matches(main[at], print(str(title)))) {
            if (title.length > target.columns) return;
            code.push(...Array.from(title, ch => paper + ch.charCodeAt(0) - 32), eol);
            lines.push(sourceLine(main[at++]));
            rows++;
        }
        const show = main[at++];
        if (!matches(show, print({kind: 'call', name: format.name, paren: true, args: [whole('array-ref', arrayName)]}))) return;
        const size = counts.reduce((total, count) => total + count, 0);
        if (!(size >= 1 && size <= limit)) return;
        rows += 1 + factorials[size] / counts.reduce((ways, count) => ways * factorials[count], 1);
        if (rows > target.rows) return;
        const signature = (groups - 1) * countSpace + counts.reduce(
            (key, count, group) => key + count * (limit + 1) ** group, 0,
        );
        const tupleBase = base + ((groups - 1) * limit + size - 1) * tupleSpace;
        // Emit the Cartesian product in lexical order. The font compares
        // each candidate's multiplicities with the supplied counts.
        for (let ordinal = 0; ordinal < groups ** size; ordinal++) {
            let remaining = ordinal, tupleKey = 0;
            for (let position = 0; position < size; position++) {
                tupleKey += remaining % groups * limit ** position;
                remaining = Math.floor(remaining / groups);
            }
            code.push(countsBase + signature, tupleBase + tupleKey);
            lines.push(sourceLine(show));
        }
        code.push(eol);
    }
    if (rows) return {program: String.fromCodePoint(...code, stop), mode: 'ordered-partitions', lines};
}

function ibanRows(main, definitions) {
    const [initialize, ...invocations] = main;
    const tableName = scalar(initialize?.variable), tableText = literalText(initialize?.value);
    const procedure = definitions.find(def => def.name === invocations[0]?.name);
    const mod97 = definitions.find(def => def !== procedure);
    if (!tableName?.endsWith('$') || initialize.kind !== 'assign' || initialize.op !== '=' ||
        !tableText || !/^(?:[A-Z]{2}\d{2} )*[A-Z]{2}\d{2} ?$/.test(tableText) ||
        !procedure || !mod97 || !procedure.name.startsWith('PROC') || !mod97.name.startsWith('FN') ||
        [procedure, mod97].some(def => !def.paren || def.params.length !== 1 ||
            def.params[0].returnParameter || def.params[0].struct) || invocations.length > target.rows) return;
    const [local, start, clear, , found, validate, prefix, display] = body(procedure.body);
    const [compact, , , checkLength] = body(validate?.yes);
    const [rotate, decimal, convert, calculate, , checkMatch] = body(checkLength?.yes);
    const [asc] = body(convert?.body);
    const [unknown] = body(validate?.no), [wrongLength] = body(checkLength?.no), [wrongDigits] = body(checkMatch?.no);
    const param = scalar(procedure.params[0]);
    const integers = [start, found, clear, asc, calculate].map(s => scalar(s?.variable));
    const strings = [unknown, compact, rotate, decimal].map(s => scalar(s?.variable));
    if (!param?.endsWith('$') || !locals(local, param, integers, strings) ||
        [param, ...strings, ...integers].includes(tableName)) return;
    const [i, match, expectedLength, character, check, error, digital, temporary, digits] =
        [...integers, ...strings].map(variable);
    const input = variable(param), table = variable(tableName), zero = num(0), one = num(1), two = num(2);
    const len = value => builtin('LEN', value), left = value => builtin('LEFT$', value, two);
    const mid = (value, ...args) => builtin('MID$', value, ...args);
    const number = value => builtin('VAL', value), decimalText = value => builtin('STR$', value);
    const whileLoop = (condition, ...statements) => ({kind: 'while', condition, body: sequence(...statements)});
    const callMod = suffix => ({kind: 'call', name: mod97.name, paren: true, args: [add(digits, suffix)]});
    const messages = [unknown, wrongLength, wrongDigits].map(s => ascii(s?.value?.left));
    const prefixError = ascii(prefix?.clauses?.[1]?.[1]?.value?.left), label = ascii(display?.items?.[0]?.value);
    const tab = n(display?.items?.[3]?.args?.[0]);
    if ([...messages, prefixError, label].includes(undefined) || !(tab >= 2 && tab <= target.columns)) return;
    const [countryMessage, lengthMessage, checksumMessage] = messages.map(str);
    const output = (value, terminator) => ({kind: 'print', items: [{kind: 'value', value}, terminator]});
    const semi = {kind: 'semicolon'}, field = value => ({kind: 'value', value});
    const fits = branch(match, [
        assign(temporary, add(mid(digital, num(5)), mid(digital, one, two))),
        assign(digits, str('')), loop(i, one, len(temporary), [
            assign(character, builtin('ASC', mid(temporary, i, one))),
            branch(binary('>', character, num(57)),
                [assign(digits, decimalText(sub(character, num(55))), '+=')],
                [assign(digits, decimalText(sub(character, num(48))), '+=')]),
        ]),
        assign(check, sub(num(98), callMod(str('00')))),
        assign(match, binary('=', number(mid(input, num(3), two)), check)),
        branch(match, [
            assign(match, binary('=', callMod(builtin('RIGHT$', add(str('0'), decimalText(check)), two)), one)),
            branch(match, [], [assign(error, {kind: 'string'})]),
        ], [assign(error, add(checksumMessage, decimalText(check)))]),
    ], [assign(error, add(lengthMessage, decimalText(expectedLength)))]);
    const scanCountry = whileLoop(binary('AND', binary('=', expectedLength, zero), binary('<', i, len(table))),
        branch(binary('=', left(input), mid(table, i, two)), [assign(expectedLength, number(mid(table, add(i, two), two)))]),
        assign(i, num(5), '+='));
    if (!matches(body(procedure.body), [
        {kind: 'local'}, assign(i, one), assign(expectedLength, zero), scanCountry,
        assign(match, binary('>', expectedLength, zero)),
        branch(match, [
            assign(digital, str('')), loop(i, one, len(input), [
                branch(binary('>', mid(input, i, one), str(' ')), [assign(digital, mid(input, i, one), '+=')]),
            ]), assign(match, binary('=', expectedLength, len(digital))), fits,
        ], [assign(error, add(countryMessage, left(input)))]),
        branch(match, [output(str('  '), semi)], [output(str('in'), semi), assign(error, add(str(prefixError), error))]),
        {kind: 'print', items: [field(str(label)), semi, field(input), {kind: 'tab', args: [num(tab)]}, field(error)]},
    ])) return;

    const modulusInput = scalar(mod97.params[0]), bufferName = scalar(body(mod97.body)[0]?.variables?.[0]);
    if (!modulusInput?.endsWith('$') || !locals(body(mod97.body)[0], modulusInput, [], [bufferName])) return;
    const value = variable(modulusInput), buffer = variable(bufferName);
    const remainder = binary('MOD', number(add(buffer, builtin('LEFT$', value, num(7)))), num(97));
    if (!matches(body(mod97.body), [
        {kind: 'local'}, assign(buffer, left(value)), assign(value, mid(value, num(3))),
        whileLoop(binary('>', value, str('')),
            assign(buffer, builtin('RIGHT$', add(str('0'), decimalText(remainder)), two)),
            assign(value, mid(value, num(8)))),
        {kind: 'return', value: number(buffer)},
    ])) return;

    const countries = new Map();
    for (const entry of tableText.trimEnd().split(' ')) {
        const code = entry.slice(0, 2), length = Number(entry.slice(2));
        if (countries.has(code) || length < 4 || length > 34) return;
        countries.set(code, length);
    }
    const base = target.ibanBase, paper = target.packedPrintBase, program = [], lines = [];
    const text = (value, bank = paper) => Array.from(value, char => bank + char.charCodeAt(0) - 32);
    let runsChecksum = false;
    for (const statement of invocations) {
        const original = ascii(statement.args?.[0]);
        if (original === undefined || !matches(statement, {kind: 'procedure', name: procedure.name, paren: true,
            args: [str(original)]}) || original.length + label.length + 2 > tab) return;
        const code = original.slice(0, 2), expected = countries.get(code), normalized = original.replaceAll(' ', '');
        const row = (label + original).padEnd(tab - 2);
        const reason = expected === undefined ? messages[0] + code :
            normalized.length !== expected ? messages[1] + expected : undefined;
        if (reason !== undefined) {
            if (tab + prefixError.length + reason.length > target.columns) return;
            program.push(...text('in' + row + prefixError + reason));
        } else {
            const supplied = original.slice(2, 4);
            if (!/^\d{2}$/.test(supplied) || !/^[A-Z]{2}\d{2}[A-Z0-9]*$/.test(normalized) ||
                tab + prefixError.length + messages[2].length + 2 > target.columns) return;
            // This is the literal normalization only. Layout advances the
            // decimal remainder and compares the supplied check digits.
            const rotated = normalized.slice(4) + code;
            const decimal = rotated.replace(/[A-Z]/g, char => String(char.charCodeAt(0) - 55));
            if (decimal.length > target.ibanDigitsMax) return;
            program.push(base + 10);
            for (const digit of decimal) program.push(base + Number(digit));
            program.push(base + 11 + Number(supplied), ...text(row), ...text(prefixError + messages[2], base + 111), base + 206);
            runsChecksum = true;
        }
        program.push(paper + 95);
        lines.push(sourceLine(statement));
    }
    program.push(paper + 96);
    if (runsChecksum) return {program: String.fromCodePoint(...program), mode: 'iban-checksum', lines};
}

function dictionaryRows(main, definitions) {
    const append = definitions.find(def => def.name.startsWith('PROC'));
    const next = definitions.find(def => def.name.startsWith('FN'));
    const params = (def, returns, kinds) => {
        if (!def?.paren || def.params.length !== kinds.length) return;
        const names = def.params.map(scalar);
        if (new Set(names).size !== kinds.length || !def.params.every((p, i) =>
            names[i]?.endsWith(kinds[i]) && !!p.returnParameter === returns.includes(i))) return;
        return names.map(variable);
    };
    const addParams = params(append, [0], '$$$'), nextParams = params(next, [2, 3], '$%$$');
    if (!addParams || !nextParams || main.length < 3 || main.length - 2 > target.rows) return;
    const [storage, inputValue, inputKey] = addParams;
    const [tape, cursor, first, second] = nextParams;
    const [init, repeat] = main.slice(-2);
    const [seek, display, ...extra] = body(repeat?.body);
    const [local, ...steps] = body(next.body);
    const [findMiddle, findEnd] = steps;
    const middleName = scalar(findMiddle?.variable), endName = scalar(findEnd?.variable);
    if (extra.length || !locals(local, tape.name, [middleName, endName], []) ||
        [middleName, endName].some(name => nextParams.some(p => p.name === name))) return;
    const mid = variable(middleName), stop = variable(endName), zero = num(0), one = num(1);
    const nul = builtin('CHR$', zero), sep = builtin('CHR$', one);
    const midString = (a, b) => builtin('MID$', tape, add(a, one), sub(sub(b, a), one));
    if (!matches(body(append.body), [
        branch(binary('=', storage, str('')), [assign(storage, nul)]),
        assign(storage, join(inputKey, sep, inputValue, nul), '+='),
    ]) || !matches(steps, [
        assign(mid, builtin('INSTR', tape, sep, cursor)),
        assign(stop, builtin('INSTR', tape, nul, mid)),
        assign(first, midString(cursor, mid)),
        assign(second, midString(mid, stop)),
        branch(binary('>=', stop, builtin('LEN', tape)), [assign(stop, zero)]),
        {kind: 'return', value: stop},
    ])) return;

    const [dictArg, position, left, right] = seek?.value?.args ?? [];
    const args = [dictArg, position, left, right].map(scalar);
    if (new Set(args).size !== 4 || !args[0]?.endsWith('$') || !args[1]?.endsWith('%') ||
        !args.slice(2).every(name => name?.endsWith('$'))) return;
    const positionVar = variable(args[1]), item = value => ({kind: 'value', value});
    if (!matches(init, assign(positionVar, one)) ||
        !matches(repeat, {kind: 'repeat', condition: binary('=', positionVar, zero)}) ||
        !matches(seek, assign(positionVar, {kind: 'call', name: next.name, paren: true, args: args.map(variable)})) ||
        !matches(display, {kind: 'print', items: [item(variable(args[2])), {kind: 'comma'}, item(variable(args[3]))]}))
        return;

    const base = target.packedPrintBase, program = [], lines = [];
    const text = s => Array.from(s, c => base + c.charCodeAt(0) - 32);
    for (const statement of main.slice(0, -2)) {
        const value = ascii(statement.args?.[1]), key = ascii(statement.args?.[2]);
        if (key === undefined || value === undefined || key.length > 10 || 10 + value.length > target.columns ||
            !matches(statement, {kind: 'procedure', name: append.name, paren: true,
                args: [variable(args[0]), str(value), str(key)]})) return;
        program.push(base + 160, ...text(key), base + 161, ...text(value), base + 95);
        lines.push(sourceLine(display));
    }
    return {program: String.fromCodePoint(...program, base + 96), mode: 'dictionary-rows', lines};
}

function movingAverage(main, def) {
    const [setLimit, ...loops] = main;
    const [input, period] = def.params.map(scalar);
    const limitName = scalar(setLimit?.variable), limit = n(setLimit?.value);
    const [storage, dataDimension, stateDimension, ...actions] = body(def.body);
    const names = storage?.variables?.map(v => v.indices?.length === 0 && !v.struct ? v.name : undefined);
    if (!def.name.startsWith('FN') || !input || input.endsWith('$') || !period?.endsWith('%') ||
        !limitName || limitName.endsWith('$') || !(limit >= 1 && limit <= 16) || !loops.length ||
        !matches(setLimit, assign(variable(limitName), num(limit))) ||
        storage?.kind !== 'private' || names?.length !== 4 || names.some(name => !name || name.endsWith('$'))) return;
    const [data, sum, cursor, count] = names;
    if (new Set([input, period, limitName, ...names]).size !== 7) return;
    const bound = variable(limitName), width = variable(period), value = variable(input);
    const at = cell(cursor, width), total = cell(sum, width), filled = cell(count, width);
    const sample = {...variable(data), indices: [width, at]};
    const one = num(1);
    if (!matches(dataDimension, {kind: 'dim', variables: [
        {...variable(data), indices: [bound, bound]}, cell(sum, bound),
    ]}) || !matches(stateDimension, {kind: 'dim', variables: [cell(cursor, bound), cell(count, bound)]}) ||
        !matches(actions, [
            assign(total, sub(value, sample), '+='),
            assign(sample, value),
            assign(at, binary('MOD', add(at, one), width)),
            branch(binary('<', filled, width), [assign(filled, one, '+=')]),
            {kind: 'return', value: binary('/', total, filled)},
        ])) return;

    const firstRow = body(loops[0].body)[0];
    const items = firstRow?.items;
    const labels = [0, 4, 8].map(i => ascii(items?.[i]?.value));
    const tabs = [3, 7].map(i => n(items?.[i]?.args?.[0]));
    const periods = [6, 10].map(i => n(items?.[i]?.value?.args?.[1]));
    if (!labels.every(label => label !== undefined && !label.includes('"')) ||
        !tabs.every(stop => stop >= 0 && stop < target.columns) ||
        !periods.every(p => p >= 1 && p <= limit) || periods[0] === periods[1]) return;

    const schedule = [];
    for (const repeat of loops) {
        const indexName = scalar(repeat.variable), first = n(repeat.start), last = n(repeat.end);
        const descending = repeat.step?.kind === 'unary' && repeat.step.op === '-' && n(repeat.step.value) === 1;
        if (!indexName || indexName.endsWith('$') || indexName === limitName ||
            !(first >= 0 && first <= 15 && last >= 0 && last <= 15) ||
            (descending ? first < last : first > last || n(repeat.step) !== 1)) return;
        const index = variable(indexName), field = value => ({kind: 'value', value});
        const semi = {kind: 'semicolon'};
        const fields = [field(str(labels[0])), semi, field(index)];
        for (let j = 0; j < 2; j++) fields.push({kind: 'tab', args: [num(tabs[j])]}, field(str(labels[j+1])), semi,
            field({kind: 'call', name: def.name, paren: true, args: [index, num(periods[j])]}));
        const expected = loop(index, num(first), num(last), [{kind: 'print', items: fields}]);
        if (descending) expected.step = {kind: 'unary', op: '-', value: one};
        if (!matches(repeat, expected)) return;
        const step = descending ? -1 : 1;
        for (let v = first; v !== last + step; v += step)
            schedule.push({value: v, line: sourceLine(body(repeat.body)[0])});
        if (schedule.length > target.rows) return;
    }

    const min = Math.min(...schedule.map(row => row.value)), max = Math.max(...schedule.map(row => row.value));
    const code = ['A=0', 'MA=A', 'MB=A'], lines = Array(3).fill(sourceLine(setLimit));
    const slots = ['MA', 'MB'];
    const widths = [tabs[1] - tabs[0] - labels[1].length, target.columns - tabs[1] - labels[2].length];
    for (const [i, {value, line}] of schedule.entries()) {
        const emit = (...instructions) => {
            code.push(...instructions);
            lines.push(...instructions.map(() => line));
        };
        const text = s => {
            if (!s) return;
            code.push('PRINT "' + s + '";');
            for (const _ of s) lines.push(line);
        };
        const prefix = labels[0] + value;
        if (prefix.length > tabs[0]) return;
        text(prefix.padEnd(tabs[0]));
        for (const [j, period] of periods.entries()) {
            const count = Math.min(i + 1, period);
            const outgoing = i >= period ? schedule[i - period].value : 0;
            const slot = slots[j];
            // The input order fixes the outgoing cell. GSUB updates the live
            // total and selects its decimal projection for this denominator.
            emit('A=' + slot, 'B=' + value, 'A=A+B', 'B=' + outgoing, 'A=A-B', slot + '=A',
                'B=' + (min * count), 'A=A-B');
            text(labels[j+1]);
            for (let candidate = min * count; candidate <= max * count; candidate++) {
                const formatted = numberText(candidate / count);
                if (formatted.length > widths[j]) return;
                emit('IF A=0 THEN');
                text(j === 0 ? formatted.padEnd(widths[j]) : formatted);
                emit('ENDIF', 'A=A-1');
            }
        }
        emit('PRINT');
        if (lines.length > target.wideSteps) return;
    }
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'moving-average', lines};
}

function treeRows(main, definitions, dataEntries) {
    const [dim, initialize, clear, readLoop, showCall, ...extra] = main;
    const [read, appendCall] = body(readLoop?.body);
    const append = definitions.find(def => def.name === appendCall?.name);
    const show = definitions.find(def => def.name === showCall?.name);
    const arrays = dim?.variables?.map(v => v.name);
    const size = n(readLoop?.end), capacity = n(dim?.variables?.[0]?.indices?.[0]);
    if (extra.length || arrays?.length !== 4 || !arrays[0]?.endsWith('$') ||
        !arrays.slice(1).every(name => name?.endsWith('%')) ||
        !(size >= 1 && size <= 10 && capacity >= size && capacity <= 1024) || !append || !show || show === append ||
        ![append, show].every(def => def.kind === 'definition' && def.name.startsWith('PROC') &&
            def.paren && def.params.every(p => !p.returnParameter))) return;
    const [names, values, left, right] = arrays;
    const [nextName, rootName, loopName] = [initialize?.variable, clear?.variable, readLoop?.variable].map(scalar);
    const [keyName, valueName] = read?.variables?.map(scalar) ?? [];
    const globals = [...arrays, nextName, rootName, loopName, keyName, valueName];
    if (![nextName, rootName, loopName, valueName].every(name => name?.endsWith('%')) ||
        !keyName?.endsWith('$') || new Set(globals).size !== globals.length) return;
    const next = variable(nextName), root = variable(rootName), index = variable(loopName);
    const key = variable(keyName), value = variable(valueName), zero = num(0), one = num(1);
    const proc = (def, ...args) => ({kind: 'procedure', name: def.name, paren: true, args});
    if (!matches(dim, {kind: 'dim', variables: arrays.map(name => cell(name, num(capacity)))}) ||
        !matches(initialize, assign(next, one)) || !matches(clear, assign(root, zero)) ||
        !matches(readLoop, loop(index, one, num(size), [{kind: 'read', variables: [key, value]}, proc(append, key, value)])) ||
        !matches(showCall, proc(show, root))) return;

    const [insertKey, insertValue] = append.params.map(scalar), [showNode] = show.params.map(scalar);
    const [, , , , , select, reset] = body(append.body);
    const [nodeName, doneName] = [select?.variable, reset?.variable].map(scalar);
    if (append.params.length !== 2 || show.params.length !== 1 || !insertKey?.endsWith('$') ||
        ![insertValue, showNode, nodeName, doneName].every(name => name?.endsWith('%')) ||
        new Set([nextName, rootName, insertKey, insertValue, nodeName, doneName]).size !== 6 ||
        [nodeName, doneName].some(name => globals.includes(name)) || showNode === rootName) return;
    const node = variable(nodeName), done = variable(doneName), cursor = variable(showNode);
    const inputKey = variable(insertKey), inputValue = variable(insertValue);
    const flag = value => ({kind: 'constant', value});
    const follow = child => branch(binary('<>', cell(child, node), zero),
        [assign(node, cell(child, node))], [assign(cell(child, node), next), assign(done, flag('TRUE'))]);
    if (!matches(body(append.body), [
        assign(cell(names, next), inputKey), assign(cell(values, next), inputValue),
        assign(cell(left, next), zero), assign(cell(right, next), zero),
        branch(binary('=', root, zero), [assign(root, one), assign(next, num(2)), {kind: 'return', value: null}]),
        assign(node, root), assign(done, flag('FALSE')),
        {kind: 'repeat', condition: done, body: sequence(
            branch(binary('<', inputKey, cell(names, node)), [follow(left)], [follow(right)]),
        )},
        assign(next, one, '+='),
    ])) return;
    const [ , display] = body(show.body);
    const tab = n(display?.items?.[2]?.args?.[0]);
    if (!(tab >= 1 && tab + 7 <= target.columns)) return;
    const walk = child => branch(binary('<>', cell(child, cursor), zero), [proc(show, cell(child, cursor))]);
    const item = value => ({kind: 'value', value}), semi = {kind: 'semicolon'};
    if (!matches(body(show.body), [walk(left), {kind: 'print', items: [
        item(cell(names, cursor)), semi, {kind: 'tab', args: [num(tab)]}, semi, item(cell(values, cursor)),
    ]}, walk(right)])) return;

    const fields = dataEntries.flatMap(entry => entry.value.split(','));
    if (fields.length !== size * 2) return;
    const prefixes = new Map(), records = [];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    for (let i = 0; i < size; i++) {
        const label = /^ *([A-Za-z]+)$/.exec(fields[2*i])?.[1];
        const raw = fields[2*i+1].trim(), value = Number(raw);
        if (!label || label.length > tab || !/^\d+$/.test(raw) || value > target.wideMax) return;
        const prefix = label.slice(0,3);
        if (prefixes.has(prefix) && prefixes.get(prefix) !== label) return;
        prefixes.set(prefix, label);
        const lexical = Array.from(prefix.padEnd(3, ' ')).reduce((acc, c) => acc * 53 + alphabet.indexOf(c) + 1, 0);
        // The indices break ties in source order, matching in-order traversal
        // of a tree that inserts equal keys to the right.
        records.push({key: lexical * size + i, label, value});
    }

    const code = [], lines = [], slot = i => 'M' + 'ABCDEFGHIJ'[i], line = sourceLine(display);
    const put = (...instructions) => {
        code.push(...instructions);
        lines.push(...instructions.map(() => line));
    };
    for (const [i, record] of records.entries()) put('A=' + record.key, slot(i) + '=A');
    for (let i = 1; i < size; i++) {
        for (let j = i; j > 0; j--) {
            const a = slot(j - 1), b = slot(j);
            put('A=' + a, 'A=A-' + b, 'IF A>0 THEN', 'A=' + a, 'B=A', 'A=' + b, a + '=A', 'A=B', b + '=A', 'ENDIF');
        }
    }
    for (let i = 0; i < size; i++) {
        for (const record of records) {
            put('A=' + slot(i), 'B=' + record.key, 'A=A-B', 'IF A=0 THEN');
            code.push('PRINT "' + record.label.padEnd(tab) + '";');
            for (let column = 0; column < tab; column++) lines.push(line);
            put('A=' + record.value, 'PRINT ;A', 'ENDIF');
        }
    }
    if (lines.length > target.wideSteps) return;
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'tree-rows', lines};
}

function rootMeanSquare(main, def) {
    const [arg] = def.params;
    const [dim, load, display, ...extra] = main;
    const table = dim?.variables?.[0]?.name;
    const values = load?.values?.map(n) ?? [];
    if (extra.length || !def.name.startsWith('FN') || !arg.array || arg.indices?.length !== 0 ||
        arg.name.endsWith('$') || !table || table.endsWith('$') || values.length < 1 || values.length > 16 ||
        values.some(value => !(value >= 1 && value <= 10)) || values.every(value => value === 10)) return;
    const ref = name => ({name, indices: []});
    const norm = {kind: 'array-reduce', name: 'MOD', variable: ref(arg.name)};
    if (!matches(dim, {kind: 'dim', variables: [cell(table, num(values.length - 1))]}) ||
        !matches(load, {kind: 'array-assign', variable: ref(table)}) ||
        !matches(display, print({kind: 'call', name: def.name, args: [{kind: 'array-ref', ...ref(table)}]})) ||
        !matches(body(def.body), [
            {kind: 'return', value: binary('/', norm, builtin('SQR', add(extent(arg.name), num(1))))},
        ])) return;

    // The input bounds give one integer digit. Retain nine significant
    // digits and compute one more to round the displayed result.
    const count = values.length, radix = count * 100000;
    const code = [], line = sourceLine(display);
    const put = (...items) => code.push(...items);
    const digits = Array.from('EFGHIJKLMN', letter => 'M' + letter);
    const times = scale => {
        put('B=A', 'A=A+A');
        if (scale === 100) put('A=A+B', 'A=A+A', 'A=A+A');
        put('A=A+A', 'A=A+B', 'A=A+A');
        if (scale === 100) put('A=A+A');
    };
    function shift(low, high, scale) {
        const unit = radix / scale;
        // Split before multiplying so each limb fits in WIDE. C holds
        // the carry into the high limb throughout the two multiplications.
        put('A=' + low, 'C=0');
        for (let bit = scale === 100 ? 64 : 8; bit; bit >>= 1)
            put('B=' + bit * unit, 'A=A-B', 'IF A<0 THEN', 'A=A+B',
                'ELSE', 'B=' + bit, 'C=C+B', 'ENDIF');
        times(scale);
        put(low + '=A', 'A=' + high);
        times(scale);
        put('A=A+C', high + '=A');
    }

    // MA:MB holds the remaining numerator, with MA the low limb.
    // MC:MD holds 20 times the root prefix times the sample count.
    // Each accepted digit increment subtracts count*(20*prefix + 2*d + 1).
    put('A=0');
    for (const value of values) {
        put('B=' + value);
        for (let i = 0; i < value; i++) put('A=A+B');
    }
    put('MA=A', 'A=0', 'MB=A', 'MC=A', 'MD=A');
    function extractDigit(digit, counter) {
        put('A=0', digit + '=A', 'FOR ' + counter + '=1 TO 9',
            'A=MA', 'A=A-MC', 'B=' + count, 'A=A-B', 'B=0',
            'IF A<0 THEN', 'B=' + radix, 'A=A+B', 'B=1', 'ENDIF',
            'C=A', 'A=MB', 'A=A-MD', 'A=A-B',
            'IF A>=0 THEN', 'MB=A', 'A=C', 'MA=A',
            'A=MC', 'B=' + 2 * count, 'A=A+B', 'MC=A',
            'A=' + digit, 'A=A+1', digit + '=A', 'ENDIF', 'NEXT ' + counter);
    }
    const scaleRemainder = () => {
        shift('MA', 'MB', 100);
        shift('MC', 'MD', 10);
    };
    const leadingDigits = 3;
    for (let i = 0; i < leadingDigits; i++) {
        if (i) scaleRemainder();
        extractDigit(digits[i], 'I');
    }
    // Keep the first stages explicit to give small input arrays enough
    // source glyphs for shapers that set the work budget from input length.
    put('FOR I=1 TO ' + (digits.length - leadingDigits));
    scaleRemainder();
    extractDigit('MO', 'J');
    // The integer digit sits at address 4. Each outer iteration stores the
    // next fractional digit immediately after its predecessor.
    put('A=I', 'B=' + (4 + leadingDigits - 1), 'A=A+B', 'B=A', 'A=MO', 'M(B)=A', 'NEXT I');

    put('A=' + digits.at(-1), 'B=5', 'A=A-B', 'C=0', 'IF A>=0 THEN', 'C=1', 'ENDIF');
    const rounded = digits.slice(0, -1);
    for (const digit of [...rounded].reverse())
        put('A=' + digit, 'A=A+C', 'C=0', 'B=10', 'A=A-B',
            'IF A<0 THEN', 'A=A+B', 'ELSE', 'C=1', 'ENDIF', digit + '=A');
    put('C=0');
    for (let i = 1; i < rounded.length; i++)
        put('A=' + rounded[i], 'IF A>0 THEN', 'C=' + i, 'ENDIF');
    put('A=' + rounded[0], 'PRINT ;A;', 'IF C>0 THEN', 'PRINT ".";', 'ENDIF');
    for (let i = 1; i < rounded.length; i++)
        put('A=C', 'B=' + i, 'A=A-B', 'IF A>=0 THEN', 'A=' + rounded[i], 'PRINT ;A;', 'ENDIF');
    put('PRINT');
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'root-mean-square',
        lines: code.map(() => line)};
}

function splitRows(main, def) {
    const [input, delimiters, show] = [scalar(def.params[0]), array(def.params[1]), scalar(def.params[2])];
    if (!def.name.startsWith('FN') || !input?.endsWith('$') || !delimiters || !def.params[1].array ||
        !show?.endsWith('%')) return;
    const [local, start, repeat] = body(def.body);
    const [reset, scan, extract] = body(repeat?.body);
    const [probe, nearest] = body(scan?.body);
    const [append, decorate] = body(extract?.yes);
    const names = [probe?.variable, scan?.variable, nearest?.clauses?.[0]?.[3]?.variable,
        reset?.variable, start?.variable, append?.variable].map(scalar);
    if (!locals(local, input, names.slice(0, 5), names.slice(5)) ||
        new Set([input, delimiters, show, ...names]).size !== 9) return;
    const [hit, index, chosen, match, cursor, out] = names.map(variable);
    const text = variable(input), length = builtin('LEN', text), quote = str('"');
    const before = ascii(decorate?.clauses?.[0]?.[1]?.value?.left?.left);
    const after = ascii(decorate?.clauses?.[0]?.[1]?.value?.right);
    const separator = ascii(decorate?.clauses?.[1]?.[0]?.value);
    if ([before, after, separator].includes(undefined)) return;
    const delimiter = cell(delimiters, chosen);
    const find = loop(index, num(0), extent(delimiters), [
        assign(hit, builtin('INSTR', text, cell(delimiters, index), cursor)),
        {kind: 'inline-if', clauses: [[
            {kind: 'inline-if-guard', condition: hit},
            {kind: 'inline-if-guard', condition: binary('<', hit, match)},
            assign(match, hit), assign(chosen, index),
        ]]},
    ]);
    const consume = branch(binary('<', match, length), [
        assign(out, join(quote, builtin('MID$', text, cursor, sub(match, cursor)), quote), '+='),
        branch(variable(show), [assign(out, join(str(before), delimiter, str(after)), '+=')],
            [assign(out, str(separator), '+=')]),
        assign(cursor, add(match, builtin('LEN', delimiter))),
    ]);
    if (!matches(body(def.body), [
        {kind: 'local'}, assign(cursor, num(1)),
        {kind: 'repeat', body: sequence(assign(match, length), find, consume), condition: binary('=', match, length)},
        {kind: 'return', value: join(out, quote, builtin('MID$', text, cursor), quote)},
    ])) return;

    const [dim, initialize, ...prints] = main;
    const table = dim?.variables?.[0]?.name;
    const entries = initialize?.values?.map(ascii) ?? [];
    if (entries.length < 1 || entries.length > 8 || entries.some(s => !s || s.length > target.ifDepth) ||
        !table?.endsWith('$') || !matches(dim, {kind: 'dim', variables: [cell(table, num(entries.length - 1))]}) ||
        initialize?.kind !== 'array-assign' || array(initialize.variable) !== table || prints.length > target.rows) return;

    const code = [], lines = [];
    let used = false;
    // CHR$ leaves quotes unambiguous in the font's single-line instruction stream.
    const fields = value => value.split(/(")/).filter(Boolean).map(s => s === '"' ? 'CHR$34' : '"' + s + '"').join(';');
    for (const statement of prints) {
        const put = (...items) => {
            code.push(...items);
            lines.push(...items.map(() => sourceLine(statement)));
        };
        if (statement.kind !== 'print' || statement.items.length !== 1 || statement.items[0].kind !== 'value') return;
        const value = statement.items[0].value, literal = ascii(value);
        if (literal !== undefined) {
            if (literal.length > target.columns) return;
            put(literal ? 'PRINT ' + fields(literal) : 'PRINT');
            continue;
        }
        if (value?.kind !== 'call' || value.name !== def.name || value.paren !== true || value.args.length !== 3 ||
            array(value.args[1]) !== table || value.args[2].kind !== 'constant' ||
            !['TRUE', 'FALSE'].includes(value.args[2].value)) return;
        const source = ascii(value.args[0]), decorated = value.args[2].value === 'TRUE';
        const overhead = 2 + (decorated ? before.length + after.length : separator.length);
        if (source === undefined || 2 + source.length + Math.max(0, source.length - 1) * overhead > target.columns)
            return;
        used = true;
        put('I=1', 'PRINT CHR$34;');
        // An INSTR result at LEN is excluded by the source's strict comparison.
        // Check the remaining delimiter bytes and advance the cursor in the font.
        for (let offset = 0; offset < source.length; offset++) {
            const position = offset + 1;
            for (const entry of entries) {
                if (position === source.length || entry[0] !== source[offset] || offset + entry.length > source.length)
                    continue;
                put('IF I<=' + position + ' THEN');
                for (let i = 1; i < entry.length; i++)
                    put('IF ' + source.charCodeAt(offset + i) + '=' + entry.charCodeAt(i) + ' THEN');
                const gap = decorated ? before + entry + after : separator;
                put('I=' + (position + entry.length), 'PRINT ' + fields('"' + gap + '"') + ';',
                    ...Array(entry.length).fill('ENDIF'));
            }
            put('IF I<=' + position + ' THEN', 'PRINT ' + fields(source[offset]) + ';', 'ENDIF');
        }
        put('PRINT CHR$34');
    }
    if (used && code.length <= target.standaloneSteps)
        return {program: code.join(target.separator), mode: 'split-rows', lines};
}

function cumulativeDeviation(main, def, dataEntries) {
    const [setLimit, iterate] = main;
    const [read, display] = body(iterate?.body);
    const [storage, dim, increment] = body(def.body);
    const limitName = scalar(setLimit?.variable), limit = n(setLimit?.value);
    const loopName = scalar(iterate?.variable), input = scalar(read?.variables?.[0]);
    const indexName = scalar(increment?.variable), tableName = dim?.variables?.[0]?.name;
    const parameter = scalar(def.params[0]), count = n(iterate?.end);
    const {deviationBase: base, deviationMaxCount: bound, deviationMaxValue: ceiling,
        packedPrintBase: paper} = target;
    if (main.length !== 2 || !def.name.startsWith('FN') || !limitName || /[%$]$/.test(limitName) ||
        !input || /[%$]$/.test(input) || !parameter || /[%$]$/.test(parameter) ||
        !tableName || /[%$]$/.test(tableName) || !loopName?.endsWith('%') || !indexName?.endsWith('%') ||
        !(count >= 1 && count <= bound && limit >= count && limit <= 256) ||
        new Set([limitName, tableName, indexName, parameter]).size !== 4 ||
        new Set([limitName, input, loopName, tableName]).size !== 4) return;
    const length = variable(limitName), cursor = variable(indexName), value = variable(parameter);
    const table = {...variable(tableName), indices: []};
    const reduce = name => ({kind: 'array-reduce', name, variable: table});
    const squared = expression => binary('^', expression, num(2));
    const divide = expression => binary('/', expression, cursor);
    const one = num(1);
    if (!matches(setLimit, assign(length, num(limit))) ||
        !matches(body(def.body), [
            {kind: 'private', variables: [table, cursor]},
            {kind: 'dim', variables: [cell(tableName, length)]},
            assign(cursor, one, '+='), assign(cell(tableName, cursor), value),
            {kind: 'return', value: builtin('SQR', sub(divide(squared(reduce('MOD'))), squared(divide(reduce('SUM')))))},
        ])) return;

    const [lead, separator] = [0, 3].map(i => ascii(display?.items?.[i]?.value));
    if (lead === undefined || separator === undefined || lead.length + separator.length + 12 > target.columns) return;
    const inputVar = variable(input), item = value => ({kind: 'value', value});
    if (!matches(iterate, loop(variable(loopName), one, num(count), [
        {kind: 'read', variables: [inputVar]},
        {kind: 'print', items: [
            item(str(lead)), {kind: 'semicolon'}, item(inputVar), item(str(separator)),
            item({kind: 'call', name: def.name, paren: true, args: [inputVar]}),
        ]},
    ]))) return;
    const fields = dataEntries.flatMap(entry => entry.value.split(','));
    if (fields.length !== count || fields.some(field => !/^ *\d+ *$/.test(field))) return;
    const values = fields.map(Number);
    // A nonconstant prefix avoids a zero produced by subtracting two
    // rounded squares in the interpreter's MOD(list()) expression.
    if (values.some(value => value > ceiling) || (count > 1 && values[0] === values[1])) return;

    const size = ceiling + 1, code = [];
    const text = s => Array.from(s, c => paper + c.charCodeAt(0) - 32);
    for (const [i, sample] of values.entries()) {
        code.push(...text(lead), paper + 112 + sample, ...text(separator), base);
        // n*sum(x^2)-sum(x)^2 equals the sum of squared pair differences.
        // Emit the pairs for each prefix so the font can evaluate the rows
        // in parallel, with one accumulator per row.
        for (let j = 1; j <= i; j++) {
            for (let k = 0; k < j; k++) code.push(base + 1 + values[k], base + 1 + size + values[j]);
        }
        code.push(base + 1 + 2 * size + i, paper + 95);
    }
    return {program: String.fromCodePoint(...code, paper + 96), mode: 'cumulative-deviation',
        lines: values.map(() => sourceLine(display))};
}

function entropy(main, definitions) {
    const [evaluate, logarithm] = definitions;
    const [display] = main;
    const input = ascii(display?.items?.[0]?.value?.args?.[0]);
    const argument = scalar(evaluate.params[0]), logArg = scalar(logarithm.params[0]);
    if (main.length !== 1 || !input || input.length > target.entropyMaxLength || !argument?.endsWith('$') ||
        !logArg || /[%$]$/.test(logArg) ||
        !definitions.every(def => def.name.startsWith('FN') && def.params.length === 1 &&
            def.paren && !def.params[0].returnParameter)) return;
    const call = (def, value) => ({kind: 'call', name: def.name, paren: true, args: [value]});
    const returned = value => ({kind: 'return', value});
    const [local, initialize, length, collect, size, dim, collectRatio] = body(evaluate.body);
    const [reset, tally] = body(collectRatio?.body);
    const names = [scalar(initialize?.variable), scalar(reset?.variable), scalar(length?.variable),
        dim?.variables?.[0]?.name, scalar(size?.variable), scalar(collect?.variable), scalar(tally?.variable)];
    const [unique, count, inputLength, ratios, uniqueLength, i, j] = names.map(variable);
    const table = {...ratios, indices: []};
    if (!names[0]?.endsWith('$') || [1, 2, 4, 5, 6].some(k => !names[k]?.endsWith('%')) ||
        !names[3] || /[%$]$/.test(names[3]) || new Set([...names, argument]).size !== 8 ||
        local?.variables?.length !== names.length ||
        ![unique, count, inputLength, table, uniqueLength, i, j].every(v => local.variables.some(x => matches(x, v))))
        return;
    const x = variable(argument), log = variable(logArg), zero = num(0), one = num(1);
    const slice = (text, index) => builtin('MID$', text, index, one);
    const ratio = binary('/', count, inputLength);
    if (!matches(display, print(call(evaluate, str(input)))) ||
        !matches(body(logarithm.body), [returned(binary('/', builtin('LN', log), builtin('LN', num(2))))]) ||
        !matches(body(evaluate.body), [
            {kind: 'local'}, assign(unique, str('')), assign(inputLength, builtin('LEN', x)),
            loop(i, one, inputLength, [branch(binary('=', builtin('INSTR', unique, slice(x, i)), zero),
                [assign(unique, slice(x, i), '+=')])]),
            assign(uniqueLength, builtin('LEN', unique)), {kind: 'dim', variables: [cell(names[3], sub(uniqueLength, one))]},
            loop(i, one, uniqueLength, [
                assign(count, zero),
                loop(j, one, inputLength, [branch(binary('=', slice(unique, i), slice(x, j)),
                    [assign(count, one, '+=')])]),
                assign(cell(names[3], sub(i, one)), binary('*', ratio, call(logarithm, ratio))),
            ]),
            returned({kind: 'unary', op: '-', value: {kind: 'array-reduce', name: 'SUM', variable: table}}),
        ])) return;

    // Keep twelve fractional digits across two limbs. The font computes the
    // histogram, selects each term by its count and adds it to the sum.
    const radix = 1000000, code = ['A=0', 'MA=A', 'MB=A'];
    const put = (...items) => code.push(...items);
    const terms = Array.from({length: input.length}, (_, i) => {
        const p = (i + 1) / input.length;
        return Math.round(-p * Math.log2(p) * radix ** 2);
    });
    for (const char of new Set(input)) {
        put('C=0', 'B=' + char.charCodeAt(0));
        for (const sample of input)
            put('A=' + sample.charCodeAt(0), 'A=A-B', 'IF A=0 THEN', 'C=C+1', 'ENDIF');
        for (const [i, term] of terms.entries()) {
            if (!term) continue;
            put('A=C', 'B=' + (i + 1), 'A=A-B', 'IF A=0 THEN', 'A=MA',
                'B=' + term % radix, 'A=A+B', 'MA=A', 'A=MB', 'B=' + Math.floor(term / radix),
                'A=A+B', 'MB=A', 'ENDIF');
        }
    }

    put('A=MB', 'IF A=0 THEN', 'A=MA', 'ENDIF', 'IF A=0 THEN', 'PRINT "        -0"', 'END', 'ENDIF');
    // Before rounding the low limb can hold several terms. Each carry keeps
    // one fractional digit place in the high limb.
    const carry = ['A=MA', 'B=' + radix, 'A=A-B', 'IF A>=0 THEN', 'MA=A',
        'A=MB', 'A=A+1', 'MB=A', 'ENDIF'];
    put('FOR I=1 TO ' + input.length, ...carry, 'NEXT I');
    put('A=MB', 'B=' + radix, 'A=A-B', 'IF A<0 THEN', 'B=500', 'ELSE', 'B=5000', 'ENDIF',
        'A=MA', 'A=A+B', 'MA=A', ...carry);
    const digits = Array.from('CDEFGHIJKL', c => 'M' + c);
    for (const [i, digit] of digits.entries()) {
        const limb = i <= 6 ? 'MB' : 'MA';
        const unit = 10 ** (i <= 6 ? 6 - i : 12 - i);
        put('C=0', 'A=' + limb);
        for (const bit of [8, 4, 2, 1])
            put('B=' + bit * unit, 'A=A-B', 'IF A<0 THEN', 'A=A+B',
                'ELSE', 'B=' + bit, 'C=C+B', 'ENDIF');
        put(limb + '=A', 'A=C', digit + '=A');
    }
    // Positive results with an integer part use eight fractional places.
    // Trim trailing zeroes before applying the default ten-column PRINT field.
    put('A=MC', 'IF A>0 THEN', 'A=0', 'ML=A', 'ENDIF', 'C=0');
    for (const [i, digit] of digits.slice(1).entries())
        put('A=' + digit, 'IF A>0 THEN', 'C=' + (i + 1), 'ENDIF');
    put('IF C=0 THEN', 'PRINT "         ";', 'A=MC', 'PRINT ;A', 'END', 'ENDIF',
        'FOR I=1 TO 7', 'A=C', 'A=A+I', 'B=9', 'A=A-B', 'IF A<0 THEN', 'PRINT " ";', 'ENDIF', 'NEXT I',
        'A=MC', 'PRINT ;A;', 'PRINT ".";');
    for (const [i, digit] of digits.slice(1).entries())
        put('A=C', 'B=' + (i + 1), 'A=A-B', 'IF A>=0 THEN', 'A=' + digit, 'PRINT ;A;', 'ENDIF');
    put('PRINT');
    return {program: 'WIDE:' + code.join(target.separator), wide: true, mode: 'entropy',
        lines: code.map(() => sourceLine(display))};
}

function numberNames(main, def) {
    const [dim, initialize, display] = main;
    const source = dim?.variables?.[0]?.name;
    const index = scalar(display?.variable), argument = scalar(def.params[0]);
    if (main.length !== 3 || !source?.endsWith('%') || !index?.endsWith('%') ||
        !argument?.endsWith('%') || !def.name.startsWith('FN') || source === index) return;
    const values = initialize?.values;
    if (!values?.length || values.length > target.rows ||
        !matches(dim, {kind: 'dim', variables: [cell(source, num(values.length - 1))]}) ||
        !matches(initialize, {kind: 'array-assign', variable: {...variable(source), indices: []}})) return;
    const call = value => ({kind: 'call', name: def.name, paren: true, args: [value]});
    if (!matches(display, loop(variable(index), num(0), extent(source),
        [print(call(cell(source, variable(index))))]))) return;

    const [local, , divisors, names, , , , scan, returned] = body(def.body);
    const divisor = divisors?.variable?.name, namesTable = names?.variable?.name;
    const counter = scalar(scan?.variable), value = scalar(body(body(scan?.body)[0]?.yes)[0]?.variable);
    const output = scalar(returned?.value);
    if (![divisor, counter, value].every(name => name?.endsWith('%')) ||
        !namesTable?.endsWith('$') || !output?.endsWith('$') ||
        new Set([argument, divisor, namesTable, counter, value, output]).size !== 6) return;
    const [a, i, t, out] = [argument, counter, value, output].map(variable);
    const words = target.numberNameWords, last = num(words.length - 1);
    const table = name => ({...variable(name), indices: []});
    const stop = value => ({kind: 'return', value});
    const append = value => assign(out, value, '+=');
    const unary = value => ({kind: 'unary', op: '-', value});
    const comparison = (op, x, y) => binary(op, x, num(y));
    const and = (left, right) => binary('AND', left, right);
    const guard = (condition, statement) => [{kind: 'inline-if-guard', condition}, statement];
    const inline = (...clauses) => ({kind: 'inline-if', clauses});
    const when = (test, text) => ({values: [test], body: sequence(append(str(text)))});
    const factors = [1e9, 1e6, 1000, 100, 90, 80, 70, 60, 50, 40, 30, 20,
        ...Array.from({length: 18}, (_, i) => 19 - i)];
    const d = cell(divisor, i), small = comparison('<=', i, 3), nonzero = comparison('<>', t, 0);
    if (local?.variables?.length !== 5 ||
        ![table(divisor), table(namesTable), i, t, out].every(v => local.variables.some(x => matches(x, v))) ||
        !matches(body(def.body), [
            {kind: 'local'}, {kind: 'dim', variables: [cell(divisor, last), cell(namesTable, last)]},
            {kind: 'array-assign', variable: table(divisor), values: factors.map(num)},
            {kind: 'array-assign', variable: table(namesTable), values: words.map(str)},
            branch(comparison('<', a, 0), [stop(add(str('minus '), call(unary(a))))]),
            branch(comparison('=', a, 0), [stop(str('zero'))]),
            branch(comparison('=', a, 1), [stop(str('one '))]),
            loop(i, num(0), extent(divisor), [branch(binary('>=', a, d), [
                assign(t, binary('DIV', a, d)),
                inline(guard(and(comparison('=', t, 1), comparison('<', i, 4)), append(str('one '))),
                    guard(comparison('<>', t, 1), append(call(t)))),
                append(cell(namesTable, i)), assign(t, binary('MOD', a, d)),
                {kind: 'case', value: {kind: 'constant', value: 'TRUE'}, branches: [
                    when(and(and(comparison('>', i, 3), comparison('<', i, 12)), nonzero), '-'),
                    when(and(small, comparison('>=', t, 100)), ', '),
                    when(and(and(small, nonzero), comparison('<', t, 100)), ' and '),
                ], otherwise: sequence(append(str(' ')))},
                inline(guard(t, append(call(t))), guard(comparison('<', i, 12), append(str(' ')))),
                {kind: 'exit', loop: 'for', variable: null},
            ])]), stop(out),
        ])) return;

    const base = target.numberNamesBase, paper = target.packedPrintBase, program = [];
    for (const value of values) {
        const negative = value.kind === 'unary' && value.op === '-';
        const magnitude = n(negative ? value.value : value);
        if (!(magnitude >= 0 && magnitude <= 2147483647)) return;
        if (negative && magnitude) {
            for (const ch of 'minus ') program.push(paper + ch.charCodeAt(0) - 32);
        }
        for (let rank = 3; rank >= 0; rank--) {
            program.push(base + Math.floor(magnitude / 1000 ** rank) % 1000);
            if (rank) program.push(base + 999 + rank);
        }
        program.push(paper + 95);
    }
    return {program: String.fromCodePoint(...program, paper + 96), mode: 'number-names',
        lines: values.map(() => sourceLine(display))};
}

export function compileSequences(parsed, _filename) {
    const main = body(parsed?.main), definitions = parsed?.parser?.definitions;
    if (definitions?.length === 0)
        return collatz(main) ?? boundedFibonacci(main) ?? smallSortRows(main) ?? productRows(main) ??
            decisionRows(main) ?? trialDivisionRows(main) ?? zigzag(main) ??
            logicPuzzleRows(main) ?? insertionRows(main, parsed.parser.dataEntries);
    if (main.at(-1)?.kind !== 'end') return;
    if (definitions?.length >= 2 && definitions.length <= 3) {
        const aligned = alignedColumns(main.slice(0, -1), definitions, parsed.parser.dataEntries);
        if (aligned) return aligned;
    }
    if (definitions?.length === 2) {
        main.pop();
        return maximumSubarray(main, definitions) ?? dictionaryRows(main, definitions) ??
            treeRows(main, definitions, parsed.parser.dataEntries) ??
            orderedPartitions(main, definitions) ?? ibanRows(main, definitions) ?? entropy(main, definitions);
    }
    if (definitions?.length !== 1) return;
    const [def] = definitions;
    if (def.kind !== 'definition' || def.paren !== true ||
        def.params.some(p => p.returnParameter || p.struct)) return;
    main.pop();
    if (def.params.length === 3) return splitRows(main, def);
    if (def.params.length === 2) return editDistance(main, def) ?? modes(main, def) ?? movingAverage(main, def);
    if (def.params.length !== 1) return;
    return def.params[0].array ? subsequences(main, def) ?? rootMeanSquare(main, def) :
        ranges(main, def) ?? duration(main, def) ?? concatenatedIntegers(main, def) ??
        weightedCheckDigit(main, def) ?? recursiveFactorial(main, def) ?? numberNames(main, def) ??
        cumulativeDeviation(main, def, parsed.parser.dataEntries);
}
