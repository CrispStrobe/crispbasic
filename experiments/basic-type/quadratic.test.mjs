// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

const demo = readFileSync(new URL('./examples/quadratic.bas', import.meta.url), 'utf8');

test('changing c after export recomputes the discriminant, square root and quotient', () => {
    const {program} = compileGrid(demo);
    assert.equal(render(program), 'Smaller root = 0.667\r\n');
    const changed = program.replace('B=4↵B=B+B', 'B=5↵B=B+B');
    assert.equal(render(changed), 'Smaller root = 1.000\r\n');
    assert.equal(render(compileGrid(demo.replace('b=-8', 'b=-7')).program), 'Smaller root = 1.000\r\n');
});

test('reject degenerate equations, inexact roots and altered operators', () => {
    for (const [part, replacement] of [['a=3', 'a=0'], ['c=4', 'c=3'], ['c=4', 'c=8'],
        ['-SQR', '+SQR'], ['4*a*c', '4*a*b'], ['2*a', '2*c'], ['&2030A', '&2040A']])
        assert.throws(() => compileGrid(demo.replace(part, replacement)), replacement);
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('circle tangencies and the two affine coordinates run in one layout', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/problem_of_apollonius.bas'), 'utf8');
    const {program} = compileGrid(source);
    assert.equal(render(program), 'Internal: x = 2.000, y = 0.833, r = 1.167\r\n' +
        'External: x = 2.000, y = 2.100, r = 3.900\r\n');
    const equal = compileGrid(source.replace('.r = 2', '.r = 1'));
    assert.equal(render(equal.program), 'Internal: x = 2.000, y = 1.500, r = 1.500\r\n' +
        'External: x = 2.000, y = 1.500, r = 3.500\r\n');
    for (const [part, replacement] of [['- SQR', '+ SQR'], ['c.r * w', 'c.r + w'], ['.r = 2', '.r = 4']]) {
        const mutant = source.replace(part, replacement);
        assert.notEqual(source, mutant);
        assert.throws(() => compileGrid(mutant), replacement);
    }
});
