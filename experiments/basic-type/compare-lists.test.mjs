// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as hb from 'harfbuzzjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileLists} from './compare-lists.mjs';

const fontBytes = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const font = new hb.Font(new hb.Face(new hb.Blob(Uint8Array.from(fontBytes).buffer)));
const compile = source => compileLists(parseCompilerSource(source), 'fixture.bas');

function render(program) {
    const buffer = new hb.Buffer();
    buffer.addText(program);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    let text = '';
    for (const {codepoint} of buffer.getGlyphInfosAndPositions()) {
        const name = font.glyphName(codepoint);
        if (name === 'tail') return text;
        const cell = /^R\d+C(\d+)$/.exec(name);
        if (cell) text += String.fromCharCode(Number(cell[1]));
        else if (/^cr\d+$/.test(name)) text += '\r\n';
        else assert.fail('Unexpected standalone glyph ' + name);
    }
    assert.fail('Standalone font did not finish');
}

function comparison(final = '<') {
    return `DIM cold(1), hot(1), longer(2)
cold()=-99999,20
hot()=99999,-20
longer()=-99999,20,3
IF FNbefore(cold(),hot()) PRINT "first" ELSE PRINT "second"
IF FNbefore(cold(),longer()) THEN
  PRINT "prefix"
ELSE
  PRINT "extension"
ENDIF
PRINT ;FNbefore(cold(),cold())
PRINT ;FNbefore(hot(),cold())
END
DEF FNbefore(x(),y())
LOCAL at%, lx%, ly%
at%=0:ly%=DIM(y(),1):lx%=DIM(x(),1)
WHILE ly%>at% AND y(at%)=x(at%) AND at%<lx%
  at%=at%+1
ENDWHILE
IF y(at%)>x(at%) THEN =${final === '<' ? 'TRUE' : 'FALSE'}
IF y(at%)<x(at%) THEN =${final === '<' ? 'FALSE' : 'TRUE'}
=lx% ${final} ly%
`;
}

test('font compares signed lists, retains the first difference and checks prefix length', () => {
    const result = compile(comparison());
    assert.equal(result?.wide, true);
    assert.match(result.program, /B=-50000↵C=49999↵B=B-C↵IF A=0 THEN↵A=B/);
    assert.equal(render(result.program), 'first\r\nprefix\r\n0\r\n0\r\n');
    const changed = result.program.replace('B=-50000', 'B=50000');
    assert.equal(render(changed), 'second\r\nprefix\r\n0\r\n0\r\n');
});

test('inclusive descending comparison retains equality and printed BBC Boolean values', () => {
    const result = compile(comparison('>='));
    assert.match(result.program, /IF A>=0 THEN/);
    assert.equal(render(result.program), 'second\r\nextension\r\n-1\r\n-1\r\n');
});

test('a different loop or inconsistent tie-break declines list lowering', () => {
    assert.equal(compile(comparison().replace('at%=at%+1', 'at%=at%+2')), undefined);
    assert.equal(compile(comparison().replace('=lx% < ly%', '=lx% > ly%')), undefined);
});
