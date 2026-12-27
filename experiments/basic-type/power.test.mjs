// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {render} from './test-shape.mjs';
import {test} from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compilePower} from './power.mjs';

const protocol = 0xf0200;
const offsets = stream => Array.from(stream, c => c.codePointAt(0) - protocol);
const chars = s => Array.from(s, c => c.charCodeAt(0) - 32 + 4);
const plain = s => [3, ...chars(s)];

function program(values) {
    return `DIM choices$(${values.length - 1})
choices$()=${values.map(v => `"${v}"`).join(',')}
PRINT FNsubsets(choices$())
END
DEF FNsubsets(vector$())
IF DIM(vector$(),1)>15 THEN ERROR 7,"Over capacity"
LOCAL mask%,bit%,out$
out$="("
FOR mask%=0 TO (1<<(DIM(vector$(),1)+1))-1
  out$+="["
  FOR bit%=0 TO DIM(vector$(),1)
    IF mask% AND (1<<bit%) THEN out$+=vector$(bit%)+"|"
  NEXT
  IF RIGHT$(out$)="|" THEN out$=LEFT$(out$)
  out$+="];"
NEXT
=LEFT$(out$)+")"`;
}
const compile = s => compilePower(parseCompilerSource(s), 'power.bas');

test('emits every candidate for every mask and leaves member selection to the font', () => {
    const result = compile(program(['oak', 'ivy']));
    const sep = 0x80 + '|'.charCodeAt(0) - 32;
    function candidate(mask, bit, word) { return [0x100 + mask, 0x6c + bit, 0x69, sep, ...chars(word)]; }
    function subset(mask, close) {
        return [...plain('['), 0x68, ...candidate(mask, 0, 'oak'), ...candidate(mask, 1, 'ivy'), ...plain(close)];
    }
    assert.equal(result.mode, 'sets');
    assert.equal(render(result.program), '([];[oak];[ivy];[oak|ivy])\r\n');
    // Change the first subset mask from zero to one for its first member.
    const changed = result.program.replace(String.fromCodePoint(0xf0300), String.fromCodePoint(0xf0301));
    assert.equal(render(changed), '([oak];[oak];[ivy];[oak|ivy])\r\n');
    assert.deepEqual(result.lines, []);
    assert.deepEqual(offsets(result.program), [
        ...plain('('), ...subset(0, '];'), ...subset(1, '];'), ...subset(2, '];'), ...subset(3, ']'),
        ...plain(')'), 0x63, 2
    ]);
});

test('alternate names and data preserve mask order for all subsets that fit the screen', () => {
    const values = ['a', 'b', '', 'h'];
    const source = program(values).replaceAll('mask%', 'state%').replaceAll('bit%', 'slot%').replaceAll('out$', 'layout$');
    const result = offsets(compile(source).program);
    const candidates = result.filter(n => n >= 0x100);
    assert.equal(candidates.length, 16 * values.length);
    assert.deepEqual(candidates.slice(0, 4), Array(4).fill(0x100));
    assert.deepEqual(candidates.slice(-4), Array(4).fill(0x10f));
    assert.equal(result.filter(n => n === 0x6f).length, 16);
});

test('refuses changed masks, delimiter logic, data, or display', () => {
    const source = program(['oak', 'ivy']);
    for (const variant of [
        source.replace('>15', '>0'),
        source.replace('mask%=0 TO', 'mask%=1 TO'),
        source.replace('1<<bit%', '2<<bit%'),
        source.replace('mask% AND', 'mask% OR'),
        source.replace('vector$(bit%)+', 'vector$(0)+'),
        source.replace('RIGHT$(out$)="|"', 'RIGHT$(out$)="/"'),
        source.replace('out$+="["', 'out$+="|"'),
        source.replace('LEFT$(out$)+")"', 'out$+")"'),
        source.replace('PRINT FNsubsets(choices$())', 'PRINT FNsubsets(choices$());'),
        program(Array(8).fill('x'))
    ]) assert.equal(compile(variant), undefined);
});
