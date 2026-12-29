// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {body, scalar, ascii, n, sourceLine, sequence, variable, num, str, binary, add, sub,
    cell, builtin, assign, loop, matches} from './patterns.mjs';

const day = 86400, radians = 2 * Math.PI / day;
const local = (...variables) => ({kind: 'local', variables});
const ret = value => ({kind: 'return', value});
const call = (name, ...args) => ({kind: 'call', name, paren: true, args});
const mul = (a, b) => binary('*', a, b);
const div = (a, b) => binary('/', a, b);
const clause = (v, expr) => [{kind: 'inline-if-guard', condition: binary('>', v, num(0))}, ret(expr)];

// Recognize the entire read/convert/average/format pipeline, including
// the quadrant selection. DATA and the output label remain parameters.
export function compileClock({main, parser}) {
    const rows = body(main);
    if (rows.length !== 5 || parser.definitions.length !== 4 || rows[2].kind !== 'for') return;
    const [init, dim, scan, print] = rows;
    const count = n(init.value), label = ascii(print.items?.[0]?.value);
    const names = [scalar(init.variable), dim.variables?.[0]?.name, scalar(scan.variable),
        scalar(body(scan.body)[0]?.variables?.[0])];
    if (!(count >= 2 && count <= 12) || !label || !/^[\w :.-]{1,60}$/.test(label) ||
        new Set(names).size !== 4 || names.some((name, i) => !name ||
            ![/%$/, /^[a-z_]\w*$/i, /%$/, /\$$/][i].test(name))) return;
    const [size, array, index, input] = names.map(variable);
    const [parse, format, mean, atan] = parser.definitions;
    if (parser.definitions.some(d => !d.name.startsWith('FN') || d.params.some(p => p.returnParameter))) return;
    const zero = num(0), one = num(1), two = num(2), minute = num(60), half = num(180), unit = num(240);
    const values = {kind: 'array-ref', name: array.name, indices: []};
    if (!matches(rows, [
        assign(size, num(count)), {kind: 'dim', variables: [cell(array.name, sub(size, one))]},
        loop(index, zero, sub(size, one), [{kind: 'read', variables: [input]},
            assign(cell(array.name, index), call(parse.name, input))]),
        {kind: 'print', items: [{kind: 'value', value: str(label)},
            {kind: 'value', value: call(format.name, call(mean.name, values, size))}]}, {kind: 'end'},
    ])) return;
    const [t, total, i, angle, list, length, sine, cosine, y, x] =
        ['t$', 'A%', 'I%', 'a', 'angles', 'N%', 'addsin', 'addcos', 'y', 'x'].map(variable);
    const theta = builtin('RAD', cell(list.name, i));
    const pi = {kind: 'constant', value: 'PI'}, ratio = builtin('ATN', div(y, x));
    if (!matches(parse, {params: [t], body: sequence(local(total, i),
        {kind: 'repeat', condition: binary('=', i, zero), body: sequence(
            assign(total, add(mul(total, minute), builtin('VAL', t))),
            assign(i, builtin('INSTR', t, str(':'))), assign(t, builtin('MID$', t, add(i, one))))},
        ret(sub(div(total, unit), half)))}) ||
        !matches(format, {params: [angle], body: sequence(local(total, i, t),
            assign(total, builtin('INT', add(mul(add(angle, half), unit), num('0.5')))),
            loop(i, one, num(3), [assign(t, add(add(builtin('RIGHT$', add(str('0'),
                builtin('STR$', binary('MOD', total, minute))), two), str(':')), t)), assign(total, minute, 'DIV=')]),
            ret(builtin('LEFT$', t)))}) ||
        !matches(mean, {params: [{...list, indices: [], array: true}, length], body: sequence(local(i, sine, cosine),
            loop(i, zero, sub(length, one), [assign(sine, builtin('SIN', theta), '+='),
                assign(cosine, builtin('COS', theta), '+=')]), ret(builtin('DEG', call(atan.name, sine, cosine))))}) ||
        !matches(atan, {params: [y, x], body: sequence(
            {kind: 'on-error', isLocal: true, handler: [ret(div(mul(builtin('SGN', y), pi), two))]},
            {kind: 'inline-if', clauses: [clause(x, ratio), clause(y, add(ratio, pi)), [ret(sub(ratio, pi))]]})})) return;
    const fields = parser.dataEntries.flatMap(d => d.value.split(',').map(s => s.trim()));
    if (fields.length !== count || fields.some(s => !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(s))) return;
    const times = fields.map(s => s.split(':').reduce((v, digit) => 60 * v + Number(digit), 0));
    return clockProgram(times, label, sourceLine(print));
}

export function clockProgram(times, label, line) {
    // Unwrap near midnight and choose a five-minute sector. In that frame
    // tan(theta) is close to theta. Bound the approximation and fixed-point
    // rounding errors before allowing the font to divide the vector sums.
    const samples = times.map(t => t + day * Math.round((times[0] - t) / day));
    const sum = xs => xs.reduce((a, b) => a + b, 0);
    const origin = 300 * Math.floor(sum(samples) / samples.length / 300);
    const angles = samples.map(t => (t - origin) * radians);
    if (angles.some(a => Math.abs(a) > 0.4)) return;
    const scale = 2200;
    const vertical = angles.map(a => Math.round(scale * Math.sin(a) / radians));
    const horizontal = angles.map(a => Math.round(scale * Math.cos(a) / 2));
    const denominator = 2 * sum(horizontal);
    const offset = sum(vertical) / denominator;
    const error = (0.5 + Math.abs(offset)) * times.length / (denominator - times.length)
        + Math.abs(offset) ** 3 * radians ** 2 / 3;
    if (offset < 0 || offset > 511 || Math.abs(offset - Math.round(offset)) + error >= 0.49999 ||
        Math.abs(sum(vertical)) + denominator > target.wideMax) return;
    let prefix = 0;
    if (vertical.some(v => Math.abs(v) > target.wideMax || Math.abs(prefix += v) > target.wideMax)) return;
    const start = (origin + day) % day;
    if (start + offset >= day - 0.5 || start + offset < 0.5) return;
    const steps = ['A=0', 'B=0'];
    for (const [k, v] of vertical.entries())
        steps.push('C=' + v, 'A=A+C', 'C=' + horizontal[k], 'B=B+C');
    // Add half a divisor for nearest-second rounding, then store powers
    // of two of the divisor for a nine-bit restoring division.
    steps.push('A=A+B', 'MA=A', 'A=B');
    const slots = [...'BCDEFGHIJ'].map(s => 'M' + s);
    for (const slot of slots) steps.push('A=A+A', slot + '=A');
    steps.push('A=MA', 'C=0');
    for (const slot of slots.reverse())
        steps.push('C=C+C', 'A=A-' + slot, 'IF A<0 THEN', 'A=A+' + slot, 'ELSE', 'C=C+1', 'ENDIF');
    steps.push('A=' + start, 'A=A+C', 'PRINT "' + label + '";');
    for (const [unit, limit] of [[3600, 23], [60, 59]]) {
        steps.push('B=' + unit, 'C=0', 'FOR I=1 TO ' + limit, 'A=A-B', 'IF A<0 THEN',
            'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I', 'MA=A', 'A=C');
        padded();
        steps.push('PRINT ":";', 'A=MA');
    }
    padded();
    steps.push('PRINT');
    function padded() {
        steps.push('B=10', 'A=A-B', 'IF A<0 THEN', 'PRINT "0";', 'ENDIF', 'A=A+B', 'PRINT ;A;');
    }
    return {program: 'WIDE:' + steps.join(target.separator), lines: steps.map(() => line), wide: true};
}
