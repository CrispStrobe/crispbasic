// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};
import {body, scalar, ascii, sourceLine, variable, num, str, binary, sub, cell, builtin, assign, matches} from './patterns.mjs';

const mul = (a, b) => binary('*', a, b);
const half = a => binary('/', a, num(2));
const rad = a => builtin('RAD', a);
const cos = a => builtin('COS', rad(a));
const sin = a => builtin('SIN', rad(a));
const hav = a => binary('^', builtin('SIN', half(rad(a))), num(2));
const value = value => ({kind: 'value', value});
const real = name => typeof name === 'string' && /^[a-z_]\w*$/i.test(name);
const decimal = node => node?.kind === 'number' && /^\d+(?:\.\d+)?$/.test(node.value) ? +node.value : NaN;
const coordinate = node => node.kind === 'unary' && node.op === '-' ? -decimal(node.value) : decimal(node);

// Both routines compute the squared chord on a unit sphere. Keep the
// independent contributions separate until layout.
export function compileDistance({main, parser}) {
    const rows = body(main), [fn] = parser.definitions;
    if (rows.length !== 2 || rows[1].kind !== 'end' || parser.definitions.length !== 1 ||
        !fn.name.startsWith('FN') || fn.params.length !== 4 || fn.params.some(p => p.returnParameter)) return;
    const items = rows[0].items, call = items?.[2]?.value;
    const label = ascii(items?.[0]?.value), suffix = ascii(items?.[3]?.value);
    if (!label || !suffix || !/^[\w .:=()-]{1,80}$/.test(label + suffix) ||
        !matches(rows[0], {kind: 'print', items: [value(str(label)), {kind: 'semicolon'},
            value({kind: 'call', name: fn.name, paren: true}), value(str(suffix))]}) || call.args.length !== 4) return;
    const args = call.args.map(coordinate);
    if (args.some((v, i) => !Number.isFinite(v) || Math.abs(v) > (i % 2 ? 180 : 90))) return;
    const steps = body(fn.body), local = steps[0]?.variables?.[0]?.name;
    const names = fn.params.map(scalar);
    if (![...names, local].every(real) || new Set([...names, local]).size !== 5) return;
    const [a, b, c, d] = names.map(variable), h = variable(local), vector = {...h, indices: []};
    const [x, u, y, v] = args.map(deg => deg * Math.PI / 180);
    const radius = steps[3]?.value?.left?.right;
    if (!(decimal(radius) >= 6000 && decimal(radius) <= 7000)) return;
    const op = (op, value, firstOnly = false) => ({op, value, firstOnly});
    let components;
    if (matches(steps, [
        {kind: 'local', variables: [h]},
        assign(h, hav(sub(c, a))), assign(h, mul(mul(cos(a), cos(c)), hav(sub(d, b))), '+='),
        {kind: 'return', value: mul(mul(num(2), radius), builtin('ASN', builtin('SQR', h)))},
    ])) {
        components = [4 * Math.sin((y - x) / 2) ** 2,
            4 * Math.cos(x) * Math.cos(y) * Math.sin((v - u) / 2) ** 2];
    } else if (matches(steps, [
        {kind: 'local', variables: [vector]}, {kind: 'dim', variables: [cell(local, num(2))]},
        {kind: 'array-expression-assign', variable: vector, op: '=', operations: [
            op('=', cos(sub(b, d))), op('*', cos(a)), op('-', cos(c), true)],
            values: [mul(sin(sub(b, d)), cos(a)), sub(sin(a), sin(c))]},
        {kind: 'return', value: mul(mul(builtin('ASN', half({kind: 'array-reduce', name: 'MOD', variable: vector})),
            radius), num(2))},
    ])) {
        components = [(Math.cos(u - v) * Math.cos(x) - Math.cos(y)) ** 2,
            (Math.sin(u - v) * Math.cos(x)) ** 2, (Math.sin(x) - Math.sin(y)) ** 2];
    } else return;
    return distanceProgram(components, decimal(radius), label, suffix, sourceLine(rows[0]));
}

function distanceProgram(components, radius, label, suffix, line) {
    // Locate a tangent interval by comparing squared chords. For four
    // integer digits BASIC's default nine significant digits leave five
    // places after the point. Keep two extra places for guard digits.
    const chord = km => 4 * Math.sin(km / (2 * radius)) ** 2;
    const sum = xs => xs.reduce((a, b) => a + b, 0);
    const q = sum(components);
    if (q < chord(1000) || q >= chord(10000)) return;
    let lo = 1000, hi = 10000;
    while (hi - lo > 0.125) {
        const mid = (lo + hi) / 2;
        if (q < chord(mid)) hi = mid;
        else lo = mid;
    }
    const center = (lo + hi) / 2, slope = radius / (2 * Math.sin(center / radius));
    const terms = [center - slope * chord(center), ...components.map(c => slope * c)];
    const units = terms.map(t => Math.round(t * 1e7));
    // |chord''| <= 2/R². Include quantization and a floating-point
    // allowance. Fall back if the error interval crosses a rounding tie.
    const error = slope * ((hi - lo) / (2 * radius)) ** 2 * 1e7 + units.length / 2 + 0.01;
    if (Math.abs(sum(units) % 100 - 50) <= error || sum(units) >= 1e11 - 50) return;

    // A, B and C accumulate kilometres, fractional digits and guards.
    const code = ['A=0', 'MA=A', 'B=0', 'C=50'];
    for (const term of units) {
        code.push('A=' + Math.floor(term / 1e7), 'A=A+MA', 'MA=A',
            'A=' + Math.floor(term / 100) % 100000, 'B=B+A', 'A=' + term % 100, 'C=C+A');
    }
    code.push('A=C', 'C=100', 'FOR I=1 TO ' + units.length, 'A=A-C',
        'IF A>=0 THEN', 'B=B+1', 'ENDIF', 'NEXT I',
        'A=MA', 'C=A', 'A=B', 'B=100000', 'FOR I=1 TO ' + units.length, 'A=A-B',
        'IF A<0 THEN', 'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I',
        'PRINT "' + label + '";', 'PRINT ;C;', 'IF A>0 THEN', 'PRINT ".";', 'ENDIF');
    // Print leading and interior zeroes, stopping once the remainder is zero.
    for (const place of [10000, 1000, 100, 10, 1]) {
        code.push('MA=A', 'B=' + place, 'C=0', 'FOR I=1 TO 9', 'A=A-B', 'IF A<0 THEN',
            'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I', 'MB=A', 'A=MA',
            'IF A>0 THEN', 'PRINT ;C;', 'ENDIF', 'A=MB');
    }
    code.push('PRINT "' + suffix + '"');
    return {program: 'WIDE:' + code.join(target.separator), lines: code.map(() => line), wide: true};
}
