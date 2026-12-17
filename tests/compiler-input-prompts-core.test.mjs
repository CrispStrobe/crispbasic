// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {CompileError, compileSource} from '../src/compiler/index.mjs';

test('SPC and TAB inside INPUT continue to fail closed with unsupported-print-format', () => {
    for (const bad of ['INPUT SPC(2); A\n', 'INPUT TAB(5); A\n']) {
        assert.throws(
            () => compileSource(bad, {target: 'native'}),
            err => err instanceof CompileError && err.code === 'unsupported-print-format'
        );
    }
});

test('INPUT subscript analysis checks arguments at repeated calls to the same routine', () => {
    const source = [
        'DIM a%(0)',
        'INPUT a%(FNpass(0)+FNpass(FNread))',
        'END',
        'DEF FNpass(n%) = n%',
        'DEF FNread',
        'INPUT z%',
        '=0'
    ].join('\n');
    assert.throws(() => compileSource(source), error =>
        error.code === 'reentrant-input' && error.line === 2);
    assert.doesNotThrow(() => compileSource(source.replace('INPUT z%', 'z%=0')));
});
