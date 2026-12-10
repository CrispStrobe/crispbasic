// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {runSDL} from './helpers/electron-starter-sdl.mjs';

test('Turtle SDL follows a grid challenge, asks for the next route, then returns to the free drawing', async t => {
    const {text} = await runSDL(t, 'turtle', '', {
        main: true, keys: 'F 90\rgrid\rF 3; R 90; F 5\rnext\r?\rfree\rq\r'
    });
    assert.match(text, /At \(1,1\) North[\s\S]*At \(6,4\) East[\s\S]*On target!/);
    assert.match(text, /Goal \(21,15\)[\s\S]*L 90; F 11; R 90; F 15[\s\S]*X 730 +Y 576 +Angle 0/);
});

test('Turtle SDL renders a 30 by 20 dot grid and removes the entire drawn route on undo', async t => {
    const prefix = 'GRID\r';
    const route = 'F 3; R 90; F 5\r';
    const field = async keys => {
        const {frame} = await runSDL(t, 'turtle', '', {main: true, keys: prefix + keys + 'Q\r', capture: true});
        const width = frame.readInt32LE(18), height = frame.readInt32LE(22);
        const stride = (width * 3 + 3) & ~3;
        const start = frame.readUInt32LE(10);
        const pixels = [];
        let dots = 0;
        for (let row = 0; row < 20; row++) {
            for (let col = 0; col < 30; col++) {
                const cx = Math.floor((176 + 32 * col) * width / 1280);
                const cy = Math.floor((304 + 32 * row) * Math.abs(height) / 1024);
                let bright = false;
                for (let y = cy - 3; y <= cy + 3; y++) {
                    for (let x = cx - 3; x <= cx + 3; x++) {
                        const addr = start + (height > 0 ? y : -height - 1 - y) * stride + x * 3;
                        pixels.push(frame.readUIntLE(addr, 3));
                        if (frame[addr + 1] > 150) bright = true;
                    }
                }
                if (bright) dots++;
            }
        }
        assert.equal(dots, 600);
        return pixels;
    };
    const initial = await field('');
    const drawn = await field(route);
    const undone = await field(route + 'Z\r');
    assert.ok(initial.some((v, i) => v !== drawn[i]));
    assert.deepEqual(undone, initial);
});

test('Turtle SDL accepts the emulated route, including a pen-up leg and a new mark', async t => {
    const {text} = await runSDL(t, 'turtle', '', {main: true,
        keys: 'GRID\rPROCFORWARD(3)\rPROCRIGHT(90)\rPROCFORWARD(5)\rPROCPENUP\rPROCLEFT(90)\rPROCFORWARD(3)\rPROCPENDOWN\rPROCFORWARD(2)\rQ\r'});
    assert.match(text, /At \(6,4\) East[\s\S]*At \(6,7\) North[\s\S]*Pen up +Ink 2 +Lines 2[\s\S]*At \(6,9\) North[\s\S]*Pen down +Ink 2 +Lines 3/);
});
