// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

const expression = text => compileGrid('@%=&60B\nPRINT ' + text).program;
const field = value => String(value).padStart(11) + '\r\n';

test('WIDE uses stack operands after export, including the exponent and dividend', () => {
    const power = expression('(1-5)^3');
    assert.equal(render(power), field(-64));
    assert.equal(render(power.replace('A=3↵MB=A', 'A=2↵MB=A')), field(16));
    const quotient = expression('2/3');
    assert.equal(render(quotient), field('0.666667'));
    assert.equal(render(quotient.replace('A=2↵MA=A', 'A=1↵MA=A')), field('0.333333'));
    assert.equal(render(expression('3+8/65536')), field('3.00012'));
    assert.equal(render(expression('2*(1-4)')), field(-6));
});

test('reject unsupported division, arithmetic overflow and ambiguous fields', () => {
    for (const text of ['2/0', '2/3*4', '999999+1', '8^12', '1/3;'])
        assert.throws(() => expression(text), text);
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('RPN trace, operand changes and invalid stack programs', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/parsingrpn_calculator_algorithm.bas'), 'utf8');
    const {program} = compileGrid(source);
    const trace = render(program);
    assert.equal(trace.split('\r\n').length, 14);
    assert.ok(trace.endsWith('^ :      65536          8          3\r\n/ : 0.00012207          3\r\n+ :    3.00012\r\n'));
    assert.ok(render(program.replace('A=3↵MA=A', 'A=4↵MA=A')).endsWith('+ :    4.00012\r\n'));
    const replace = tokens => source.replace(/RPN\$ = ".+"/, 'RPN$ = "' + tokens + '"');
    assert.ok(render(compileGrid(replace('7 5 -')).program).endsWith('- :          2\r\n'));
    for (const tokens of ['1 +', '4 0 /', '3 4 ?', '1 2 3 4 5 6 7 8 9 1 2 3 4'])
        assert.throws(() => compileGrid(replace(tokens)));
    assert.throws(() => compileGrid(source.replace('Stack empty', 'Underflow')));
});
