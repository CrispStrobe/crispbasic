// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};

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

export function compileSequences(parsed, _filename) {
    const main = body(parsed?.main), definitions = parsed?.parser?.definitions;
    if (main.at(-1)?.kind !== 'end' || definitions?.length !== 1) return;
    const [def] = definitions;
    if (def.kind !== 'definition' || def.paren !== true || def.params.length !== 1 ||
        def.params.some(p => p.returnParameter || p.struct)) return;
    main.pop();
    return def.params[0].array ? subsequences(main, def) : ranges(main, def);
}
