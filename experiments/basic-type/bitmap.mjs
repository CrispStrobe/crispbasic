// SPDX-License-Identifier: BSD-3-Clause
import {body, scalar, n, sourceLine, sequence, variable, num, binary, add, sub, builtin,
    assign, branch, matches} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const zero = num(0), one = num(1), two = num(2);
const inc = (v, amount) => assign(v, amount, '+=');
const dec = (v, amount) => assign(v, amount, '-=');
const twice = v => binary('*', v, two);
const base = target.bitmapBase;

function integral(v) {
    return scalar(v)?.endsWith('%') && v.name !== '@%';
}

function pixelWriter(def) {
    const [x, y, red, green, blue] = def.params.map(p => variable(p.name));
    return def.params.length === 5 && def.params.every(integral) && matches(body(def.body), [
        {kind: 'vdu-colour', args: [one, red, green, blue]},
        {kind: 'vdu-gcol', args: [one]},
        {kind: 'vdu-line', x1: twice(x), y1: twice(y), x2: twice(x), y2: twice(y)},
    ]);
}

// Verify the recurrence, including order and repeated points at symmetry
// boundaries. The order is observable in the interpreter's VDU stream.
function midpoint(params, locals, steps, plot) {
    const [cx, cy, radius] = params, [error, x, y, dx, dy] = locals;
    const quadrants = (a, b) => [add, sub].flatMap(vertical =>
        [add, sub].map(horizontal => plot(horizontal(cx, a), vertical(cy, b))));
    const short = locals.length === 3;
    const reduceY = short ? [dec(error, twice(y))] : [inc(dy, two), inc(error, dy)];
    const advanceX = short ? [inc(error, add(twice(x), one))] : [inc(dx, two), inc(error, add(dx, one))];
    return locals.every(integral) && matches(steps, [
        assign(error, sub(one, radius)), assign(y, radius),
        ...short ? [] : [assign(dy, binary('*', {kind: 'unary', op: '-', value: two}, radius))],
        plot(cx, add(cy, radius)), plot(cx, sub(cy, radius)),
        plot(add(cx, radius), cy), plot(sub(cx, radius), cy),
        {kind: 'while', condition: binary('<', x, y), body: sequence(
            branch(binary('>=', error, zero), [dec(y, one), ...reduceY]),
            inc(x, one), ...advanceX,
            ...quadrants(x, y), ...quadrants(y, x)
        )},
    ]);
}

function bresenham(params, locals, steps, plot) {
    const [x, y, endX, endY] = params, [dx, dy, sx, sy, error] = locals;
    const axis = (start, end, size, sign) => [assign(size, builtin('ABS', sub(end, start))),
        assign(sign, builtin('SGN', sub(end, start)))];
    const advance = (a, b, sa, sb, major, minor) => [
        inc(a, sa), dec(error, minor), branch(binary('<', error, zero), [inc(error, major), inc(b, sb)])];
    const guard = (a, b) => ({kind: 'inline-if-guard', condition: binary('=', a, b)});
    const horizontal = binary('>', dx, dy);
    return locals.slice(0, 4).every(integral) && /^[a-z_]\w*$/i.test(scalar(error) ?? '') && matches(steps, [
        ...axis(x, endX, dx, sx), ...axis(y, endY, dy, sy),
        branch(horizontal, [assign(error, binary('/', dx, two))], [assign(error, binary('/', dy, two))]),
        {kind: 'repeat', condition: {kind: 'constant', value: 'FALSE'}, body: sequence(
            plot(x, y),
            {kind: 'inline-if', clauses: [[guard(x, endX), guard(y, endY), {kind: 'exit', loop: 'repeat'}]]},
            branch(horizontal, advance(x, y, sx, sy, dx, dy), advance(y, x, sy, sx, dy, dx))
        )},
    ]);
}

function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
}

export function compileBitmap({main, parser}) {
    const rows = body(main);
    if (parser.definitions.length !== 2 || rows.length < 5 || rows.at(-1).kind !== 'end') return;
    const [w, h] = rows.slice(0, 2).map(s => variable(scalar(s.variable)));
    const byte = expr => ({kind: 'byte', expr}), word = expr => ({kind: 'word', expr});
    if (!integral(w) || !integral(h) || w.name === h.name || !matches(rows.slice(0, 3), [
        assign(w, num(200)), assign(h, num(200)),
        {kind: 'vdu', items: [byte(num(23)), byte(num(22)), word(w), word(h),
            byte(num(8)), byte(num(16)), byte(num(16)), byte(num(128))]},
    ])) return;
    const defs = parser.definitions;
    if (defs.some(d => !d.name.startsWith('PROC') || d.params.some(p => p.returnParameter || !integral(p)) ||
        new Set(d.params.map(p => p.name)).size !== d.params.length)) return;
    const pixel = defs.find(pixelWriter), shape = defs.find(d => d !== pixel);
    if (!pixel || shape.name === pixel.name) return;
    const [local, ...steps] = body(shape.body);
    const locals = local?.variables?.map(v => variable(scalar(v))), params = shape.params.map(p => variable(p.name));
    if (local?.kind !== 'local' || !(locals.length === 5 || (params.length === 6 && locals.length === 3)) ||
        new Set([...params, ...locals].map(scalar)).size !== params.length + locals.length) return;
    const plot = (x, y) => ({kind: 'procedure', name: pixel.name, args: [x, y, ...params.slice(-3).map(p => variable(p.name))]});
    const circle = params.length === 6;
    if (!(circle ? midpoint(params, locals, steps, plot) :
        params.length === 7 && bresenham(params, locals, steps, plot))) return;
    const program = [base], lines = [];
    let points = 0;
    for (const call of rows.slice(3, -1)) {
        if (call.kind !== 'procedure' || call.name !== shape.name || call.args.length !== params.length) return;
        const values = call.args.map(n), colour = values.splice(-3);
        if (!values.every(v => v < 200) || !colour.every(v => v === 0 || v === 255)) return;
        const ink = colour.reduce((mask, c, i) => mask | (c ? 1 << i : 0), 0);
        function stamp(x, y, op) {
            program.push(base + 16 + (x & 15), base + 32 + (x >> 4), base + 48 + (y & 15),
                base + 64 + (y >> 4), base + 1 + ink, base + op);
        }
        const [x, y, a, b] = values;
        if (circle) {
            if (!a || a > Math.min(96, x, y, 199 - x, 199 - y)) return;
            points += 4 + 8 * a;
            stamp(x, y, 96 + a);
        } else {
            // An integer lattice point on the line resets the error phase.
            // Split only at those points, then emit the final pixel once.
            const count = gcd(Math.abs(a - x), Math.abs(b - y)) || 1;
            const dx = (a - x) / count, dy = (b - y) / count;
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 12) return;
            points += Math.max(Math.abs(a - x), Math.abs(b - y)) + 1;
            if (dx || dy) for (let k = 0; k < count; k++)
                stamp(x + k * dx, y + k * dy, 256 + (dx + 12) * 25 + dy + 12);
            stamp(a, b, 256 + 12 * 25 + 12);
        }
        if (points > 1200) return;
        lines.push(sourceLine(call));
    }
    // HarfBuzz bounds expansion relative to input length. Reserve inert
    // slots for the longest possible eight-way circle expansion.
    const padding = Math.max(0, Math.ceil(points / 2) - program.length);
    return {mode: 'bitmap', program: String.fromCodePoint(...program, target.packedPrintBase + 96) +
        String.fromCodePoint(0xf2203).repeat(padding), lines};
}
