// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import test from 'node:test';
import {prepareSource} from '../src/source.mjs';

const root = new URL('../examples/electron-starter/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
const known = ['intro', 'keyboard', 'sketch', 'piano', 'dodgems', 'biorhythms', 'clock', 'gomoku',
    'message', 'patterns', 'marslander', 'bugzap', 'island', 'planets', 'greeter', 'rivergame', 'turtle', 'solver'];

test('starter manifest covers every identified activity exactly once without inventing the nineteenth', async () => {
    assert.equal(manifest.license, 'BSD-3-Clause');
    assert.equal(manifest.historicalInventory.advertisedCount, 19);
    assert.equal(manifest.historicalInventory.identifiedCount, 18);
    assert.equal(manifest.historicalInventory.reconciled, false);
    assert.deepEqual(manifest.programs.map(p => p.id).sort(), known.slice().sort());
    assert.deepEqual((await readdir(root)).filter(p => p.endsWith('.bas')).sort(), known.map(p => p + '.bas').sort());
    assert.equal(manifest.targets['original-electron'], 'unqualified');
});

for (const program of manifest.programs) test(`${program.id}: source, specification and licence survive source preparation`, async () => {
    assert.equal(program.file, `${program.id}.bas`);
    const source = await readFile(new URL(program.file, root), 'utf8');
    assert.match(source, /^REM SPDX-License-Identifier: BSD-3-Clause\r?\n/);
    assert.match(source, /^PROCmain\r?\nEND$/m);
    assert.match(source, /^DEF PROCmain\b/m);
    assert.ok(prepareSource(source, {filename: program.file}).lines.length > 10);
    assert.ok((await readFile(new URL(program.specification, root), 'utf8')).length > 100);
});
