// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid, screenText} from './runner.mjs';
import {render} from './test-shape.mjs';

const demo = readFileSync(new URL('./examples/lu.bas', import.meta.url), 'utf8');

test('upper matrix reads the stored lower multiplier after export', () => {
    const {program} = compileGrid(demo);
    const changed = program.replace('MA=A', 'B=12500↵A=A+B↵MA=A');
    const before = render(program);
    assert.ok(before.includes('0.50000, 1.00000'));
    assert.ok(before.includes('0.00000, -1.00000'));
    assert.equal(render(changed), before.replace('0.50000', '0.62500').replace('-1.00000', '-2.00000'));
});

test('LU changes the permutation and rejects singular inputs or changed algorithms', () => {
    const text = render(compileGrid(demo.replace('a=2', 'a=8')).program);
    assert.ok(text.includes('0.00000, 6.50000'));
    assert.ok(text.endsWith('Permutation\r\n1.00000, 0.00000\r\n0.00000, 1.00000\r\n\r\n'));
    for (const [part, other] of [['b=3', 'b=4'], ['c>a', 'c<a'], ['d-m*b', 'd+m*b'], ['SWAP b,d', 'SWAP b,a']])
        assert.throws(() => compileGrid(demo.replace(part, other)));
});

test('only an empty final CRLF may follow 48 visible rows', () => {
    const full = 'X\r\n'.repeat(48);
    const output = render('WIDE:' + 'PRINT "X"↵'.repeat(48) + 'PRINT');
    assert.equal(output, full + '\r\n');
    assert.equal(screenText(Buffer.from(output)), 'X\n'.repeat(48) + '\n');
    for (const suffix of ['X', '\r\nX', '\r\n\r\n'])
        assert.throws(() => screenText(Buffer.from(full + suffix)), /screen|overflow/);
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('pivoted LU preserves all six matrices and the trailing blank line', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/lu_decomposition.bas'), 'utf8');
    const text = render(compileGrid(source).program);
    assert.equal(text.split('\r\n').length, 34);
    assert.ok(text.includes('0.00000, 0.00000, -3.47500, 5.68750'));
    assert.ok(text.endsWith('0.00000, 0.00000, 0.00000, 1.00000\r\n\r\n'));
    for (const [part, other] of [['> m%', '< m%'], ['p() . a()', 'a() . p()'], ['s +=', 's -='],
        ['&102050A', '&102040A']]) {
        const mutant = source.replace(part, other);
        assert.notEqual(source, mutant);
        assert.throws(() => compileGrid(mutant));
    }
});
