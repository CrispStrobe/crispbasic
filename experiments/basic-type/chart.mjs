// SPDX-License-Identifier: BSD-3-Clause
import {body, variable, scalar, num, n, binary, cell, loop, branch, matches, sourceLine} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const zero = num(0), neg = value => ({kind: 'unary', op: '-', value: num(value)});
const mul = (factor, right) => binary('*', num(factor), right);
const line = (x1, y1, x2, y2) => ({kind: 'vdu-line', x1, y1, x2, y2});
const colour = value => ({kind: 'vdu-gcol', args: [num(value)]});
const plot = (op, x, y) => ({kind: 'vdu-plot', k: num(op), x, y});
const byte = value => ({kind: 'byte', expr: num(value)});
const word = value => ({kind: 'word', expr: num(value)});
const semi = {kind: 'semicolon'};
const label = (value, compact) => ({kind: 'print', items: [
    ...compact ? [semi] : [], {kind: 'value', value}, semi]});

export function compileChart({main, parser}) {
    const rows = body(main);
    if (rows.at(-1)?.kind === 'end') rows.pop();
    if (parser.definitions.length || rows.length !== 12 || rows[0].kind !== 'dim') return;
    const [, xs, ys, , , , horizontal, vertical, , , , trace] = rows;
    if (xs.kind !== 'array-assign' || ys.kind !== 'array-assign') return;
    const size = xs.values.length, start = n(xs.values[0]);
    const step = n(vertical.step);
    if (size < 2 || size > 10 || ys.values.length !== size || !(start + size <= 10) ||
        ![10, 20, 30, 60, 90].includes(step)) return;
    const names = [xs.variable.name, ys.variable.name, scalar(horizontal.variable),
        scalar(vertical.variable), scalar(trace.variable)];
    if (names.some(name => !/^[a-z_]\w*%?$/i.test(name ?? '')) ||
        names[1].endsWith('%') || names[0] === names[1]) return;
    const [a, b, x, y, i] = names.map(name => variable(name));
    const dim = v => cell(v.name, num(size - 1));
    const points = (op) => plot(op, mul(100, cell(a.name, i)), mul(4, cell(b.name, i)));
    if (!matches(rows, [
        {kind: 'dim', variables: [dim(a), dim(b)]},
        {variable: {...a, indices: []}, values: xs.values.map((_, j) => num(start + j))},
        {variable: {...b, indices: []}},
        {kind: 'vdu-origin', x: num(100), y: num(100)},
        {kind: 'vdu', items: [byte(23), byte(23), word(2), word(0), word(0), word(0)]},
        {kind: 'vdu', items: [byte(5)]},
        loop(x, num(1), num(9), [colour(7), line(mul(100, x), num(720), mul(100, x), zero),
            colour(0), plot(0, neg(10), neg(4)), label(x, true)]),
        loop(y, num(step), num(180), [colour(7), line(num(900), mul(4, y), zero, mul(4, y)),
            colour(0), plot(0, neg(212), num(20)), label(y, false)], step),
        line(zero, zero, zero, num(720)), line(zero, zero, num(900), zero), colour(4),
        loop(i, zero, num(size - 1), [branch(binary('=', i, zero), [points(4)], [points(5)])]),
    ])) return;
    const values = ys.values.map(v => v.kind === 'number' && /^\d+(\.\d)?$/.test(v.value)
        ? Math.round(Number(v.value) * 10) : NaN);
    if (values.some(v => !(v >= 0 && v <= 1800))) return;

    const codes = [0];
    for (let j = 1; j <= 9; j++) codes.push(1 + j);
    for (let j = step; j <= 180; j += step) codes.push(16 + j/10);
    codes.push(1, 16);
    for (let j = 0; j < size; j++) {
        codes.push(48 + start + j, 512 + values[j]);
        if (j === size - 1) codes.push(64);
        else {
            const delta = Math.floor(values[j+1]/5) - Math.floor(values[j]/5);
            if (Math.abs(delta) > 128) return;
            codes.push(256 + delta);
        }
    }
    return {mode: 'chart', lines: rows.map(sourceLine), program: String.fromCodePoint(
        ...codes.map(v => target.chartBase + v), target.packedPrintBase + 96)};
}

export function decodeChart(glyphs) {
    if (glyphs[0]?.name !== 'chartMode') throw Error('Missing chart canvas');
    const bytes = [29,100,0,100,0,23,23,2,0,0,0,0,0,0,0,5];
    const command = (op, x, y) => bytes.push(25, op, x & 255, x >> 8 & 255, y & 255, y >> 8 & 255);
    let height, nextX, nextY, done = false;
    for (const {name, xAdvance, xOffset, yOffset} of glyphs) {
        if (xAdvance || done) throw Error('Invalid chart sequence');
        const grid = /^chart([XY])(\d+)$/.exec(name);
        if (grid) {
            const value = Number(grid[2]), vertical = grid[1] === 'X';
            if (!value) {
                command(4, 0, 0);
                command(5, vertical ? 0 : 900, vertical ? 720 : 0);
            } else {
                bytes.push(18, 0, 7);
                command(4, vertical ? 100*value : 900, vertical ? 720 : 4*value);
                command(5, vertical ? 100*value : 0, vertical ? 0 : 4*value);
                bytes.push(18, 0, 0);
                command(0, vertical ? -10 : -212, vertical ? -4 : 20);
                bytes.push(...labelBytes(value, vertical));
            }
        } else if (name.startsWith('chartHeight')) height = Number(name.slice(11));
        else if (/^chart(Stroke\d+|End)$/.test(name)) {
            const x = xOffset / 25 - 100, y = 922 + yOffset / 25;
            if (x % 100 || x < 0 || x > 900 || y !== 2 * Math.floor(height/2))
                throw Error('Invalid chart coordinate');
            const first = nextX === undefined;
            if (first) bytes.push(18, 0, 4);
            else if (x !== nextX || y !== nextY) throw Error('Disconnected chart stroke');
            command(first ? 4 : 5, x, y + height % 2);
            done = name === 'chartEnd';
            nextX = x + 100;
            nextY = done ? undefined : y + 2 * (Number(name.slice(11)) - 128);
            height = undefined;
        } else if (!/^chart(Mode|Tile\d+|Column\d+|[XY]\d+(Part\d|Text))$/.test(name))
            throw Error('Invalid chart glyph');
    }
    if (!done) throw Error('Incomplete chart');
    return Uint8Array.from(bytes);
}

function labelBytes(value, compact) {
    return [...String(value).padStart(compact ? 1 : 10)].map(c => c.charCodeAt(0));
}
