// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {body, scalar, n, ascii, sourceLine, sequence, variable, num, str, binary, add, sub,
    cell, builtin, assign, loop, branch, print, matches} from './patterns.mjs';

const whole = name => ({kind: 'variable', name, indices: []});
const negate = value => ({kind: 'unary', op: '-', value});
const times = (a, b) => binary('*', a, b);
const returns = value => ({kind: 'return', value});
const realName = name => typeof name === 'string' && /^[A-Za-z_]\w*$/.test(name);
const entry = item => item?.kind === 'value' ? item.value : undefined;
const ref = value => value?.kind === 'array-ref' && value.indices?.length === 0 ? value.name : undefined;
const magnitude = name => ({kind: 'array-reduce', name: 'MOD', variable: whole(name)});
const arrayOp = (name, op, ...operations) =>
    ({kind: 'array-expression-assign', variable: whole(name), op, operations, values: [], commas: []});
const literal = node => node?.kind === 'unary' && node.op === '-' ? -n(node.value) : n(node);
const small = v => Number.isInteger(v) && Math.abs(v) <= target.dotLimit;

function output(mode) {
    const codes = [], lines = [], paper = target.packedPrintBase;
    return {
        codes,
        text(value) { for (const ch of value) codes.push(paper + ch.charCodeAt(0) - 32); },
        newline(node) { codes.push(paper + 95); lines.push(sourceLine(node)); },
        finish() {
            if (lines.length && lines.length <= target.rows && codes.length <= 8192)
                return {mode, lines, program: String.fromCodePoint(...codes, paper + 96)};
        },
    };
}

// Keep the matrix as signed references into the second vector. For example,
// changing a sign in a Hamilton product changes the corresponding coefficient.
function matrixModel(statements, a, b) {
    const [local, dim, load, multiply] = statements;
    const name = local?.variables?.[0]?.name;
    if (statements.length !== 4 || !realName(name) || name === a || name === b ||
        !matches(local, {kind: 'local', variables: [whole(name)]}) ||
        !matches(dim, {kind: 'dim', variables: [{...whole(name), indices: [num(3), num(3)]}]}) ||
        !matches(load, {kind: 'array-assign', variable: whole(name)}) || load.values.length !== 16 ||
        !matches(multiply, arrayOp(a, '=', {op: '.', left: whole(name), right: whole(a)}))) return;
    const coefficients = [];
    for (const v of load.values) {
        const negative = v.kind === 'unary' && v.op === '-';
        const source = negative ? v.value : v, index = n(source.indices?.[0]);
        if (!(index >= 0 && index < 4) || !matches(source, cell(b, num(index)))) return;
        coefficients.push({index, negative});
    }
    return {kind: 'matrix', coefficients};
}

function vectorRoutine(def) {
    if (!def.params[0]?.array || def.params.some(p => p.returnParameter || p.struct)) return;
    const [a, b] = def.params.map(p => p.name);
    if (!realName(a)) return;
    const statements = body(def.body);
    if (def.name.startsWith('FN') && def.params.length === 1) {
        if (matches(statements, [returns(magnitude(a))])) return {kind: 'norm'};
        const [i, s] = statements[0]?.variables?.map(scalar) ?? [];
        if (!i?.endsWith('%') || !s?.endsWith('$')) return;
        const index = variable(i), text = variable(s);
        const item = {...builtin('STR$', cell(a, index)), hex: false};
        if (matches(statements, [
            {kind: 'local', variables: [index, text]}, assign(text, str('(')),
            loop(index, num(0), num(3), [assign(text, add(item, str(', ')), '+=')]),
            returns(add(builtin('LEFT$', builtin('LEFT$', text)), str(')'))),
        ])) return {kind: 'show'};
    }
    if (!def.name.startsWith('PROC')) return;
    const scale = value => arrayOp(a, '*=', {op: '=', value, firstOnly: false});
    if (def.params.length === 1) {
        const neg = scale(negate(num(1)));
        if (matches(statements, [neg])) return {kind: 'neg'};
        if (matches(statements, [neg, assign(cell(a, num(0)), negate(num(1)), '*=')])) return {kind: 'conj'};
    }
    if (def.params.length !== 2 || !realName(b) || a === b) return;
    if (def.params[1].array) {
        if (matches(statements, [arrayOp(a, '+=', {op: '=', array: whole(b)})])) return {kind: 'add'};
        return matrixModel(statements, a, b);
    }
    if (matches(statements, [scale(variable(b))])) return {kind: 'scale'};
    if (matches(statements, [assign(cell(a, num(0)), variable(b), '+=')])) return {kind: 'shift'};
}

// A vector component is either a source literal or a list of independent
// factor pairs. Multiplication and accumulation both happen during shaping.
function vectors(main, definitions) {
    if (main[0]?.kind !== 'dim' || !main.some(s => s.kind === 'array-assign')) return;
    const routines = new Map(), sizes = new Map(), vectors = new Map(), scalars = new Map();
    for (const def of definitions) {
        const model = vectorRoutine(def);
        if (!model || routines.has(def.name)) return;
        routines.set(def.name, model);
    }
    const base = target.dotBase, limit = target.dotLimit;
    const out = output('vector'), {codes} = out;
    const raw = name => {
        const values = vectors.get(name);
        return values?.every(small) ? values : undefined;
    };
    function dot(terms, root = false) {
        codes.push(base);
        for (const [a, b] of terms) codes.push(base + 3 + limit + a, base + 4 + 3 * limit + b);
        codes.push(base + (root ? 2 : 1));
    }
    function factor(node) {
        const i = n(node?.indices?.[0]);
        if (node?.kind === 'variable' && node.indices?.length === 1 && i !== undefined)
            return raw(node.name)?.[i];
    }
    function products(node, terms, sign = 1) {
        if (node?.kind !== 'binary' || terms.length >= 4) return false;
        if (node.op === '+' || node.op === '-') return products(node.left, terms, sign) &&
            products(node.right, terms, node.op === '+' ? sign : -sign);
        const a = factor(node.left), b = factor(node.right);
        if (node.op !== '*' || a === undefined || b === undefined) return false;
        terms.push([a, sign * b]);
        return true;
    }
    function apply(s) {
        const model = routines.get(s.name), name = ref(s.args[0]), v = raw(name);
        if (!model || v?.length !== 4 || s.args.length !== (['neg', 'conj'].includes(model.kind) ? 1 : 2)) return;
        const w = raw(ref(s.args[1])), r = scalars.get(scalar(s.args[1]));
        switch (model.kind) {
        case 'neg': case 'conj': return v.map((x, i) => [[x, !i && model.kind === 'conj' ? 1 : -1]]);
        case 'shift': if (small(r)) return v.map((x, i) => i ? x : [[x, 1], [r, 1]]); break;
        case 'scale': if (small(r)) return v.map(x => [[x, r]]); break;
        case 'add': if (w?.length === 4) return v.map((x, i) => [[x, 1], [w[i], 1]]); break;
        case 'matrix':
            if (w?.length !== 4) return;
            return v.map((_, row) => v.map((x, col) => {
                const {negative, index} = model.coefficients[4 * row + col];
                return [x, negative ? -w[index] : w[index]];
            }));
        }
    }
    let used = false;
    for (const s of main) {
        if (s.kind === 'dim') {
            for (const v of s.variables) {
                const last = n(v.indices?.[0]);
                if (!realName(v.name) || v.indices?.length !== 1 || !(last >= 0 && last <= 3) ||
                    sizes.has(v.name) || scalars.has(v.name)) return;
                sizes.set(v.name, last + 1);
            }
        } else if (s.kind === 'array-assign') {
            const values = s.values.map(literal);
            if (!matches(s.variable, whole(s.variable.name)) || sizes.get(s.variable.name) !== values.length ||
                !values.every(small)) return;
            vectors.set(s.variable.name, values);
        } else if (s.kind === 'assign') {
            const name = scalar(s.variable), value = literal(s.value);
            if (!realName(name) || sizes.has(name) || s.op !== '=' || !small(value)) return;
            scalars.set(name, value);
        } else if (s.kind === 'array-expression-assign') {
            const name = s.variable.name, from = s.operations[0]?.array?.name;
            if (!vectors.has(from) || sizes.get(name) !== sizes.get(from) ||
                !matches(s, arrayOp(name, '=', {op: '=', array: whole(from)}))) return;
            vectors.set(name, vectors.get(from));
        } else if (s.kind === 'procedure') {
            const result = apply(s);
            if (!result) return;
            vectors.set(ref(s.args[0]), result);
            used = true;
        } else if (s.kind === 'print') {
            const items = [...s.items], prefix = ascii(entry(items[0])) ?? '';
            if (ascii(entry(items[0])) !== undefined) items.shift();
            const compact = items[0]?.kind === 'semicolon';
            if (compact) items.shift();
            const node = entry(items[0]);
            if (items.length !== 1 || !node || prefix.length > target.columns - 24) return;
            out.text(prefix);
            const fn = node.kind === 'call' && node.args.length === 1 ? routines.get(node.name)?.kind : undefined;
            const name = fn ? ref(node.args[0]) : node.variable?.name;
            const values = vectors.get(name);
            if (fn === 'show' && values?.length === 4) {
                out.text('(');
                values.forEach((value, i) => {
                    if (i) out.text(', ');
                    dot(small(value) ? [[value, 1]] : value);
                });
                out.text(')');
            } else if (!compact) return;
            else if (raw(name) && (fn === 'norm' || matches(node, magnitude(name)))) {
                dot(values.map(x => [x, x]), true);
                used = true;
            } else if (scalars.has(scalar(node))) dot([[scalars.get(scalar(node)), 1]]);
            else {
                const terms = [];
                if (!products(node, terms)) return;
                dot(terms);
                used = true;
            }
            out.newline(s);
        } else return;
    }
    if (used) return out.finish();
}

export function compileTransforms({main, parser}) {
    const statements = body(main), ended = statements.at(-1)?.kind === 'end';
    if (ended) statements.pop();
    if (parser.definitions.length && !ended) return;
    return conversions(statements, parser.definitions) ?? fourier(statements, parser.definitions, parser.dataEntries)
        ?? vectors(statements, parser.definitions);
}

const structure = (base, index) => ({kind: 'struct-ref', base, baseIndices: index ? [index] : null, path: []});
const member = (base, field, index) => ({...structure(base, index), kind: 'struct-member', field, indices: null});
const table = base => ({kind: 'struct-array-ref', base});
const procedure = (name, ...args) => ({kind: 'procedure', name, args});
const dimension = (...variables) => ({kind: 'dim', variables});
const valueItem = value => ({kind: 'value', value});
const distinct = names => names.every(Boolean) && new Set(names).size === names.length;

function checkComplexProduct(def, re, im) {
    if (def?.params.length !== 2 || !def.params.every(p => p.struct && !p.returnParameter)) return false;
    const [a, b] = def.params.map(p => p.name);
    const statements = body(def.body), [real, imaginary] = statements[0]?.variables?.map(scalar) ?? [];
    if (!distinct([a, b, real, imaginary]) || !real.endsWith('#') || !imaginary.endsWith('#')) return false;
    const r = variable(real), i = variable(imaginary);
    return matches(statements, [
        {kind: 'local', variables: [r, i]},
        assign(r, sub(times(member(a, re), member(b, re)), times(member(a, im), member(b, im)))),
        assign(i, add(times(member(a, re), member(b, im)), times(member(a, im), member(b, re)))),
        assign(member(a, re), r), assign(member(a, im), i),
    ]);
}

function checkTransform(def, multiply, complex, re, im) {
    if (def?.params.length !== 5 || def.params.some(p => p.returnParameter) ||
        !def.params.slice(0, 2).every(p => p.structArray) || !def.params.slice(2).every(p => scalar(p)?.endsWith('%'))) return false;
    const [dst, src, start, step, size] = def.params.map(p => p.name);
    const statements = body(def.body);
    const [counter, temp] = statements[0]?.variables?.map(v => v.name) ?? [];
    if (!counter?.endsWith('%') || !distinct([dst, src, start, step, size, counter, temp])) return false;
    const [b, s, length, i] = [start, step, size, counter].map(variable);
    const half = x => binary('DIV', x, num(2));
    const angle = binary('/', times(negate({kind: 'constant', value: 'PI'}), i), length);
    const recurse = offset => procedure(def.name, table(src), table(dst), offset, times(s, num(2)), length);
    const combine = (op, field) => assign(member(dst, field, add(b, half(op === '+' ? i : add(i, length)))),
        binary(op, member(src, field, add(b, i)), member(temp, field)));
    return matches(statements, [
        {kind: 'local', variables: [i, {kind: 'struct-var', name: temp, indices: null}]},
        dimension({kind: 'struct-dim', name: temp, indices: null, fields: null, proto: structure(complex)}),
        branch(binary('<', s, length), [recurse(b), recurse(add(b, s)),
            {...loop(i, num(0), sub(length, num(1)), [
                assign(member(temp, re), builtin('COS', angle)),
                assign(member(temp, im), builtin('SIN', angle)),
                procedure(multiply.name, structure(temp), structure(src, add(add(b, i), s))),
                combine('+', re), combine('+', im), combine('-', re), combine('-', im),
            ]), step: times(num(2), s)},
        ]),
    ]);
}

function fourier(main, definitions, data) {
    if (main.length !== 8 || definitions.length !== 2 || !matches(main[0], assign(variable('@%'), num(0x60a)))) return;
    const [, type, arrays, before, input, call, after, outputLoop] = main;
    const proto = type.variables?.[0], [re, im] = proto?.fields?.map(f => f.name) ?? [];
    const complex = proto?.name, [src, dst] = arrays.variables?.map(v => v.name) ?? [];
    const index = scalar(input.variable), title = ascii(entry(before.items?.[0])), result = ascii(entry(after.items?.[0]));
    if (!distinct([complex, src, dst]) || !distinct([re, im]) || !index?.endsWith('%') ||
        !(title?.length <= target.columns && result?.length <= target.columns)) return;
    const i = variable(index);
    const field = name => ({kind: 'scalar', name, varKind: 3});
    const buffer = name => ({kind: 'struct-dim', name, indices: [num(7)], fields: null, proto: structure(complex)});
    const pair = name => ({kind: 'print', items: [member(name, re, i), str(','), member(name, im, i)].map(valueItem)});
    const transform = definitions.find(d => d.name === call.name), multiply = definitions.find(d => d !== transform);
    if (!transform?.name.startsWith('PROC') || !multiply?.name.startsWith('PROC') ||
        !matches(main.slice(1), [
            dimension({kind: 'struct-dim', name: complex, indices: null, fields: [field(re), field(im)], proto: null}),
            dimension(buffer(src), buffer(dst)), print(str(title)),
            loop(i, num(0), num(7), [{kind: 'read', variables: [member(src, re, i)]},
                assign(member(dst, re, i), member(src, re, i)), pair(src)]),
            procedure(transform.name, table(dst), table(src), num(0), num(1),
                add({kind: 'struct-array-query', name: src, axis: num(1)}, num(1))),
            print(str(result)), loop(i, num(0), num(7), [pair(dst)]),
        ]) || !checkComplexProduct(multiply, re, im) || !checkTransform(transform, multiply, complex, re, im)) return;
    const samples = data.flatMap(d => d.value.split(',').map(s => s.trim()));
    if (samples.length !== 8 || !samples.every(v => /^[01]$/.test(v))) return;
    const out = output('fourier'), base = target.fftBase;
    out.text(title);
    out.newline(before);
    for (const sample of samples) {
        out.text(sample.padStart(10) + ',' + '0'.padStart(10));
        out.newline(input);
    }
    out.text(result);
    out.newline(after);
    // Prefix notation in bit-reversed order. At each size, adjacent halves
    // are reduced by a butterfly lookup. No transform values are evaluated here.
    function emit(size, bin, offset, stride) {
        if (size === 1) return out.codes.push(base + Number(samples[offset]));
        out.codes.push(base + size + bin);
        const half = size / 2;
        emit(half, bin % half, offset, 2 * stride);
        emit(half, bin % half, offset + stride, 2 * stride);
    }
    for (let bin = 0; bin < 8; bin++) {
        emit(8, bin, 0, 1);
        out.newline(outputLoop);
    }
    return out.finish();
}

function conversions(main, definitions) {
    if (!matches(main[0], assign(variable('@%'), num(0x90e))) || main.length < 2) return;
    const out = output('conversion'), base = target.scaleBase, factor = base + target.scaleMax + 1;
    const index = v => v?.kind === 'number' ? target.scales.indexOf(Number(v.value)) : -1;
    const valid = amount => Number.isInteger(amount) && amount >= 0 && amount <= target.scaleMax;
    const emit = (amount, divisor, multiplier) => out.codes.push(base + amount, factor + divisor, factor + multiplier);
    if (!definitions.length) {
        for (const statement of main.slice(1)) {
            const expr = entry(statement.items?.[0]), ratio = expr?.left;
            const amount = n(ratio?.left), divisor = index(ratio?.right), multiplier = index(expr?.right);
            if (!valid(amount) || divisor < 0 || multiplier < 0 ||
                !matches(statement, print(times(binary('/', num(amount), {}), {})))) return;
            emit(amount, divisor, multiplier);
            out.newline(statement);
        }
        return out.finish();
    }

    // Validate the unit lookup and conversion loop before expanding its rows.
    const [def] = definitions;
    if (definitions.length !== 1 || !def.name.startsWith('PROC') || def.params.length !== 2) return;
    const [amount, unit] = def.params.map(scalar), rows = body(def.body);
    const [names, values, selected, counter] = rows[0]?.variables?.map(v => v.name) ?? [];
    const labels = rows[3]?.values?.map(ascii), scales = rows[4]?.values?.map(index);
    if (!distinct([amount, unit, names, values, selected, counter]) || !realName(amount) || !realName(values)
        || !unit.endsWith('$') || !names.endsWith('$') || !selected.endsWith('%') || !counter.endsWith('%')
        || !labels?.length || !distinct(labels) || labels.some(s => s.length > target.columns - 20)
        || scales?.length !== labels.length || scales.some(i => i < 0)) return;
    const last = num(labels.length - 1), i = variable(counter), which = variable(selected);
    const x = variable(amount), key = variable(unit), semi = {kind: 'semicolon'};
    const line = (...items) => ({kind: 'print', items: items.map(v => v === semi ? v : valueItem(v))});
    const result = times(binary('/', x, cell(values, i)), cell(values, which));
    if (!matches(rows, [
        {kind: 'local', variables: [whole(names), whole(values), which, i]},
        dimension(cell(names, last)), dimension(cell(values, last)),
        {kind: 'array-assign', variable: whole(names)}, {kind: 'array-assign', variable: whole(values)},
        assign(which, negate(num(1))),
        loop(i, num(0), last, [branch(binary('=', cell(names, i), key), [assign(which, i)])]),
        branch(binary('=', which, negate(num(1))), [line(str("Unknown unit '"), semi, key, semi, str("'"))], [
            line(semi, x, semi, str(' '), semi, key, semi, str(' =')),
            loop(i, num(0), last, [branch(binary('<>', i, which), [line(result, semi, str(' '), semi, cell(names, i))])]),
        ]),
    ])) return;
    let used = false;
    for (const call of main.slice(1)) {
        if (matches(call, {kind: 'print', items: []})) { out.newline(call); continue; }
        const count = n(call.args?.[0]), label = ascii(call.args?.[1]), from = labels.indexOf(label);
        if (!valid(count) || from < 0 || !matches(call, procedure(def.name, num(count), str(label)))) return;
        out.text(count + ' ' + label + ' =');
        out.newline(call);
        for (let j = 0; j < labels.length; j++) {
            if (j === from) continue;
            emit(count, scales[j], scales[from]);
            out.text(' ' + labels[j]);
            out.newline(call);
            used = true;
        }
    }
    if (used) return out.finish();
}
