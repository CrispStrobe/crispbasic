// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {render} from './test-shape.mjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileTokens} from './tokens.mjs';

const source = `PRINT ;14,FNshade(14)
PRINT FNshade(0);":";FNshade(8)
END
DEF FNshade(quantity%)
LOCAL position%, text$, rate%(), token$()
DIM rate%(2)
DIM token$(2)
rate%()=8,3,1
token$()="K","Q","z"
FOR position%=0 TO 2
  WHILE rate%(position%)<=quantity%
    text$=text$+token$(position%)
    quantity%=quantity%-rate%(position%)
  ENDWHILE
NEXT
=text$
`;
const compile = text => compileTokens(parseCompilerSource(text), 'fixture.bas');

test('standalone TTF greedily emits a different token sequence when its input glyph changes', () => {
    const result = compile(source);
    assert.equal(result?.wide, true);
    assert.match(result.program, /C=A↵C=C-B↵IF C>=0 THEN↵A=C↵PRINT "K";↵ENDIF/);
    assert.match(result.program, /B=3↵FOR I=1 TO 2/);
    assert.equal(render(result.program), '14        KQQ\r\n:K\r\n');
    const changed = result.program.replace('A=14↵B=8', 'A=15↵B=8');
    assert.notEqual(changed, result.program);
    assert.equal(render(changed), '14        KQQz\r\n:K\r\n');
});

test('zero denominations and different loop updates decline greedy lowering', () => {
    assert.equal(compile(source.replace('8,3,1', '8,3,0')), undefined);
    assert.equal(compile(source.replace('8,3,1', '3,8,1')), undefined);
    assert.equal(compile(source.replace('quantity%-rate%', 'quantity%+rate%')), undefined);
    assert.equal(compile(source.replace('FNshade(14)', 'FNshade(-14)')), undefined);
});
