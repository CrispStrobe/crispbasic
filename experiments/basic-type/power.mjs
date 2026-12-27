// SPDX-License-Identifier: BSD-3-Clause
// Emit each mask and each candidate bit. The font tests membership and
// inserts the delimiter only between selected items.
import target from './target.json' with {type: 'json'};

const body = statements => (statements ?? []).filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const array = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 && v.name.endsWith('$') ? v.name : undefined;
const int = v => v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : NaN;
const text = v => v?.kind === 'string' && /^[ -~]*$/.test(v.value) ? v.value : undefined;
const number = value => ({kind: 'number', value});
const variable = name => ({kind: 'variable', name, indices: null});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const assignment = (name, op, value) => ({kind: 'assign', variable: variable(name), op, value});
const zero = number(0), one = number(1), two = number(2);

function same(v, shape) {
    if (shape?.kind === 'number') return int(v) === shape.value;
    if (Array.isArray(shape)) return Array.isArray(v) && shape.length === v.length && shape.every((s, i) => same(v[i], s));
    if (shape && typeof shape === 'object') return !!v && Object.keys(shape).every(k => same(v[k], shape[k]));
    return v === shape;
}

function branch(s) {
    if (s?.kind === 'if' && !s.physicalEmptyThen && !s.sharedEndif && !body(s.no).length)
        return {condition: s.condition, yes: body(s.yes)};
    if (s?.kind !== 'inline-if' || s.clauses.length !== 1) return;
    const [guard, ...yes] = body(s.clauses[0]);
    if (guard?.kind === 'inline-if-guard') return {condition: guard.condition, yes};
}

function forLoop(node, name, end) {
    return same(node, {kind: 'for', variable: variable(name), start: zero, end, step: one});
}

function recognize(def, size) {
    if (def?.kind !== 'definition' || def.paren !== true || !def.name.startsWith('FN') || def.params.length !== 1) return;
    const [parameter] = def.params, name = array(parameter);
    if (!name || !parameter.array || parameter.returnParameter) return;
    const dim = {kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: one};
    const source = body(def.body);
    if (source[0]?.kind !== 'local') {
        const guard = branch(source.shift()), limit = int(guard?.condition?.right);
        if (!(limit >= size - 1) || !same(guard.condition, binary('>', dim, number(limit))) ||
            !same(guard.yes, [{kind: 'error'}])) return;
    }
    const [locals, start, outer, finish, ...rest] = source;
    const mask = scalar(outer?.variable), output = scalar(start?.variable);
    const [open, inner, trim, close, ...extra] = body(outer?.body);
    const bit = scalar(inner?.variable), names = [mask, bit, output];
    if (rest.length || extra.length || locals?.kind !== 'local' || locals.variables.length !== 3 ||
        !mask?.endsWith('%') || !bit?.endsWith('%') || !output?.endsWith('$') ||
        new Set([name, ...names]).size !== 4 || !names.every(n => locals.variables.some(v => scalar(v) === n))) return;
    const subsetCount = binary('+', dim, one);
    if (![binary('<<', two, dim), binary('<<', one, subsetCount), binary('^', two, subsetCount)].some(count =>
        forLoop(outer, mask, binary('-', count, one))) || !forLoop(inner, bit, dim)) return;
    const [conditional, ...extraItems] = body(inner.body), select = branch(conditional);
    const joined = select?.yes[0]?.value, separator = text(joined?.right);
    const item = {kind: 'variable', name, indices: [variable(bit)]};
    const test = binary('AND', variable(mask), binary('<<', one, variable(bit)));
    if (extraItems.length || !select || separator?.length !== 1 ||
        ![test, binary('<>', test, zero)].some(shape => same(select.condition, shape)) ||
        !same(select.yes, [assignment(output, '+=', binary('+', item, {kind: 'string', value: separator}))])) return;
    const part = name => ({kind: 'builtin', name, args: [variable(output)]});
    const remove = branch(trim), delimiter = {kind: 'string', value: separator};
    if (!remove || !same(remove.condition, binary('=', part('RIGHT$'), delimiter)) ||
        !same(remove.yes, [assignment(output, '=', part('LEFT$'))])) return;
    const groupOpen = text(start?.value), subsetOpen = text(open?.value), subsetClose = text(close?.value);
    const groupClose = text(finish?.value?.right);
    if (groupOpen === undefined || !subsetOpen || subsetOpen.endsWith(separator) || !subsetClose || groupClose === undefined ||
        !same(start, assignment(output, '=', {kind: 'string', value: groupOpen})) ||
        !same(open, assignment(output, '+=', {kind: 'string', value: subsetOpen})) ||
        !same(close, assignment(output, '+=', {kind: 'string', value: subsetClose})) ||
        !same(finish, {kind: 'return', value: binary('+', part('LEFT$'), {kind: 'string', value: groupClose})})) return;
    return {groupOpen, groupClose, subsetOpen, subsetClose, separator};
}

const base = 0xf0200;
const glyph = offset => String.fromCodePoint(base + offset);
const encoded = (value, offset) => Array.from(value, c => glyph(offset + c.charCodeAt(0) - 32));

export function compilePower(parsed, filename) {
    const [dim, load, print, end, ...rest] = body(parsed.main), defs = parsed.parser.definitions;
    if (rest.length || defs.length !== 1 || dim?.kind !== 'dim' || dim.variables.length !== 1 ||
        load?.kind !== 'array-assign' || print?.kind !== 'print' || print.items.length !== 1 ||
        print.items[0].kind !== 'value' || end?.kind !== 'end') return;
    const [vector] = dim.variables, name = array(load.variable), values = load.values.map(text);
    const call = print.items[0].value;
    if (!name || vector.kind !== 'variable' || vector.name !== name || vector.indices?.length !== 1 ||
        int(vector.indices[0]) !== values.length - 1 || !(values.length >= 1 && values.length <= 8) ||
        values.some(v => v === undefined || v.length > 144) ||
        call.kind !== 'call' || call.paren !== true || call.args.length !== 1 || call.name !== defs[0].name ||
        array(call.args[0]) !== name) return;
    const format = recognize(defs[0], values.length);
    if (!format) return;
    const count = 2 ** values.length, stream = [];
    // Each label occurs in half the subsets. Every nonempty subset
    // omits its final delimiter, as does the outer list.
    const columns = format.groupOpen.length + format.groupClose.length - 1
        + count * (format.subsetOpen.length + format.subsetClose.length)
        + count / 2 * values.reduce((n, value) => n + value.length + 1, 0) - (count - 1);
    if (columns > target.columns) return;
    const write = value => stream.push(glyph(3), ...encoded(value, 4));
    const delimiter = encoded(format.separator, 0x80);
    const items = values.map(value => encoded(value, 4));
    write(format.groupOpen);
    for (let mask = 0; mask < count; mask++) {
        write(format.subsetOpen);
        stream.push(glyph(0x68));
        for (const [bit, payload] of items.entries())
            stream.push(glyph(0x100 + mask), glyph(0x6c + bit), glyph(0x69), ...delimiter, ...payload);
        write(mask + 1 === count ? format.subsetClose.slice(0, -1) : format.subsetClose);
    }
    write(format.groupClose);
    stream.push(glyph(0x63), glyph(2));
    return {program: stream.join(''), mode: 'sets', lines: []};
}
