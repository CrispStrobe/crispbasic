// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileFixture, discoverCorpus, isAssemblyFixture} from '../../scripts/audit-corpus.mjs';
import {CompileError, compileSource} from '../../src/compiler/index.mjs';
import {prepareSource} from '../../src/source.mjs';

// Fixed bytes from the BBCSDL references in
// validation/ide-inline-if-20261204/corrected-full-parity/corpus-audit.json.
// Interpreter corpus entries already carry their expected text and exit status.
const expected = new Map([
    ['file:examples/compiler/targets/compact.bas', 'CrispBASIC target qualification\r\n        55\r\n        -3\r\n        -2\r\n'],
    ['file:tests/fixtures/compact-cross.bas', 'ARRAY 42,0\r\nQUERY 1,3,42\r\nARITH -12,-22,-85,-3,-2\r\n' +
        'MUL -2.14540314E9,2.14540314E9\r\n7FFFFFFF\r\n80000000\r\nSHIFT -2\r\nLOOP 6\r\nFMT     x\r\n  y\x1fAB3\r\n'],
    // Standalone font examples checked against the shipped BBCSDL interpreter.
    ['file:experiments/basic-type/examples/balance.bas', "-2500\r\n10001\r\n"],
    ['file:experiments/basic-type/examples/branch.bas', "Three digits\r\nArea = 144\r\n"],
    ['file:experiments/basic-type/examples/countdown.bas', "5 4 3 2 1 GO\r\n2 4 6 8 10 DONE\r\n"],
    ['file:experiments/basic-type/examples/diamond.bas', "    *\r\n   ***\r\n  *****\r\n *******\r\n*********\r\n *******\r\n  *****\r\n   ***\r\n    *\r\n"],
    ['file:experiments/basic-type/examples/fibonacci.bas', "0\r\n1\r\n1\r\n2\r\n3\r\n5\r\n8\r\n"],
    ['file:experiments/basic-type/examples/fibonacci_limit.bas', "0\r\n1\r\n1\r\n2\r\n3\r\n5\r\n8\r\n13\r\n21\r\n34\r\n55\r\n89\r\n144\r\n233\r\n377\r\n610\r\n987\r\n"],
    ['file:experiments/basic-type/examples/fizzbuzz.bas', "1\r\n2\r\nFizz\r\n4\r\nBuzz\r\nFizz\r\n7\r\n8\r\nFizz\r\nBuzz\r\n11\r\nFizz\r\n13\r\n14\r\nFizzBuzz\r\n"],
    ['file:experiments/basic-type/examples/ledger.bas', "Owed: -275\r\nOwed: -25\r\nPaid: 225\r\n"],
    ['file:experiments/basic-type/examples/primes.bas', "2\r\n3\r\n5\r\n7\r\n11\r\n13\r\n17\r\n19\r\n"],
    ['file:experiments/basic-type/examples/screen.bas', "\f\u001f\u0002\u0000GRID\r\n\u001f\u0001\u0001*\u001f\u0005\u0001*\u001f\u0002\u0002*\u001f\u0004\u0002*\u001f\u0003\u0003*\u001f\u0003\u0003*\u001f\u0004\u0004*\u001f\u0002\u0004*\u001f\u0005\u0005*\u001f\u0001\u0005*\u001f\u0003\u0003O"],
    ['file:experiments/basic-type/examples/squares.bas', "1 x 1 = 1\r\n2 x 2 = 4\r\n3 x 3 = 9\r\n4 x 4 = 16\r\n5 x 5 = 25\r\n6 x 6 = 36\r\n7 x 7 = 49\r\n8 x 8 = 64\r\n"],
    ['file:experiments/basic-type/examples/switches.bas', "Lamp 2\r\nLamp 3\r\nLamp 4\r\nLamp 8\r\nLamp 9\r\nLamp 10\r\n"],
    ['file:experiments/basic-type/examples/total.bas', "1 -> 1\r\n2 -> 3\r\n3 -> 6\r\n4 -> 10\r\n5 -> 15\r\nTotal = 15\r\n"],
    ['file:experiments/basic-type/examples/triangle.bas', "*\r\n**\r\n***\r\n****\r\n"],
    ['compiler:FOR WHILE REPEAT and CASE', 'twenty\r\n        2060\r\n'],
    ['compiler:FOR post-test entry and evaluated bounds', '         1         2         3\r\n         5\r\n'],
    ['compiler:empty program', ''],
    ['interpreter:Latin-1 string bytes'],
    ['interpreter:explicit program exit'],
    ['interpreter:empty source']
]);

export async function discoverEmCorpus(target) {
    const programs = [], refusals = [];
    for (const {id, source, filename, sourcePath, text, exitCode} of await discoverCorpus()) {
        const {sourceMap} = prepareSource(source, {filename});
        let emitted;
        try {
            emitted = compileSource(source, {filename, target});
        } catch (error) {
            if (!(error instanceof CompileError) || expected.has(id)) throw error;
            const diagnostic = error.diagnostics[0];
            if (isAssemblyFixture(sourcePath) || id === 'file:examples/electron-starter/intro.bas' ||
                id === 'file:examples/compiler/interactive-function-key.bas') {
                // Require the exact reviewed diagnostic and position for these
                // machine/host-specific examples, including the SDL launcher
                // and function-key expansion's guarded VDU status byte.
                const reviewed = compileFixture({id, filename, source}, {target});
                assert.equal(reviewed.status, 'expected-refusal', id);
                assert.deepEqual(diagnostic, reviewed.diagnostics[0], id);
            } else if (id === 'file:validation/electron-starter-followup-20261210/memory/keyboard-probe.bas') {
                // The BASIC II probe reads TOP; compact EM has no interpreter memory image.
                assert.equal(diagnostic.code, 'forbidden-feature', id);
                assert.equal(diagnostic.line, 19, id);
                assert.equal(diagnostic.basicLine, 190, id);
                assert.equal(diagnostic.column, 8, id);
                assert.ok(diagnostic.message.includes('direct interpreter memory access'), id);
            } else if (id === 'file:validation/electron-starter-followup-20261210/memory/solver-probe.bas') {
                // The other probe allocates a raw queue before reading TOP.
                assert.equal(diagnostic.code, 'unsupported-memory-profile', id);
                assert.equal(diagnostic.line, 3, id);
                assert.equal(diagnostic.basicLine, 30, id);
                assert.equal(diagnostic.column, 6, id);
                assert.ok(diagnostic.message.includes('DIM of a memory block'), id);
            } else {
                assert.ok(['target-profile', 'target-precision', 'unsupported-graphics-target'].includes(diagnostic.code),
                    `${id}: unexpected refusal ${diagnostic.code}`);
            }
            assert.equal(diagnostic.filename, filename, id);
            assert.ok(Object.hasOwn(sourceMap, diagnostic.basicLine), id);
            assert.equal(sourceMap[diagnostic.basicLine], diagnostic.line, id);
            assert.ok(Number.isInteger(diagnostic.column) && diagnostic.column > 0, id);
            refusals.push({id, filename, sourcePath, sourceSha256: createHash('sha256').update(source).digest('hex'), diagnostic});
            continue;
        }
        assert.ok(expected.has(id), `${id}: add a fixed output for newly admitted compact source`);
        assert.deepEqual(emitted.sourceMap, sourceMap, id);
        assert.equal(emitted.metadata.filename, filename, id);
        const stdout = expected.get(id) ?? text;
        assert.equal(typeof stdout, 'string', `${id}: missing fixed stdout`);
        programs.push({name: id, source, filename, sourcePath, stdout, stderr: '', status: exitCode ?? 0});
    }
    assert.deepEqual(programs.map(program => program.name).sort(), [...expected.keys()].sort());
    return {programs, refusals};
}
