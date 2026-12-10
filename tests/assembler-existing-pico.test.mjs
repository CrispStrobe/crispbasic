// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {crispBasicPicoProgram} from '../pico/picobb-library.mjs';

test('PicoBB on RP2040 returns R0 twice, then stores R1 into a BASIC buffer', async () => {
    const [lock, uf2, listing, {runCrispBasicOnEmulatedPico}] = await Promise.all([
        readFile(new URL('../pico/picobb.lock.json', import.meta.url), 'utf8'),
        readFile(process.env.PICOBB_UF2),
        readFile(new URL('../examples/assembler/pico/thumb.bas', import.meta.url), 'utf8'),
        import(pathToFileURL(resolve(process.env.BRICKWRIGHT, 'scripts/lib/crispbasic-picobb-rp2040.mjs')))
    ]);
    assert.equal(createHash('sha256').update(uf2).digest('hex'), JSON.parse(lock).firmware.flash.sha256);
    for (const n of [2, 5]) {
        const source = listing.replace('n%=2', 'n%=' + n);
        const run = runCrispBasicOnEmulatedPico({uf2, source});
        assert.equal(run.finished, true, run.programOutput);
        assert.deepEqual(run.commands, crispBasicPicoProgram(source).commands);
        assert.deepEqual(run.programOutput.trim().split(/\r?\n/).map(s => s.trim()),
            [String(40 + n), String(70 + n), '12345678']);
    }
});
