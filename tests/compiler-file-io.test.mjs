// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import assert from 'node:assert/strict';
import {CompileError, compileSource} from '../src/compiler/index.mjs';
import {listCompilerTargets} from '../src/compiler-targets.mjs';

const sample = 'f% = OPENOUT("test.bin")\nBPUT#f%, 65\nCLOSE#f%\nEND\n';

test('opt-in allowFileIO emits only on hosted filesystem targets and refuses MCUs, Brickwright, and compact C89', () => {
    for (const target of listCompilerTargets()) {
        const hosted = target.id === 'native' || target.id === 'wasm32-wasi' || /^(?:linux|macos|windows)-/.test(target.id);
        if (hosted && target.numericProfile !== 'portable-integer') {
            const result = compileSource(sample, {target: target.id, allowFileIO: true});
            assert.match(result.c, /#define CB_HAS_FILE_IO 1/);
        } else {
            assert.throws(() => compileSource(sample, {target: target.id, allowFileIO: true, filename: 'fio.bas'}), error =>
                error instanceof CompileError && error.code === 'unsupported-file-io');
        }
    }
});

test('file I/O is opt-in on every compiler target', () => {
    for (const target of listCompilerTargets()) {
        assert.throws(() => compileSource(sample, {target: target.id, filename: 'fio.bas'}), error =>
            error instanceof CompileError && error.code === 'unsupported-file-io');
    }
});

test('unqualified PRINT# and INPUT# records fail at their source location even with file I/O enabled', () => {
    for (const statement of ['PRINT#1, 42, "hello", 3.5', 'INPUT#1, number%, text$']) {
        for (const target of listCompilerTargets()) {
            for (const allowFileIO of [false, true]) {
                assert.throws(() => compileSource(`PRINT "before"\n  ${statement}\n`, {
                    target: target.id, allowFileIO, filename: 'records.bas'
                }), error => error instanceof CompileError && error.code === 'unsupported-file-io' &&
                    error.line === 2 && error.column === 3);
            }
        }
    }
});

test('enabling hosted file I/O preserves console-only generated C', () => {
    const source = 'PRINT "console":END\n';
    assert.equal(compileSource(source).c, compileSource(source, {allowFileIO: true}).c);
});
