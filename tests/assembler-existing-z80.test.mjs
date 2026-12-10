// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bootCrispBasic} from '../rom/cpc/test/harness.mjs';

// Explicit integration suite. Missing machine or interpreter inputs fail the run.
const board = file => pathToFileURL(resolve(process.env.BW_BOARD, file));
const [com, ccpBdos, bios, {BbcZ80Runner}, {Z80Machine, CPM64K}, {createCpmSystem}] = await Promise.all([
    readFile(process.env.BBCZ80_COM), readFile(board('roms/cpm/cpm22-64k.bin')), readFile(board('roms/cpm/bios.bin')),
    import(board('src/bbc-z80-runner.js')), import(board('src/z80-machine.js')), import(board('src/cpm-system.js'))
]);

function onCpm(source) {
    let out = '';
    const sys = createCpmSystem({ccpBdos, bios, Z80Machine, CPM64K, files: {'BBCBASIC.COM': com},
        onSerial: byte => { out += String.fromCharCode(byte); }});
    function waitFor(prompt, mark) {
        for (let i = 0; i < 4_000_000; i++) {
            sys.step();
            if (out.length > mark && out.endsWith(prompt)) return;
        }
        throw new Error('CP/M prompt timeout. Last output ' + JSON.stringify(out.slice(-160)));
    }
    waitFor('A>', 0);
    for (const line of ['BBCBASIC', ...source.trim().split(/\r?\n/), 'RUN']) {
        const mark = out.length;
        sys.sendText(line + '\r');
        waitFor('>', mark);
        if (line === 'RUN') return out.slice(mark, -1).replace(/^RUN\r?\n/, '');
    }
}

async function onCpc(source) {
    const machine = await bootCrispBasic({capture: true});
    machine.run(50);
    const enter = line => {
        machine.feed(line + '\n');
        for (let i = 0; i < 400 && !machine.idle(); i++) machine.run(1);
        assert.ok(machine.idle(), 'CPC prompt timeout on ' + line);
    };
    for (const line of source.trim().split(/\r?\n/)) enter(line);
    machine.clearOut();
    enter('RUN');
    return Buffer.from(machine.out).toString('latin1').replace(/>$/, '');
}

function onRunner(source) {
    const runner = new BbcZ80Runner({com});
    runner.start(source, {maxSteps: 4_000_000});
    let result;
    do { result = runner.pump(); } while (!result.done);
    assert.equal(result.reason, 'ok');
    return runner.programOutput;
}

for (const run of [onRunner, onCpm, onCpc]) {
    for (const n of [6, 9]) {
        for (const name of ['multiply', 'table']) {
            test(`${run.name} / ${name} with n%=${n}`, async () => {
                const file = new URL(`../examples/assembler/z80/${name}.bas`, import.meta.url);
                const source = (await readFile(file, 'utf8')).replace('n%=6', 'n%=' + n);
                const output = await run(source);
                const expected = name === 'multiply' ? [7 * n] : Array.from({length: 8}, (_, i) => (i + 1) * n);
                assert.deepEqual(output.trim().split(/\r?\n/).map(line => line.trim()), expected.map(String));
            });
        }
    }
}
