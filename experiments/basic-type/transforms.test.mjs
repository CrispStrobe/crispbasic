// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {join} from 'node:path';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileGrid} from './runner.mjs';
import {compileTransforms} from './transforms.mjs';
import {render} from './test-shape.mjs';
import {numberText} from './numeric-format.mjs';
import target from './target.json' with {type: 'json'};

const compile = source => compileTransforms(parseCompilerSource(source));
const cp = String.fromCodePoint;
const example = readFileSync(new URL('./examples/vectors.bas', import.meta.url), 'utf8');

test('signed components and the norm selector stay live in the exported font', () => {
    const {program, mode} = compileGrid(example);
    assert.equal(mode, 'vector');
    const original = 'Length of a = 5\r\nLength of b = 3.74165739\r\nDot product = -10\r\n';
    assert.equal(render(program), original);
    const base = target.dotBase;
    assert.equal(render(program.replace(cp(base + 2), cp(base + 1))), original.replace('= 5', '= 25'));
    // Change the right factor of the last product from 3 to -2 and
    // change the left factor from 0 to 4, leaving both norms untouched.
    const left = base + 3 + target.dotLimit, right = left + 2 * target.dotLimit + 1;
    const altered = program.replace(cp(left, right + 3), cp(left + 4, right - 2));
    assert.equal(render(altered), original.replace('-10', '-18'));
});

test('dot products reach both signed bounds, clear between fields and reject overflow', () => {
    const source = `DIM v(3),w(3)
v()=7,7,7,7
w()=-7,-7,-7,-7
PRINT ;v(0)*w(0)+v(1)*w(1)+v(2)*w(2)+v(3)*w(3)
PRINT ;v(0)*v(0)+v(1)*v(1)+v(2)*v(2)+v(3)*v(3)
PRINT ;MOD(w())`;
    assert.equal(render(compile(source).program), '-196\r\n196\r\n14\r\n');
    for (const bad of [source.replace('-7', '-8'), source.replace('v(0)', 'v(4)'),
        source.replace('w(3)\nPRINT ;v(0)*v', 'w(3)+v(0)*w(1)\nPRINT ;v(0)*v'),
        source.replace('MOD(w())', 'SUM(w())'), source.replace('PRINT ;MOD', 'PRINT MOD')])
        assert.equal(compile(bad), undefined);
});

test('the source matrix determines the signs and permutation of a four-component product', () => {
    const source = `DIM x(3),y(3)
x()=2,3,4,5
y()=1,2,-1,0
PROCmix(x(),y())
PRINT FNdescribe(x())
END
DEF PROCmix(u(),v())
LOCAL coef()
DIM coef(3,3)
coef()=v(0),v(1),v(2),v(3),v(1),v(2),v(3),v(0),v(2),v(3),v(0),v(1),v(3),v(0),v(1),v(2)
u()=coef().u()
ENDPROC
DEF FNdescribe(p())
LOCAL k%,desc$
desc$="("
FOR k%=0 TO 3:desc$+=STR$(p(k%))+", ":NEXT
=LEFT$(LEFT$(desc$))+")"`;
    assert.equal(render(compile(source).program), '(4, 6, 12, 6)\r\n');
    assert.equal(render(compile(source.replace('=v(0),', '=-v(0),')).program), '(0, 6, 12, 6)\r\n');
    assert.equal(compile(source.replace('coef().u()', 'u().coef()')), undefined);
    assert.equal(compile(source.replace('=v(0),', '=v(4),')), undefined);
});

test('the three radix-two stages combine signed and complex intermediate values', () => {
    const base = target.fftBase;
    // A single output bin of an impulse. The bin and both operands of
    // every butterfly are separate characters in the exported program.
    const pair = (x, y) => cp(base + 3, base + x, base + y);
    const half = (a, b, c, d) => cp(base + 5) + pair(a, c) + pair(b, d);
    const end = cp(target.packedPrintBase + 96);
    const signal = half(0, 0, 0, 0) + half(1, 0, 0, 0);
    assert.equal(render(cp(base + 9) + signal + end), '  0.707107, -0.707107');
    assert.equal(render(cp(base + 13) + signal + end), ' -0.707107,  0.707107');
    assert.equal(render(cp(base + 9) + half(1, 0, 1, 0) + half(0, 0, 0, 0) + end), '         0,         0');
});

// Keep the external source in its own checkout. Compare the three-stage
// implementation with independent direct DFT sums for every binary input.
const corpus = process.env.CRISP_FONT_CORPUS;
if (corpus) test('all eight FFT bins for each of the 256 binary input vectors', () => {
    const source = readFileSync(join(corpus, 'tier2-copyleft/rosettacode-bbc-basic/fast_fourier_transform.bas'), 'utf8');
    for (const [from, to] of [['S%*2', 'S%*3'], ['COS(', 'SIN('], ['+ t.i#', '- t.i#'],
        ['c.r#*d.r#', 'c.r#*d.i#'], ['&60A', '&50A'], ['DATA 1', 'DATA 2']]) {
        assert.ok(source.includes(from));
        assert.equal(compile(source.replace(from, to)), undefined);
    }
    for (let mask = 0; mask < 256; mask++) {
        const samples = [...mask.toString(2).padStart(8, '0')].map(Number);
        const {program, mode} = compile(source.replace(/DATA [^\r\n]*/, 'DATA ' + samples.join(',')));
        assert.equal(mode, 'fourier');
        const rows = render(program).split('\r\n');
        assert.equal(rows.length, 19);
        for (let k = 0; k < 8; k++) {
            const values = rows[k + 10].split(',').map(Number);
            assert.equal(values.length, 2);
            for (const [part, wave] of [Math.cos, Math.sin].entries()) {
                const expected = samples.reduce((sum, v, j) => sum + v * wave(-2 * Math.PI * k * j / 8), 0);
                assert.ok(Math.abs(values[part] - expected) < 0.0000051, 'mask ' + mask + ', bin ' + k);
            }
        }
    }
});

test('scale instructions keep the amount, divisor and multiplier live', () => {
    const source = '@%=&90E\nPRINT 1/0.01*1';
    const {program, mode} = compileGrid(source);
    assert.equal(mode, 'conversion');
    const base = target.scaleBase, factor = base + target.scaleMax + 1;
    const field = s => s.padStart(14) + '\r\n';
    assert.equal(render(program), field('100'));
    assert.equal(render(program.replace(cp(base + 1), cp(base + 10))), field('1000'));
    assert.equal(render(program.replace(cp(factor + 2), cp(factor))), field('0.001'));
    assert.equal(render(program.replace(cp(factor + 1), cp(factor + 6))), field('71.12'));
    for (const edit of ['11/1*1', '1/0*1', '1/0.02*1', '1/1+1', '1/1*1;'])
        assert.equal(compile(source.replace('1/0.01*1', edit)), undefined);
});

if (corpus) test('conversion tables follow label order and reject changed loop semantics', () => {
    const source = readFileSync(join(corpus, 'tier2-copyleft/rosettacode-bbc-basic/old_russian_measure_of_length.bas'), 'utf8');
    assert.match(render(compile(source.replaceAll('"meter"', '"m"').replace('1, "m"', '3, "m"')).program),
        /^3 m =\r\n +0.003 kilometer\r\n +300 centimeter/);
    for (const [from, to] of [['<>', '='], ['12', '11'], ['length /', 'length *'], ['10, "arshin"', '11, "arshin"']])
        assert.equal(compile(source.replace(from, to)), undefined);
});

test('all supported scale combinations preserve BASIC field width and precision', () => {
    for (let amount = 0; amount <= target.scaleMax; amount++) {
        for (const divisor of target.scales) {
            const lines = target.scales.map(scale => 'PRINT ' + amount + '/' + divisor + '*' + scale);
            const expected = target.scales.map(scale => numberText(amount / divisor * scale).padStart(14) + '\r\n');
            const {program} = compile('@%=&90E\n' + lines.join('\n'));
            assert.equal(render(program), expected.join(''));
        }
    }
});
