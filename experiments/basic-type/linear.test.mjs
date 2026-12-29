// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {render as shape} from './test-shape.mjs';
import test from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileLinear} from './linear.mjs';

const compile = source => compileLinear(parseCompilerSource(source), 'fixture.bas');

const powers = `DIM transition(1,1), state(1,1)
transition()=2,-1,1,1
FOR step%=0 TO 3
  PROCadvance(transition(),state(),step%)
  PRINT "step ";step%
  FOR row%=0 TO DIM(state(),1)
    FOR col%=0 TO DIM(state(),2)
      PRINT state(row%,col%);
    NEXT
    PRINT
  NEXT
NEXT
END
DEF PROCadvance(matrix(),destination(),count%)
LOCAL pos%
destination()=0
FOR pos%=0 TO DIM(destination(),1)
  destination(pos%,pos%)=1
NEXT
IF count% THEN
  FOR pos%=1 TO count%
    destination()=destination().matrix()
  NEXT
ENDIF
ENDPROC`;

const vectors = `DIM head(2), next(2), last(2), work(2)
head()=1,2,-1
next()=-2,0,3
last()=4,-1,2
PROCbend(next(),last(),work())
PROCbend(head(),work(),work())
PRINT ;work(0);",";work(1);",";work(2)
PRINT ;FNweight(head(),work())
END
DEF PROCbend(p(),q(),out())
out()=p(1)*q(2)-p(2)*q(1),p(2)*q(0)-p(0)*q(2),p(0)*q(1)-p(1)*q(0)
ENDPROC
DEF FNweight(p(),q())
LOCAL weight()
DIM weight(0,0)
weight()=p().q()
=weight(0,0)`;

// Test the emitted instruction stream independently of the compiler.
function render(program) {
    assert.ok(program.startsWith('WIDE:'));
    const cells = new Map(), value = operand => cells.get(operand) ?? Number(operand);
    let result = '';
    for (const s of program.slice(5).split('↵')) {
        const sum = /^A=A([+-])(M[A-P])$/.exec(s);
        if (sum) {
            cells.set('A', value('A') + (sum[1] === '-' ? -1 : 1) * value(sum[2]));
            continue;
        }
        const assign = /^(A|M[A-P])=(-?\d+|A|M[A-P])$/.exec(s);
        if (assign) {
            cells.set(assign[1], value(assign[2]));
            continue;
        }
        const number = /^PRINT ([,;])A(;?)$/.exec(s);
        const text = /^PRINT "([^"]*)"(;?)$/.exec(s);
        if (number) result += String(value('A')).padStart(number[1] === ',' ? 10 : 0) + (number[2] ? '' : '\r\n');
        else if (text) result += text[1] + (text[2] ? '' : '\r\n');
        else if (s === 'PRINT') result += '\r\n';
        else assert.fail('Unexpected WIDE instruction ' + s);
    }
    return result;
}

test('WIDE evolves signed matrix rows, staging each row before overwrite', () => {
    const result = compile(powers);
    assert.equal(result?.wide, true);
    assert.match(result.program, /A=A\+MA↵.*ME=A↵.*A=ME↵MA=A/);
    const matrices = [[1,0,0,1], [2,-1,1,1], [3,-3,3,0], [3,-6,6,-3]];
    const expected = matrices.map(([a,b,c,d], i) => `step ${i}\r\n` +
        [[a,b],[c,d]].map(row => row.map(n => String(n).padStart(10)).join('') + '\r\n').join('')).join('');
    assert.equal(render(result.program), expected);
    assert.notEqual(render(result.program.replace('A=1↵MA=A', 'A=2↵MA=A')), expected);
});

test('a live aliased cross product reads the old destination across all rows', () => {
    const result = compile(vectors);
    assert.equal(result?.wide, true);
    assert.match(result.program, /MM=A↵.*MN=A↵.*MO=A↵A=MM↵MJ=A/);
    assert.equal(render(result.program), '20,-5,10\r\n0\r\n');
    const variant = compile(vectors.replace('1,2,-1', '1,0,-1'));
    assert.equal(render(variant.program), '16,-5,16\r\n0\r\n');
});

test('unverified power identities and products of two mutable vectors decline lowering', () => {
    assert.equal(compile(powers.replace('destination(pos%,pos%)=1', 'destination(pos%,pos%)=2')), undefined);
    assert.equal(compile(powers.replace('destination().matrix()', 'matrix().destination()')), undefined);
    assert.equal(compile(vectors.replace('PROCbend(head(),work(),work())', 'PROCbend(work(),work(),work())')), undefined);
});

const solve = readFileSync(new URL('./examples/solve.bas', import.meta.url), 'utf8');
test('row reduction applies the same operations to edited right-hand sides in one layout', () => {
    const {program} = compile(solve);
    const fields = rows => rows.map(row => row.map(n => String(n).padStart(10)).join('') + '\r\n').join('');
    assert.equal(shape(program), fields([[1, 0, 3], ['-0', 1, 4]]));
    assert.equal(shape(program.replace('A=18↵', 'A=19↵')), fields([[1, 0, 5], ['-0', 1, 3]]));
    const swap = solve.replace('1,2,11, 2,3,18', '0,1,7, 1,2,17');
    assert.equal(shape(compile(swap).program), fields([[1, 0, 3], [0, 1, 7]]));
});

test('row reduction rejects nonunit pivots, missing pivots, overflow and changed loop semantics', () => {
    for (const [from, to] of [['1,2,11', '2,2,11'], ['2,3,18', '2,4,18'], ['11,', '9999999,'],
        ['-=a', '+=a'], ['col%+=1', 'col%+=2'], ['/=scale', '*=scale'], ['p%<>y%', 'p%=y%'],
        ['PRINT system(y%,x%);', 'PRINT system(x%,y%);']]) {
        assert.ok(solve.includes(from));
        assert.equal(compile(solve.replaceAll(from, to)), undefined);
    }
});
