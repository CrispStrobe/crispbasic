// SPDX-License-Identifier: BSD-3-Clause
import {body, n, sourceLine} from './patterns.mjs';
import {createSpecializer} from './specialize.mjs';
import target from './target.json' with {type: 'json'};

function command(row) {
    if (row.kind === 'vdu-plot') return [row.k, row.x, row.y].map(n);
    if (row.kind === 'vdu' && row.items.map(i => i.kind).join() === 'byte,byte,word,word' &&
        n(row.items[0].expr) === 25) return row.items.slice(1).map(i => n(i.expr));
    return [];
}

function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
}

// Only shared vertices have a known previous colour. Refuse any other
// bounding-box overlap for inversion, without rasterising the line here.
function ambiguous(a, b) {
    const x = Math.max(a.left, b.left), y = Math.max(a.bottom, b.bottom);
    const r = Math.min(a.right, b.right), t = Math.min(a.top, b.top);
    if (x > r || y > t) return false;
    const vertex = x + 640 * y;
    return x !== r || y !== t || !a.ends.includes(vertex) || !b.ends.includes(vertex);
}

export function compilePlot({main, parser}) {
    const rows = body(main);
    if (parser.definitions.length || rows[0]?.kind !== 'vdu-bytes' || rows[0].bytes.join() !== '12') return;
    if (rows.at(-1).kind === 'end') rows.pop();
    const base = target.plotBase, program = [base], previous = [], lit = new Set();
    function place(x, y, code, invert = false) {
        program.push(base + 96 + x % 32, base + 128 + (x >> 5),
            base + 160 + y % 32, base + 192 + (y >> 5));
        if (invert) program.push(base + 1);
        program.push(base + code);
    }
    function vertex(x, y, code, xor) {
        const key = x + 640 * y, flip = xor && lit.has(key);
        place(x, y, code, flip);
        if (flip) lit.delete(key);
        else lit.add(key);
    }
    let x = 0, y = 0;
    for (const row of rows.slice(1)) {
        const [op, u, v] = command(row);
        if (![4, 5, 6, 20, 21, 22, 68, 69, 70].includes(op) ||
            !(u < 1280 && v < 1024) || u % 2 || v % 2) return;
        const a = u / 2, b = v / 2;
        if (!(op & 3)) place(a, b, op);
        else {
            if (op >= 64) [x, y] = [a, b];
            const box = {left: Math.min(x, a), right: Math.max(x, a), bottom: Math.min(y, b),
                top: Math.max(y, b), ends: [x + 640 * y, a + 640 * b]};
            const xor = !!(op & 2), dotted = !!(op & 16);
            if (xor && previous.some(other => ambiguous(box, other))) return;
            previous.push(box);
            if (x !== a || y !== b) {
                const count = gcd(Math.abs(a - x), Math.abs(b - y));
                const dx = (a - x) / count, dy = (b - y) / count;
                const span = Math.max(Math.abs(dx), Math.abs(dy));
                if (span > 24 || (dotted && (span !== 1 || count % 2))) return;
                // Split at lattice points where the error and dash phases reset.
                vertex(x, y, 80, xor);
                for (let left = count; left > 0;) {
                    const steps = Math.min(left, Math.floor(24 / span));
                    if (steps * span > (dotted ? 2 : 1))
                        place(x, y, 256 + (dx * steps + 24) * 49 + dy * steps + 24 + 2401 * dotted);
                    x += dx * steps;
                    y += dy * steps;
                    left -= steps;
                    if (left) place(x, y, 80);
                }
            }
            vertex(a, b, op, xor);
        }
        [x, y] = [a, b];
        if (program.length > 4096) return;
    }
    if (!previous.length) return;
    return {mode: 'plot', lines: rows.map(sourceLine),
        program: String.fromCodePoint(...program, target.packedPrintBase + 96)};
}

// A closed MODE 8 program supplies absolute vertices and palette changes.
// Compile the line error phase into groups of four major-axis steps. The
// font expands each direction/mask, applies the pen and positions the run.
export function compileColourPlot({main, parser, prepared}, refuse) {
    const rows = body(main);
    if (rows[0]?.kind !== 'vdu-mode' || n(rows[0].mode) !== 8 ||
        !rows.some(row => row.kind === 'vdu-plot' || row.body?.some(s => s.kind === 'vdu-plot'))) return;
    const base = target.plotBase, colour = base + 5500, codes = [colour];
    const state = new Map([['@%', 0x90a]]);
    let pen, x = 0, y = 0, draws = 0;
    function place(a, b) {
        codes.push(base + 96 + a % 32, base + 128 + (a >> 5),
            base + 160 + b % 32, base + 192 + (b >> 5));
    }
    function command(row, [op, u, v]) {
        if (row.kind === 'vdu-gcol') {
            if (row.args.length !== 2 || op !== 0 || u < 0 || u > 7)
                refuse(row, 'Expected GCOL 0,0 to GCOL 0,7');
            pen = colour + 1 + u;
            codes.push(pen);
        } else {
            if (![4, 5].includes(op) || u < 0 || u >= 1280 || v < 0 || v >= 1024)
                refuse(row, 'Expected an on-screen MOVE or DRAW');
            const a = u >> 1, b = v >> 1;
            place(a, b);
            codes.push(colour + 9 + (op - 4) * 4 + (u & 1) + 2 * (v & 1));
            if (op === 5) {
                if (!pen) refuse(row, 'Select a GCOL before DRAW');
                draws++;
                const vertical = Math.abs(b - y) > Math.abs(a - x);
                const length = Math.max(Math.abs(a - x), Math.abs(b - y));
                const rise = Math.min(Math.abs(a - x), Math.abs(b - y));
                const major = Math.min(vertical ? y : x, vertical ? b : a);
                const reverse = vertical ? y > b : x > a;
                const start = vertical ? x : y, end = vertical ? a : b;
                const direction = Math.sign(end - start);
                const axis = (vertical ? 2 : 0) + (reverse ? direction > 0 : direction < 0);
                // Half-way ties stay on the starting side in either direction.
                function minor(i) {
                    const step = reverse ? length - i : i;
                    return length ? start + direction * Math.floor((2 * step * rise + length - 1) / (2 * length)) : start;
                }
                for (let i = 0; i <= length; i += 4) {
                    const last = Math.min(length, i + 3);
                    let bits = 1 << (last - i);
                    for (let j = i; j < last; j++)
                        if (minor(j) !== minor(j+1)) bits |= 1 << (j - i);
                    if (vertical) place(minor(i), major + i);
                    else place(major + i, minor(i));
                    codes.push(pen, colour + 32 + (bits === 1 ? 0 : axis * 16) + bits);
                }
            }
            [x, y] = [a, b];
        }
        if (codes.length > 16000) refuse(row, 'Too many coloured strokes');
    }
    const {statement} = createSpecializer(parser.definitions, refuse, null, parser.dataEntries, prepared.lines, command);
    for (const row of rows.slice(1)) {
        if (row.kind === 'end') break;
        if (statement(row, state)) refuse(row, 'Unexpected control transfer in drawing');
    }
    if (!draws) refuse(rows[0], 'Expected at least one DRAW');
    return {mode: 'strokes', lines: rows.map(sourceLine),
        program: String.fromCodePoint(...codes, target.packedPrintBase + 96)};
}

export function decodePlot(glyphs) {
    const coloured = glyphs[0]?.name === 'plotMode8';
    if (!coloured && glyphs[0]?.name !== 'plotMode') throw Error('Missing PLOT canvas');
    const bytes = coloured ? [22, 8] : [12];
    for (const {name, xAdvance, xOffset, yOffset} of glyphs) {
        if (xAdvance) throw Error('Unexpected PLOT advance');
        if (/^plotTile\d+$/.test(name)) continue;
        if (/^plot(Mode|Field[0-3]V\d+)$/.test(name) && !xOffset && !yOffset) continue;
        if (coloured) {
            if (name === 'plotMode8' || /^plotInk[0-7]Run\d+$/.test(name)) continue;
            const pen = /^plotPen([0-7])$/.exec(name);
            if (pen) { bytes.push(18, 0, +pen[1]); continue; }
            const point = /^plotPoint([0-7])$/.exec(name);
            if (!point) throw Error('Invalid colour stroke');
            const bits = +point[1];
            const x = xOffset / 25 + (bits & 1), y = 1022 + yOffset / 25 + ((bits >> 1) & 1);
            bytes.push(25, 4 + (bits >> 2), x & 255, x >> 8, y & 255, y >> 8);
            continue;
        }
        const stroke = /^plotStroke\d+$/.test(name);
        const x = xOffset / 50 + (stroke ? 24 : 0), y = 511 + yOffset / 50;
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= 640 || y < 0 || y >= 512)
            throw Error('PLOT outside screen');
        if (stroke) continue;
        const match = /^plotOp(\d+)(Black)?$/.exec(name);
        if (!match) throw Error('Invalid PLOT instruction');
        if (+match[1] !== 80) bytes.push(25, +match[1], 2*x & 255, x >> 7, 2*y & 255, y >> 7);
    }
    return Uint8Array.from(bytes);
}
