// SPDX-License-Identifier: BSD-3-Clause
import {body, scalar, ascii, n, sourceLine, variable, num, binary, sub, builtin, assign, matches} from './patterns.mjs';
import {createSpecializer} from './specialize.mjs';
import target from './target.json' with {type: 'json'};

const unsupported = Symbol('unsupported quadratic');
const refuse = () => { throw unsupported; };
const check = ok => { if (!ok) refuse(); };
const mul = (a, b) => binary('*', a, b);
const negative = value => ({kind: 'unary', op: '-', value});
const value = value => ({kind: 'value', value});
const real = name => typeof name === 'string' && /^[a-z_]\w*$/i.test(name);
const member = (base, field, baseIndices = null) => ({kind: 'struct-member', base, field, baseIndices, path: []});
const format = assign(variable('@%'), num(0x2030a));
const root = (a, b, c) => binary('/', sub(negative(b), builtin('SQR',
    sub(binary('^', b, num(2)), mul(mul(num(4), a), c)))), mul(num(2), a));

function label(item) {
    const text = ascii(item?.value);
    check(item?.kind === 'value' && text && /^[^"]{1,36}$/.test(text));
    return text;
}

// The input coefficients and affine output expressions must have small
// common denominators. Scaling all three coefficients preserves the roots.
function denominator(values) {
    for (let d = 1; d <= 256; d++)
        if (values.every(x => Number.isSafeInteger(x * d))) return d;
    refuse();
}

function solve(coefficients, fields, emit) {
    const scale = denominator(coefficients);
    const [a, b, c] = coefficients.map(x => scale * x);
    check(a && [a, b, c].every(v => Math.abs(v) <= 1000));
    const discriminant = b * b - 4 * a * c;
    check(Number.isInteger(Math.sqrt(discriminant)));
    if (fields.length === 1) {
        // For small scalar equations compute the discriminant in the font.
        check(a > 0 && a <= 16 && b <= 0 && b >= -32 && c >= 0);
        emit('A=' + b, 'MA=A', 'B=A', 'A=0');
        if (b) emit('FOR I=1 TO ' + -b, 'A=A-B', 'NEXT I');
        emit('B=' + c, 'B=B+B', 'B=B+B', 'FOR I=1 TO ' + a, 'A=A-B', 'NEXT I',
            'B=1', 'C=0', 'FOR I=1 TO 32', 'A=A-B', 'IF A>=0 THEN',
            'C=C+1', 'B=B+1', 'B=B+1', 'ENDIF', 'NEXT I', 'A=0', 'A=A-MA', 'A=A-C');
    } else {
        // Restoring square root. Bring down a pair of bits, subtract 4*B+1
        // and append the successful trial bit to the partial root in B.
        emit('A=0', 'B=0');
        for (const pair of discriminant.toString(4)) {
            emit('A=A+A', 'A=A+A', 'C=' + pair, 'A=A+C', 'C=B', 'C=C+C', 'C=C+C', 'C=C+1',
                'B=B+B', 'A=A-C', 'IF A<0 THEN', 'A=A+C', 'ELSE', 'B=B+1', 'ENDIF');
        }
        emit('A=' + b, 'A=A+B');
        if (a > 0) emit('B=A', 'A=0', 'A=A-B');
    }
    emit('MA=A');
    const divisor = 2 * Math.abs(a);
    for (const [prefix, slope, intercept] of fields) {
        const d = denominator([slope, intercept]), weight = slope * d, offset = intercept * d * divisor;
        const den = d * divisor;
        check(Math.abs(weight) <= 16 && Math.abs(offset) <= 9000 && den <= 1000);
        const numerator = offset - Math.sign(a) * weight * (b + Math.sqrt(discriminant));
        check(numerator >= 0 && numerator < 10 * den && numerator * 1000 % den !== den / 2);
        emit('PRINT "' + prefix + '";', 'A=' + offset);
        for (let k = 0; k < Math.abs(weight); k++) emit(weight > 0 ? 'A=A+MA' : 'A=A-MA');
        // Round once at three decimal places. Emit every digit, including
        // zeros, directly from the quotient in the font.
        for (let k = 0; k < 3; k++) emit('C=A', 'A=A+A', 'A=A+A', 'A=A+C', 'A=A+A');
        emit('B=' + Math.floor(den / 2), 'A=A+B');
        for (const place of [1000, 100, 10, 1]) {
            emit('B=' + den * place, 'C=0', 'FOR I=1 TO 9', 'A=A-B', 'IF A<0 THEN',
                'A=A+B', 'ELSE', 'C=C+1', 'ENDIF', 'NEXT I', 'PRINT ;C;');
            if (place === 1000) emit('PRINT ".";');
        }
    }
    emit('PRINT');
}

function simple(rows, emit) {
    check(rows.length === 6 && matches(rows[0], format));
    const names = rows.slice(1, 5).map(s => scalar(s.variable));
    check(names.every(real) && new Set(names).size === 4);
    const [a, b, c, r] = names.map(variable);
    check(matches(rows[4], assign(r, root(a, b, c))) &&
        matches(rows[5], {kind: 'print', items: [{kind: 'value'}, {kind: 'semicolon'}, value(r)]}));
    const coefficients = rows.slice(1, 4).map(s => {
        check(s.kind === 'assign' && s.op === '=');
        return s.value.kind === 'unary' && s.value.op === '-' ? -n(s.value.value) : n(s.value);
    });
    solve(coefficients, [[label(rows[5].items[0]), 1, 0]], emit);
}

// Bind a literal table of three records. Only the arithmetic leading to
// the quadratic is constant-folded. The root and both dependent fields
// are emitted as live operations, in the order requested by PRINT.
function circles(rows, fn, emit) {
    check([15, 17].includes(rows.length) && rows.at(-1).kind === 'end');
    const output = rows[0].variables?.[0]?.name, table = rows[1].variables?.[0]?.name;
    const fields = ['x', 'y', 'r'];
    const ref = {kind: 'struct-ref', base: output, baseIndices: null, path: []};
    check(real(output) && real(table) && output !== table && matches(rows[0], {kind: 'dim', variables: [
        {kind: 'struct-dim', name: output, proto: null, fields: fields.map(name => ({kind: 'scalar', name, varKind: 0}))},
    ]}) && !rows[0].variables[0].indices && matches(rows[1], {kind: 'dim', variables: [
        {kind: 'struct-dim', name: table, indices: [num(2)], proto: ref},
    ]}) && matches(rows[11], format));
    const data = rows.slice(2, 11).map((s, i) => {
        const v = n(s.value);
        check(v <= 100 && matches(s, assign(member(table, fields[i % 3], [num(Math.floor(i / 3))]), num(v))));
        return v;
    });
    const [out, input, ...params] = fn.params;
    check(fn.name.startsWith('PROC') && out?.struct && input?.structArray && params.length === 3 &&
        params.every(p => real(scalar(p))) && fn.params.every(p => !p.returnParameter));
    const steps = body(fn.body), [radius, x, y] = steps.slice(-3);
    check(steps.length >= 4 && steps.length <= 64);
    const r = member(out.name, 'r');
    const vars = [radius?.value?.right?.right, radius?.value?.left?.left?.value,
        radius?.value?.left?.right?.args?.[0]?.right?.right];
    check(vars.every(v => real(scalar(v))) && matches(radius, assign(r, root(...vars.map(v => variable(v.name))))));
    const {expr, statement} = createSpecializer([], refuse);
    for (let pos = 12; pos < rows.length - 1; pos += 2) {
        const call = rows[pos], print = rows[pos + 1];
        check(call.kind === 'procedure' && call.name === fn.name && call.args.length === 5 &&
            matches(call.args[0], ref) && matches(call.args[1], {kind: 'struct-array-ref', base: table}));
        const state = new Map();
        for (const [i, p] of params.entries()) {
            const arg = call.args[i + 2];
            check(matches(arg, num(1)) || matches(arg, negative(num(1))));
            state.set(p.name, expr(arg, state));
        }
        const frame = {local(key, initial) { check(!state.has(key)); state.set(key, initial); }};
        for (const s of steps.slice(0, -3)) {
            check(['local', 'dim', 'assign', 'array-expression-assign'].includes(s.kind));
            if (s.kind === 'assign' && s.value.kind === 'struct-member') {
                const index = n(s.value.baseIndices?.[0]), field = fields.indexOf(s.value.field);
                check(index < 3 && field >= 0 && real(scalar(s.variable)) && state.has(s.variable.name) &&
                    matches(s, assign(s.variable, member(input.name, fields[field], [num(index)]))));
                state.set(s.variable.name, data[3 * index + field]);
            } else statement(s, state, frame);
        }
        check(print.kind === 'print' && print.items.length === 9);
        const outputs = fields.map((field, i) => {
            const [text, semi, item] = print.items.slice(3 * i);
            check(semi.kind === 'semicolon' && matches(item, value(member(output, field))));
            if (i === 2) return [label(text), 1, 0];
            const s = [x, y][i], slope = s.value?.left?.right, shift = s.value?.right;
            check(slope && shift && matches(s, assign(member(out.name, field), sub(mul(r, slope), shift))));
            return [label(text), expr(slope, state), -expr(shift, state)];
        });
        solve(vars.map(v => expr(v, state)), outputs, emit);
    }
}

export function compileQuadratic({main, parser}) {
    const rows = body(main);
    if (!matches(rows[0], format) && rows[0]?.variables?.[0]?.kind !== 'struct-dim') return;
    const code = [];
    try {
        const emit = (...steps) => code.push(...steps);
        if (!parser.definitions.length) simple(rows, emit);
        else if (parser.definitions.length === 1) circles(rows, parser.definitions[0], emit);
        else return;
        return {wide: true, program: 'WIDE:' + code.join(target.separator), lines: code.map(() => sourceLine(rows[0]))};
    } catch (e) {
        if (e !== unsupported) throw e;
    }
}
