// SPDX-License-Identifier: BSD-3-Clause
import {body, ascii, n, sourceLine, sequence, variable, num, str, binary, add, sub, builtin, assign,
    loop, branch, matches} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const whole = name => ({kind: 'variable', name, indices: []});
const ref = name => ({kind: 'array-ref', name, indices: []});
const at = (name, i, j) => ({...whole(name), indices: [i, j]});
const bound = axis => ({kind: 'array-query', variable: whole('a'), axis: num(axis)});
const zero = num(0), one = num(1);
const [i, j, k, last, sum, best, row, format, text] =
    ['i%', 'j%', 'k%', 'n%', 's', 'm%', 'r%', '@%', 'a$'].map(variable);
const local = (...variables) => ({kind: 'local', variables});
const dim = (...names) => ({kind: 'dim', variables: names.map(name => at(name, last, last))});
const param = name => ({...whole(name), array: true, returnParameter: true});
const input = {...whole('a'), array: true};
const product = binary('*', at('u', k, j), at('l', i, k));
const dot = end => loop(k, zero, end, [assign(sum, product, '+=')]);
const residual = sub(at('b', i, j), sum);

function routines(factor, pivot, show) {
    if (!factor.name.startsWith('PROC') || !pivot.name.startsWith('PROC') || !show.name.startsWith('FN') ||
        [factor, pivot, show].some(fn => fn.params[0]?.returnParameter)) return false;
    return matches(factor, {params: [input, param('l'), param('u'), param('p')], body: sequence(
        local(i, j, k, last, sum, whole('b')), assign(last, bound(2)), dim('l', 'u', 'b'),
        {kind: 'procedure', name: pivot.name, args: [ref('a'), ref('p')]},
        {kind: 'array-expression-assign', variable: whole('b'), op: '=', values: [],
            operations: [{op: '.', left: whole('p'), right: whole('a')}]},
        loop(j, zero, last, [assign(at('l', j, j), one),
            loop(i, zero, j, [assign(sum, zero), dot(i), assign(at('u', i, j), residual)]),
            loop(i, j, last, [assign(sum, zero), dot(j), branch(binary('<>', i, j),
                [assign(at('l', i, j), binary('/', residual, at('u', j, j)))])])])
    )}) && matches(pivot, {params: [input, param('p')], body: sequence(
        local(i, j, best, last, row), assign(last, bound(2)), dim('p'),
        loop(i, zero, last, [assign(at('p', i, i), one)]),
        loop(i, zero, last, [assign(best, at('a', i, i)), assign(row, i),
            loop(j, i, last, [branch(binary('>', at('a', j, i), best),
                [assign(best, at('a', j, i)), assign(row, j)])]),
            branch(binary('<>', i, row), [loop(j, zero, last,
                [{kind: 'swap', left: at('p', i, j), right: at('p', row, j)}])])])
    )}) && matches(show, {params: [input], body: sequence(
        local(format, i, j, text), assign(format, num(0x102050a)),
        loop(i, zero, bound(1), [loop(j, zero, bound(2), [
            assign(text, add(builtin('STR$', at('a', i, j)), str(', ')), '+=')]),
            assign(text, add(add(builtin('LEFT$', builtin('LEFT$', text)),
                builtin('CHR$', num(13))), builtin('CHR$', num(10))))]),
        {kind: 'return', value: text}
    )});
}

const literal = v => v?.kind === 'unary' && v.op === '-' ? -n(v.value) : n(v);
const valid = v => Number.isInteger(v) && Math.abs(v) <= 32;
const title = label => label && /^[\w .:-]{1,30}$/.test(label);

function scalarLU(rows) {
    if (rows.length !== 22 || rows[6].kind !== 'if') return;
    const [a, b, c, d, p, q, m, z] = 'abcdpqmz'.split('').map(variable);
    const swap = (left, right) => ({kind: 'swap', left, right});
    const value = value => ({kind: 'value', value});
    const field = x => value({...builtin('STR$', x), hex: false});
    const block = (name, ...pairs) => [{kind: 'print', items: [value(str(name))]},
        ...pairs.map(([x, y]) => ({kind: 'print', items: [field(x), value(str(', ')), field(y)]})),
        {kind: 'print', items: []}];
    const labels = [10, 14, 18].map(pos => ascii(rows[pos].items?.[0]?.value));
    const input = rows.slice(0, 4).map(s => literal(s.value));
    if (!input.every(valid) || !labels.every(title) || !matches(rows, [
        ...[a, b, c, d].map((v, k) => assign(v, rows[k].value)), assign(p, one), assign(q, zero),
        branch(binary('>', c, a), [swap(a, c), swap(b, d), swap(p, q)]),
        assign(m, binary('/', c, a)), assign(z, sub(d, binary('*', m, b))), assign(format, num(0x102050a)),
        ...block(labels[0], [one, zero], [m, one]), ...block(labels[1], [a, b], [zero, z]),
        ...block(labels[2], [p, q], [q, p]),
    ])) return;
    const code = [];
    if (lower(input, 2, labels, code))
        return {program: 'WIDE:' + code.join(target.separator), lines: code.map(() => sourceLine(rows[6])), wide: true};
}

export function compileLU({main, parser}) {
    const rows = body(main);
    if (!parser.definitions.length) return scalarLU(rows);
    if (parser.definitions.length !== 3 || ![7, 13].includes(rows.length) || rows.at(-1).kind !== 'end' ||
        !routines(...parser.definitions)) return;
    const [factor, , show] = parser.definitions;
    const code = [], lines = [], seen = new Set();
    let height = 0;
    for (let pos = 0; pos < rows.length - 1; pos += 6) {
        const [decl, load, solve, ...prints] = rows.slice(pos, pos + 6);
        if (solve.kind !== 'procedure' || solve.args.length !== 4) return;
        const names = solve.args.map(a => a.name);
        for (const name of names) {
            if (!name || !/^[a-z_]\w*$/i.test(name) || seen.has(name)) return;
            seen.add(name);
        }
        const end = n(decl.variables?.[0]?.indices?.[0]);
        if (!(end >= 1 && end <= 3) ||
            !matches(decl, {kind: 'dim', variables: [at(names[0], num(end), num(end))]}) ||
            !matches(load, {kind: 'array-assign', variable: whole(names[0])}) ||
            !matches(solve, {name: factor.name, args: names.map(ref)})) return;
        const labels = prints.map(s => ascii(s.items?.[0]?.value));
        if (labels.some((label, index) => !title(label) ||
            !matches(prints[index], {kind: 'print', items: [{kind: 'value', value: str(label)}, {kind: 'newline'},
                {kind: 'value', value: {kind: 'call', name: show.name, args: [ref(names[index + 1])]}}]}))) return;
        const input = load.values.map(literal);
        const size = end + 1;
        height += 3 * (size + 2);
        if (height > target.rows + 1 || input.length !== size ** 2 ||
            !input.every(valid) || !lower(input, size, labels, code)) return;
        while (lines.length < code.length) lines.push(sourceLine(solve));
    }
    return {program: 'WIDE:' + code.join(target.separator), lines, wide: true};
}

const scale = 100000;
const slot = (i, j) => 'M' + 'ABCDEF'[i * (i - 1) / 2 + j];
function lower(input, size, labels, code) {
    const emit = (...steps) => code.push(...steps);
    const indices = Array.from({length: size}, (_, i) => i);
    const order = indices.slice();
    // The source compares the original columns, swapping rows of P only.
    for (const i of indices) {
        let r = i;
        for (let j = i + 1; j < size; j++)
            if (input[j * size + i] > input[r * size + i]) r = j;
        [order[i], order[r]] = [order[r], order[i]];
    }
    const l = indices.map(i => indices.map(j => Number(i === j)));
    const u = indices.map(() => indices.map(() => 0));
    const cell = (i, j) => input[order[i] * size + j];
    for (const j of indices) for (const i of indices) {
        let v = cell(i, j);
        for (let k = 0; k < Math.min(i, j); k++) v -= l[i][k] * u[k][j];
        if (i > j) l[i][j] = v / u[j][j];
        else u[i][j] = v;
        if (i === j && Math.abs(v) < 0.1) return false;
    }
    function compute(i, j) {
        const lower = i > j, divisor = lower ? u[j][j] : 1;
        const x = cell(i, j), result = lower ? l[i][j] : u[i][j];
        if (!(Math.abs(result) <= 64) || Math.abs(Math.abs(result * scale % 1) - 0.5) < 1e-6) return false;
        if (i === 0) {
            emit('A=' + x, 'PRINT ;A;', 'PRINT ".00000";');
            return true;
        }
        // Split the reciprocal and each elimination multiplier into an
        // integer part executed in WIDE and a fixed-point correction.
        const unit = Math.round(scale / divisor);
        let acc = x * unit, correction = x * (scale / divisor - unit);
        if (Math.abs(acc) > target.wideMax) return false;
        emit('A=' + (x ? Math.sign(x) * unit : 0));
        if (Math.abs(x) > 1) {
            emit('B=A');
            for (const bit of Math.abs(x).toString(2).slice(1)) {
                emit('A=A+A');
                if (bit === '1') emit('A=A+B');
            }
        }
        for (let k = 0; k < Math.min(i, j); k++) {
            const ratio = u[k][j] / divisor, weight = Math.round(ratio);
            if (Math.abs(weight) > 32) return false;
            const prev = Math.round(l[i][k] * scale);
            correction += prev * weight - l[i][k] * scale * ratio;
            acc -= weight * prev;
            if (Math.abs(acc) > target.wideMax) return false;
            for (let m = 0; m < Math.abs(weight); m++) emit('A=A' + (weight < 0 ? '+' : '-') + slot(i, k));
        }
        const adjust = Math.round(correction), scaled = Math.round(result * scale);
        if (Math.abs(adjust) > target.wideMax || acc + adjust !== scaled) return false;
        if (adjust) emit('B=' + adjust, 'A=A+B');
        if (lower) emit(slot(i, j) + '=A');
        if (scaled < 0) emit('PRINT "-";', 'B=A', 'A=0', 'A=A-B');
        const magnitude = Math.abs(scaled);
        if (magnitude < scale) emit('PRINT "0.";');
        else {
            emit('B=100000', 'C=0', 'FOR I=1 TO ' + (Math.floor(magnitude / scale) + 1),
                'A=A-B', 'IF A<0 THEN', 'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I', 'PRINT ;C;', 'PRINT ".";');
        }
        emit('B=10', 'FOR I=1 TO 4', 'A=A-B', 'IF A<0 THEN', 'PRINT "0";', 'ENDIF',
            'A=A+B', 'C=B', 'B=B+B', 'B=B+B', 'B=B+C', 'B=B+B', 'NEXT I', 'PRINT ;A;');
        return true;
    }
    for (const part of [0, 1, 2]) {
        emit('PRINT "' + labels[part] + '"');
        for (const i of indices) {
            let buffer = '';
            for (const j of indices) {
                if (j) buffer += ', ';
                if (part === 2 || (part === 0 ? j >= i : i > j)) {
                    buffer += (part === 2 ? order[i] === j : part === 0 && i === j) ? '1.00000' : '0.00000';
                } else {
                    if (buffer) emit('PRINT "' + buffer + '";');
                    buffer = '';
                    if (!compute(i, j)) return false;
                }
            }
            emit(buffer ? 'PRINT "' + buffer + '"' : 'PRINT');
        }
        emit('PRINT');
    }
    return true;
}
