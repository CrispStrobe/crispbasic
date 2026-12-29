// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

const demo = readFileSync(new URL('./examples/coins.bas', import.meta.url), 'utf8');

test('coin totals respond to changes before and after compilation', () => {
    const {program} = compileGrid(demo);
    assert.equal(render(program), '       242 combinations\r\n');
    assert.equal(render(program.replace('C=21↵A=A+C', 'C=22↵A=A+C')), '       243 combinations\r\n');
    const other = demo.replace('1,5,10,25', '1,2,5,10').replace('amount%=100', 'amount%=10');
    assert.equal(render(compileGrid(other).program), '        11 combinations\r\n');
    for (const [amount, count] of [[50, 49], [1000, 142511]]) {
        const source = demo.replace('amount%=100', 'amount%=' + amount);
        assert.equal(render(compileGrid(source).program), String(count).padStart(10) + ' combinations\r\n');
    }
});

test('reject changed coin recurrence and unsupported inputs', () => {
    for (const [part, other] of [['v%-coin%', 'v%+coin%'], ['+=', '-='], ['1,5,10', '1,10,5'],
        ['1,5,10', '1,5,5'], ['amount%=100', 'amount%=1001']])
        assert.throws(() => compileGrid(demo.replace(part, other)));
});

test('pound signs occupy one cell in both instruction sets', () => {
    for (const source of ['PRINT "£"', 'PRINT CHR$163', 'REM WIDE\nPRINT "£"', 'A$="£"\nPRINT A$'])
        assert.equal(render(compileGrid(source).program), '£\r\n');
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('coin counts carry across registers and preserve currency labels', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/count_the_coins.bas'), 'utf8');
    const {program} = compileGrid(source);
    const expected = '       242 ways of making $1\r\n    142511 ways of making $10\r\n' +
        '      4563 ways of making £1\r\n 321335886 ways of making £10\r\n';
    assert.equal(render(program), expected);
    const changed = program.replace('C=4562↵FOR I=1 TO 5', 'C=17385↵FOR I=1 TO 5');
    assert.equal(render(changed), expected.replace('321335886', '321400001'));
    assert.throws(() => compileGrid(source.replace('C% *= N%', 'C% += N%')));
});
