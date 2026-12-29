// SPDX-License-Identifier: BSD-3-Clause
// Text and a small graphics preview for the interpreter's raw VDU stream.
// Keep the original bytes available for exact replay or a different renderer.
const widths = [0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,5,0,0,1,9,8,5,0,0,4,4,0,2];
import target from './target.json' with {type: 'json'};
const {colours} = target;
// Numeric graphics labels use the font's five-column cell on an eight-pixel pitch.
const digits = [
    [14,17,19,21,25,17,14], [4,12,4,4,4,4,14], [14,17,1,6,8,16,31],
    [30,1,1,14,1,1,30], [2,6,10,18,31,2,2], [31,16,16,30,1,1,30],
    [6,8,16,30,17,17,14], [31,1,2,4,8,8,8], [14,17,17,14,17,17,14],
    [14,17,17,15,1,2,12],
];
const word = (lo, hi) => (lo | hi << 8) << 16 >> 16;
function palette(n) {
    return colours[n] ?? 'rgb(' + [(n & 7) * 36, ((n >> 3) & 7) * 36, ((n >> 6) & 3) * 85].join(',') + ')';
}

export function displayVDU(bytes, canvas) {
    let x = 0, y = 0, ink, paper, pen, penIndex, ctx, drawText = false;
    let background = '#000', gx = 0, gy = 0, ox = 0, oy = 0, w = 640, h = 512;
    let rows = [], coloured = false, thickness = 1, defaultScreen = true;
    const unsupported = new Set(), custom = new Map();
    function surface() {
        if (!ctx && canvas) {
            canvas.width = w;
            canvas.height = h;
            ctx = canvas.getContext('2d', {alpha: false});
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, w, h);
            ctx.font = '14px "CrispBASIC Font", monospace';
        }
        return ctx;
    }
    function mode(width, height, flags = 0) {
        if (width < 1 || height < 1 || width > 2048 || height > 2048) {
            unsupported.add('screen size');
            return;
        }
        background = flags & 128 ? '#fff' : '#000';
        w = width;
        h = height;
        ctx = undefined;
        ink = paper = pen = penIndex = undefined;
        defaultScreen = false;
        thickness = 1;
        custom.clear();
        x = y = gx = gy = ox = oy = 0;
        rows = [];
        drawText = false;
    }
    function plot(args) {
        const [op, xl, xh, yl, yh] = args;
        const x0 = gx, y0 = gy;
        gx = (op & 4 ? ox : gx) + word(xl, xh);
        gy = (op & 4 ? oy : gy) + word(yl, yh);
        if (!(op & 3) || !surface()) return;
        const ax = Math.floor(x0 / 2), ay = h - 1 - Math.floor(y0 / 2);
        const bx = Math.floor(gx / 2), by = h - 1 - Math.floor(gy / 2);
        ctx.fillStyle = ctx.strokeStyle = (op & 3) === 3 ? '#000' : (pen ?? '#fff');
        ctx.globalCompositeOperation = (op & 3) === 2 ? 'difference' : 'source-over';
        switch (op & ~7) {
        case 0: case 8: case 16: case 24: {
            const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
            const length = Math.max(dx, dy);
            const size = op & 16 ? 1 : thickness;
            if (size === 2 && !(op & 24) && (!dx || !dy)) {
                ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), dx + size, dy + size);
                break;
            }
            let px = ax, py = ay, error = length / 2;
            for (let i = 0; i <= length; i++) {
                if (!(op & 8 && i === length) && !(op & 16 && i % 2))
                    ctx.fillRect(px, py, size, size);
                error -= Math.min(dx, dy);
                if (dx >= dy || error < 0) px += Math.sign(bx - ax);
                if (dy > dx || error < 0) py += Math.sign(by - ay);
                if (error < 0) error += length;
            }
            break;
        }
        case 64: ctx.fillRect(bx, by, 1, 1); break;
        case 96:
            // RECTANGLE FILL supplies a relative width and height in graphics units.
            if (op === 97 && bx > ax && by < ay) {
                ctx.fillRect(ax, by + 1, bx - ax, ay - by);
                break;
            }
            ctx.fillRect(Math.min(ax,bx), Math.min(ay,by), Math.abs(bx-ax)+1, Math.abs(by-ay)+1);
            break;
        default: unsupported.add('PLOT ' + op);
        }
        ctx.globalCompositeOperation = 'source-over';
    }
    for (let i = 0; i < bytes.length; i++) {
        const code = bytes[i];
        if (code >= 32) {
            const char = String.fromCharCode(code);
            if (drawText) {
                if (surface()) {
                    ctx.fillStyle = pen ?? '#fff';
                    if (code >= 48 && code <= 57) {
                        const left = Math.floor(gx/2), top = h - 1 - Math.floor(gy/2);
                        digits[code - 48].forEach((bits, row) => {
                            for (let col = 0; col < 5; col++)
                                if (bits & (16 >> col)) ctx.fillRect(left + col, top + row, 1, 1);
                        });
                    } else if (char !== ' ') ctx.fillText(char, gx / 2, h - gy / 2);
                }
                gx += 16;
            } else {
                const row = rows[y] ??= [];
                row[x++] = {char, ink, paper};
            }
            continue;
        }
        const count = widths[code];
        if (i + count >= bytes.length) { unsupported.add('incomplete VDU ' + code); break; }
        const args = bytes.subarray(i+1, i+count+1);
        i += count;
        const [a,b,c,d,e] = args;
        switch (code) {
        case 0: case 6: case 7: break;
        case 4: drawText = false; break;
        case 5:
            // Use light paper for a fresh graphics text surface with black labels.
            if (defaultScreen && !ctx && pen === undefined) {
                background = '#fff';
                pen = '#000';
            }
            drawText = true;
            break;
        case 8: x = Math.max(0, x-1); break;
        case 9: x++; break;
        case 10: y++; break;
        case 11: y = Math.max(0, y-1); break;
        case 12: x = y = 0; rows = []; break;
        case 13: x = 0; break;
        case 16: if (ctx) { ctx.fillStyle = '#000'; ctx.fillRect(0,0,w,h); } break;
        case 17:
            if (a & 128) paper = palette(a & 127);
            else ink = palette(a);
            coloured = true;
            break;
        case 18:
            if (a) unsupported.add('GCOL ' + a);
            penIndex = b;
            pen = custom.get(b) ?? palette(b);
            break;
        case 19:
            custom.set(a, b === 16 ? 'rgb(' + [c,d,e].join(',') + ')' : palette(b));
            if (penIndex === a) pen = custom.get(a);
            break;
        case 20: ink = paper = pen = penIndex = undefined; custom.clear(); break;
        case 22: mode(640, 512); break;
        case 23:
            if (a === 22) mode(word(b,c), word(d,e), args[8]);
            else if (a === 23 && [1, 2].includes(word(b,c)) && args.slice(3).every(v => !v))
                thickness = word(b,c);
            else if (a !== 1) unsupported.add('VDU 23,' + a);
            break;
        case 25: plot(args); break;
        case 29: ox = word(a,b); oy = word(c,d); break;
        case 30: x = y = 0; break;
        case 31: x = a; y = b; break;
        default: unsupported.add('VDU ' + code);
        }
    }
    // Preserve spaces and blank lines, including a final LF. Group runs of
    // equal colour instead of producing one DOM element per character.
    const runs = [];
    let last;
    function put(char, fg, bg) {
        if (!last || fg !== last.fg || bg !== last.bg) {
            last = {fg, bg, text: ''};
            runs.push(last);
        }
        last.text += char;
    }
    const length = Math.max(rows.length, y + 1);
    for (let j = 0; j < length; j++) {
        if (j) put('\n');
        for (const cell of rows[j] ?? []) put(cell?.char ?? ' ', cell?.ink, cell?.paper);
    }
    return {runs, text: runs.map(r => r.text).join(''), graphics: !!ctx, coloured,
        unsupported: [...unsupported]};
}

export function renderConsole(bytes, output, canvas) {
    const display = displayVDU(bytes, canvas);
    canvas.hidden = !display.graphics;
    output.hidden = display.graphics && !display.text;
    if (!display.coloured) output.textContent = display.text;
    else {
        const fragment = document.createDocumentFragment();
        for (const {text, fg, bg} of display.runs) {
            const span = document.createElement('span');
            span.style.color = fg ?? '#fff';
            span.style.backgroundColor = bg ?? '#000';
            span.textContent = text;
            fragment.append(span);
        }
        output.replaceChildren(fragment);
    }
    return display;
}
