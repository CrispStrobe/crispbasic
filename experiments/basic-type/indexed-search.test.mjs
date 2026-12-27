// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {render} from './test-shape.mjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileIndexedSearch} from './indexed-search.mjs';

const routine = `DEF FNlookup(a%(),key%,left%,right%)
LOCAL step%
step%=2
WHILE step%<right%-left%
  step%*=2
ENDWHILE
step%/=2
REPEAT
  IF left%+step%<=right% IF key%>=a%(left%+step%) left%+=step%
  step%/=2
UNTIL step%=0
IF key%=a%(left%) THEN =left% ELSE =-1`;

function program(values, key, first = 0) {
    return `DIM data%(${values.length - 1})
data%()=${values.join(',')}
key%=${key}
index%=FNlookup(data%(),key%,${first},DIM(data%(),1))
IF index%>=0 THEN
  PRINT "hit ";key%;" @";index%
ELSE
  PRINT "miss ";key%
ENDIF
END
${routine}`;
}
const compile = s => compileIndexedSearch(parseCompilerSource(s), 'search.bas');

test('standalone TTF runs dynamic probes and chooses the rightmost reachable duplicate', () => {
    const hit = compile(program([-35, -7, -7, 4, 50, 80], -7, 1));
    assert.equal(hit.wide, false);
    assert.match(hit.program, /C=B\+2/);
    assert.match(hit.program, /IF C=2 THEN/);
    assert.match(hit.program, /IF A>=X THEN/);
    assert.equal(render(hit.program), 'hit -7 @2\r\n');
    const miss = compile(program([10, 20, 30, 40, 50], 50));
    // This source's strict doubling guard cannot reach the last cell at a
    // power-of-two span. Preserve that behavior when emitting the searches.
    assert.equal(render(miss.program), 'miss 50\r\n');
});

test('unsupported search variants keep their ordinary compiler path', () => {
    const source = program([8, 1, 4], 4);
    assert.ok(compile(source));
    for (const mutation of [
        source.replace('step%*=2', 'step%*=3'),
        source.replace('key%>=a%(', 'key%>a%('),
        source.replace('left%+step%<=right%', 'left%+step%<right%'),
        source.replace('ELSE =-1', 'ELSE =0'),
        source.replace('data%(),key%,0,DIM(data%(),1)', 'data%(),key%,0,3'),
        source.replace('IF index%>=0', 'IF index%>0'),
        source.replace('step%/=2\nUNTIL', 'PRINT "unexpected"\nstep%/=2\nUNTIL')
    ]) assert.equal(compile(mutation), undefined);
});
