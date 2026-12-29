// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {body, scalar, n, sourceLine, sequence, variable, num, binary, sub, builtin, assign,
    loop, branch, matches} from './patterns.mjs';

const whole = name => ({kind: 'variable', name, indices: []});
const matrix = (name, row, col) => ({...whole(name), indices: [row, col]});
const bound = (name, axis) => ({kind: 'array-query', variable: whole(name), axis: num(axis)});
const slot = k => 'M' + 'ABCD'[k];
const integer = node => node.kind === 'unary' && node.op === '-' ? -n(node.value) : n(node);
const real = name => typeof name === 'string' && /^[a-z_]\w*$/i.test(name);
const zero = num(0), one = num(1);

function routines(factor, display) {
    for (const fn of [factor, display]) {
        if (!fn.name.startsWith('PROC') || fn.params.length !== 1 || !fn.params[0].array ||
            fn.params[0].returnParameter || !real(fn.params[0].name)) return false;
    }
    const a = factor.params[0].name, b = display.params[0].name;
    const locals = body(factor.body)[0]?.variables ?? [];
    const l = locals[3]?.name, s = scalar(locals[4]);
    const indices = locals.slice(0, 3).map(scalar);
    const axes = (body(display.body)[0]?.variables ?? []).map(scalar);
    if (!real(l) || !real(s) || indices.length !== 3 || axes.length !== 2 ||
        ![...indices, ...axes].every(name => name?.endsWith('%')) ||
        new Set([a, l, s, ...indices]).size !== 6 || axes[0] === axes[1]) return false;
    const [i, j, k, row, col] = [...indices, ...axes].map(variable);
    const sum = variable(s), dest = matrix(l, i, j);
    const product = binary('*', matrix(l, i, k), matrix(l, j, k));
    const byColumn = loop(j, zero, bound(a, 2), [loop(i, j, bound(a, 1), [
        assign(sum, matrix(a, i, j)),
        loop(k, zero, sub(j, one), [assign(sum, product, '-=')]),
        branch(binary('=', i, j), [assign(dest, builtin('SQR', sum))],
            [assign(dest, binary('/', sum, matrix(l, j, j)))]),
    ])]);
    const byRow = loop(i, zero, bound(a, 1), [loop(j, zero, i, [
        assign(sum, zero),
        loop(k, zero, sub(j, one), [assign(sum, product, '+=')]),
        branch(binary('=', i, j), [assign(dest, builtin('SQR', sub(matrix(a, i, i), sum)))],
            [assign(dest, binary('/', sub(matrix(a, i, j), sum), matrix(l, j, j)))]),
    ])]);
    return [byColumn, byRow].some(order => matches(factor.body, sequence(
        {kind: 'local', variables: [i, j, k, whole(l), sum]},
        {kind: 'dim', variables: [matrix(l, bound(a, 1), bound(a, 2))]},
        order,
        {kind: 'array-expression-assign', variable: whole(a), op: '=', operations: [{op: '=', array: whole(l)}], values: []}
    ))) && matches(display.body, sequence(
        {kind: 'local', variables: [row, col]},
        loop(row, zero, bound(b, 1), [loop(col, zero, bound(b, 2), [
            {kind: 'print', items: [{kind: 'value', value: matrix(b, row, col)}, {kind: 'semicolon'}]},
        ]), {kind: 'print', items: []}])
    ));
}

export function compileCholesky({main, parser}) {
    const rows = body(main);
    if (parser.definitions.length !== 2 || rows.at(-1)?.kind !== 'end' || rows.length < 5 || rows.length > 12) return;
    const [factor, display] = parser.definitions;
    if (!routines(factor, display)) return;
    const code = [], lines = [], names = new Set();
    let fixed = false;
    for (let pos = 0; pos < rows.length - 1;) {
        const [dim, load, solve, show] = rows.slice(pos);
        if (matches(dim, assign(variable('@%'), num(0x2050a)))) { fixed = true; pos++; continue; }
        if (matches(dim, {kind: 'print', items: []})) {
            code.push('PRINT'); lines.push(sourceLine(dim)); pos++; continue;
        }
        const name = dim.variables?.[0]?.name, last = n(dim.variables?.[0]?.indices?.[0]);
        if (!real(name) || names.has(name) || !(last >= 1 && last <= 3)) return;
        const invoke = fn => ({kind: 'procedure', name: fn.name, args: [{kind: 'array-ref', name, indices: []}]});
        if (!matches(dim, {kind: 'dim', variables: [matrix(name, num(last), num(last))]}) ||
            !matches(load, {kind: 'array-assign', variable: whole(name)}) ||
            !matches(solve, invoke(factor)) || !matches(show, invoke(display))) return;
        const input = load.values.map(integer);
        if (input.length !== (last + 1) ** 2 || input.some(v => !Number.isInteger(v) || Math.abs(v) > 255)) return;
        if (!lower(input, last + 1, fixed, code)) return;
        while (lines.length < code.length) lines.push(sourceLine(solve));
        names.add(name);
        pos += 4;
    }
    if (names.size && code.length <= 650) return {program: 'WIDE:' + code.join(target.separator), lines, wide: true};
}

function lower(input, size, fixed, code) {
    const factors = [], scale = 100000;
    const emit = (...steps) => code.push(...steps);
    for (let i = 0; i < size; i++) {
        const row = [];
        factors.push(row);
        for (let j = 0; j <= i; j++) {
            const x = input[i * size + j], pivot = factors[j];
            if (input[j * size + i] !== x) return false;
            const residual = row.reduce((r, v, k) => r - v * pivot[k], x);
            const divisor = i === j ? Math.sqrt(residual) : pivot[j];
            const entry = residual / divisor;
            if (!(divisor >= 1 && Math.abs(entry) < 20)) return false;
            if (!fixed) {
                if (!Number.isInteger(entry) || !Number.isInteger(divisor)) return false;
                emit('A=' + x);
                for (let k = 0; k < j; k++) {
                    for (let m = 0; m < Math.abs(pivot[k]); m++)
                        emit('A=A' + (pivot[k] < 0 ? '+' : '-') + slot(k));
                }
                // Exact integer division with a signed quotient.
                emit('B=' + divisor, 'C=0', 'FOR I=1 TO ' + (Math.abs(entry) + 2),
                    entry < 0 ? 'IF A<0 THEN' : 'IF A>0 THEN', entry < 0 ? 'A=A+B' : 'A=A-B',
                    entry < 0 ? 'C=C-1' : 'C=C+1', 'ENDIF', 'NEXT I', 'A=C', slot(j) + '=A', 'PRINT ,A;');
            } else {
                if (x < 0 || entry < 0 || Math.abs(entry * scale % 1 - 0.5) < 1e-6) return false;
                // Split each normalized coefficient into an integer multiplier
                // and a fractional remainder. Only the remainders and rounding
                // errors are folded into the constant correction.
                const unit = Math.round(scale / divisor);
                let correction = x * (scale / divisor - unit);
                const weights = row.map((v, k) => {
                    const weight = Math.round(pivot[k] / divisor);
                    correction += weight * Math.round(v * scale) - v * scale * pivot[k] / divisor;
                    return weight;
                });
                if (weights.some(w => w < 0 || w > 16)) return false;
                const bits = x.toString(2);
                emit('A=' + (x ? unit : 0), 'B=A');
                let acc = x ? unit : 0;
                for (let index = 1; index < bits.length; index++) {
                    const bit = bits[index];
                    // Move pairs of subtractions before the last doubling
                    // when the unnormalized product exceeds seven digits.
                    if (2 * acc + Number(bit) * unit > target.wideMax) {
                        if (index !== bits.length - 1) return false;
                        const k = weights.findIndex((w, k) => w >= 2 && row[k] > 0);
                        if (k < 0) return false;
                        weights[k] -= 2;
                        emit('A=A-' + slot(k));
                        acc -= Math.round(row[k] * scale);
                    }
                    emit('A=A+A');
                    if (bit === '1') emit('A=A+B');
                    acc = 2 * acc + Number(bit) * unit;
                    if (Math.abs(acc) > target.wideMax) return false;
                }
                for (const [k, w] of weights.entries()) {
                    for (let m = 0; m < w; m++) emit('A=A-' + slot(k));
                    acc -= w * Math.round(row[k] * scale);
                    if (Math.abs(acc) > target.wideMax) return false;
                }
                const adjust = Math.round(correction), scaled = Math.round(entry * scale);
                if (Math.abs(adjust) > target.wideMax || acc + adjust !== scaled) return false;
                if (adjust) emit('B=' + adjust, 'A=A+B');
                emit(slot(j) + '=A', 'B=100000', 'C=0', 'FOR I=1 TO ' + (Math.floor(scaled / scale) + 2), 'A=A-B',
                    'IF A<0 THEN', 'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I',
                    'PRINT "' + (scaled >= 1000000 ? '  ' : '   ') + '";', 'PRINT ;C;',
                    'PRINT ".";', 'B=10', 'FOR I=1 TO 4', 'A=A-B', 'IF A<0 THEN', 'PRINT "0";',
                    'ENDIF', 'A=A+B', 'C=B', 'B=B+B', 'B=B+B', 'B=B+C', 'B=B+B', 'NEXT I', 'PRINT ;A;');
            }
            row.push(entry);
        }
        const pad = (fixed ? '   0.00000' : '         0').repeat(size - i - 1);
        emit(pad ? 'PRINT "' + pad + '"' : 'PRINT');
    }
    return true;
}
