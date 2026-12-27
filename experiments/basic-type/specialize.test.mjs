// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {createSpecializer, literal} from './specialize.mjs';

const refuse = (_, message) => { throw Error(message); };
function compile(source, onPrint, bindings = new Map()) {
    const {main, parser, prepared} = parseCompilerSource(source);
    const {statement} = createSpecializer(parser.definitions, refuse, onPrint, parser.dataEntries, prepared.lines);
    for (const s of main) if (s.kind !== 'end') statement(s, bindings);
    return bindings;
}

test('specialized array procedure preserves call aliases and exits only its own body', () => {
    const source = `DIM values%(3)
values%()=9,-2,7,0
PROCsort(values%())
PRINT values%(0)
END
DEF PROCsort(a%())
LOCAL i%,j%
FOR i%=0 TO DIM(a%(),1)
  j%=i%
  WHILE j%>0
    IF a%(j%)>=a%(j%-1) THEN EXIT WHILE
    PROCswap(a%(),j%)
    j%-=1
  ENDWHILE
NEXT
IF i%>0 THEN ENDPROC
PROCeffect
ENDPROC
DEF PROCswap(a%(),i%)
SWAP a%(i%),a%(i%-1)
ENDPROC`;
    const sites = [];
    const state = compile(source, s => sites.push(s));
    assert.deepEqual(state.get('values%()'), {shape: [4], values: [-2, 0, 7, 9]});
    assert.equal(state.has('i%'), false);
    assert.equal(sites.length, 1);
    assert.equal(sites[0].items[0].value.kind, 'variable');
});

test('string and numeric functions specialize with early return and scoped parameters', () => {
    const source = `word$=FNdecorate("bright",3)
small=FNoffset(2)
PROCcopy(generated%)
END
DEF FNdecorate(s$,n%)
LOCAL h$,i%
FOR i%=1 TO n%
  h$+=CHR$(ASC(MID$(s$,i%,1))-32)
NEXT
= h$+STR$(n%)
DEF FNoffset(n%)
IF n%<3 THEN =n%-6
= n%
DEF PROCcopy(RETURN marker%)
marker%+=(@% AND 255)
ENDPROC`;
    const state = compile(source);
    assert.equal(state.get('word$'), 'BRI3');
    assert.equal(state.get('small'), -4);
    assert.equal(state.get('generated%'), 10);
    const t = {line: 1, column: 1};
    assert.deepEqual(literal(state.get('small'), {t}), {kind: 'unary', op: '-', value: {kind: 'number', value: '4', t}, t});
});

test('known matrix and vector expressions retain array dimensions and arithmetic', () => {
    const state = compile(`DIM a(1,1),b(1,1),c(1,1),d(1)
a()=1,2,3,4
b()=5,6,7,8
c()=a().b()
c()+=1
d()=3,4
size=DIM(c())
total=SUM(c())
norm=MOD(d())`);
    assert.deepEqual(state.get('c()'), {shape: [2, 2], values: [20, 23, 44, 51]});
    assert.equal(state.get('size'), 2);
    assert.equal(state.get('total'), 138);
    assert.equal(state.get('norm'), 5);
});

test('specialization rejects unknown inputs and bounds execution', () => {
    assert.throws(() => compile('result=unknown+1'), /requires a known value/);
    assert.throws(() => compile('PRINT 1'), /cannot specialize PRINT/);
    assert.throws(() => compile('REPEAT\nUNTIL FALSE'), /operation limit/);
    assert.throws(() => compile('v=FNdeep(1)\nEND\nDEF FNdeep(p)=FNdeep(p+1)'), /call depth limit/);
});

test('literal DATA uses READ type, numbered and relative RESTORE, and LOCAL DATA', () => {
    const state = compile(`5 DATA raw text  , "comma, ""quote""", -2.5, &FFFFFFFF, %101, 42
10 READ raw$, label$, num, hex%, bits%
20 PROCpeek
30 READ after%
40 RESTORE 120
50 READ numbered%
60 RESTORE +3
70 DATA 8
80 REM marker between RESTORE and its next DATA
90 DATA 19
100 READ relative%
110 END
120 REM numbered target before DATA
130 DATA 83
140 DEF PROCpeek
150 LOCAL DATA
160 RESTORE
170 LOCAL ignore$
180 READ ignore$
190 ENDPROC`);
    assert.equal(state.get('raw$'), 'raw text  ');
    assert.equal(state.get('label$'), 'comma, "quote"');
    assert.equal(state.get('num'), -2.5);
    assert.equal(state.get('hex%'), -1);
    assert.equal(state.get('bits%'), 5);
    assert.equal(state.get('after%'), 42);
    assert.equal(state.get('numbered%'), 83);
    assert.equal(state.get('relative%'), 19);
    assert.throws(() => compile('READ n\nDATA 1+2'), /literal DATA/);
    assert.throws(() => compile('10 RESTORE 20\n30 DATA 7'), /target line does not exist/);
});

test('PRIVATE persists per declaration and recursive entry shares active bindings', () => {
    const state = compile(`counter%=41
DIM cache%(0)
cache%(0)=44
first=FNstep(1)
second=FNstep(0)
other=FNother
third=FNstep(0)
END
DEF FNstep(level%)
PRIVATE counter%,cache%()
DIM cache%(0)
counter%+=1
cache%(0)+=10
IF level% THEN =FNstep(level%-1)
LOCAL counter%
=cache%(0)+counter%
DEF FNother
PRIVATE counter%
counter%+=100
=counter%`);
    assert.deepEqual(['first', 'second', 'other', 'third', 'counter%'].map(key => state.get(key)), [20, 30, 100, 40, 41]);
    assert.deepEqual(state.get('cache%()').values, [44]);
});

test('STR$ uses binary64 number formatting and respects its format flag', () => {
    const state = compile(`plain$=STR$(22/7)
@%=&01020200
fixed$=STR$(2.5)
hex$=STR$~(-2)`);
    assert.equal(state.get('plain$'), '3.14285714');
    assert.equal(state.get('fixed$'), '2.50');
    assert.equal(state.get('hex$'), 'FFFFFFFE');
});
