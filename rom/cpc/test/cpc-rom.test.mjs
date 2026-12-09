// SPDX-License-Identifier: BSD-3-Clause
// CrispBASIC CPC on the Open CPC firmware, on the floooh/chips CPC 6128 core,
// with no Amstrad or Locomotive ROM. Needs:
//   BW_CHIPS      directory with bw-chips.mjs (CrispStrobe/chips, bw-web, dist/web)
//   CPC_FIRMWARE  build/cpc-firmware.rom of CrispStrobe/open-cpc-firmware
//   CPC_FONT      font/charset.bin of the same repository
// and rom/cpc/build.sh to have built build/crispbasic-cpc.rom.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bootCrispBasic} from './harness.mjs';

for (const name of ['BW_CHIPS', 'CPC_FIRMWARE', 'CPC_FONT']) {
    if (!process.env[name]) throw new Error(`${name} is required (see the header of this file)`);
}

test('boots to its banner and prompt', async () => {
    const m = await bootCrispBasic();
    m.run(50);
    const lines = m.text().split('\n');
    assert.equal(lines[0], 'CrispBASIC CPC (from BBCZ80 5)');
    assert.equal(lines[1], '(C) Copyright R.T.Russell 2025');
    assert.equal(lines[2], '>');
});

test('runs typed statements and a numbered program', async () => {
    const m = await bootCrispBasic();
    m.run(50);
    for (const line of ['PRINT 6*7', '10 FOR I=1 TO 3', '20 PRINT "BRICK";I*I', '30 NEXT', 'RUN']) await m.type(line);
    m.run(40);
    const screen = m.text();
    assert.match(screen, /^ +42$/m);
    for (const value of ['BRICK1', 'BRICK4', 'BRICK9']) assert.match(screen, new RegExp(`^${value}$`, 'm'));
});

test('MOVE and DRAW reach the firmware graphics', async () => {
    const m = await bootCrispBasic();
    m.run(50);
    await m.type('MOVE 0,0:DRAW 639,399');
    m.run(20);
    const px = (x, y) => {
        const row = 199 - y;
        const b = m.M.HEAPU8[m.M._bw_ram_ptr(m.h) + 3 * 0x4000 + (row & 7) * 0x800 + (row >> 3) * 80 + (x >> 2)];
        return (b >> (7 - (x & 3))) & 1;
    };
    for (const [x, y] of [[0, 0], [160, 100], [319, 199]]) assert.equal(px(x, y), 1, `pixel ${x},${y}`);
});

test('Escape stops a running program', async () => {
    const m = await bootCrispBasic();
    m.run(50);
    await m.type('10 GOTO 10');
    await m.type('RUN');
    m.run(20);
    await m.press(3, 10);   // chips: ESC is key code 3
    m.run(20);
    assert.match(m.text(), /^Escape$/m);
});
