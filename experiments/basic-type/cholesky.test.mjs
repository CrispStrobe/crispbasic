// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

const demo = readFileSync(new URL('./examples/cholesky.bas', import.meta.url), 'utf8');
const small = demo.replace('sample(2,2)', 'sample(1,1)').replace(/sample\(\) = .+/, 'sample() = 4,4,4,8');
const shape = source => render(compileGrid(source).program);

test('column-first factors respond to a changed diagonal and signed entries', () => {
    assert.ok(shape(demo.replace('29', '38')).endsWith('         3         2         5\r\n'));
    assert.equal(shape(small.replace('4,4,4,8', '4,-4,-4,8')),
        '         2         0\r\n        -2         2\r\n');
});

test('both integer and fixed-point elimination read the preceding live row cell', () => {
    const {program} = compileGrid(small);
    assert.ok(render(program).endsWith('         2         2\r\n'));
    const changed = program.replace('↵A=4↵B=2', '↵A=2↵B=2');
    assert.ok(render(changed).endsWith('         1         3\r\n'));
    const fixed = compileGrid('@%=&2050A\n' + small).program;
    assert.ok(render(fixed).endsWith('   2.00000   2.00000\r\n'));
    const index = fixed.lastIndexOf('MA=A');
    const perturbed = fixed.slice(0, index) + 'B=10000↵A=A+B↵' + fixed.slice(index);
    assert.ok(render(perturbed).endsWith('   2.10000   1.90000\r\n'));
});

test('reject asymmetric, singular and unsupported matrices and altered procedures', () => {
    for (const data of ['4,4,2,8', '4,4,4,4', '4,4,4,3', '4,4,4,7', '4,4,4,256'])
        assert.throws(() => compileGrid(small.replace('4,4,4,8', data)));
    for (const [part, other] of [['balance-=', 'balance+='], ['SQR(balance)', 'ABS(balance)'],
        ['r%=c% TO', 'r%=0 TO'], ['grid(y%,x%)', 'grid(x%,y%)']])
        assert.throws(() => compileGrid(small.replace(part, other)));
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('row-first integer and fixed-point matrices share a single layout', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/cholesky_decomposition.bas'), 'utf8');
    const text = shape(source);
    assert.equal(text.split('\r\n').length, 9);
    assert.ok(text.endsWith('   9.89949   1.62455   1.84971   1.39262\r\n'));
    assert.throws(() => compileGrid(source.replace('s +=', 's -=')));
});
