// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileExchange} from './exchange.mjs';

const sweep = (gap, start, guard) => `FOR right%=${start} TO total%-1
  entry%=items%(right%)
  cursor%=right%
  WHILE ${guard} AND entry%<items%(ABS(cursor%-${gap}))
    items%(cursor%)=items%(cursor%-${gap})
    cursor%-=${gap}
  ENDWHILE
  items%(cursor%)=entry%
NEXT`;

const routines = {
    bubble: `DEF PROCarrange(items%(),total%)
LOCAL last%,scan%
REPEAT
  last%=0
  FOR scan%=1 TO total%-1
    IF items%(scan%-1)>items%(scan%) THEN
      SWAP items%(scan%-1),items%(scan%)
      last%=scan%
    ENDIF
  NEXT
  total%=last%
UNTIL last%=0
ENDPROC`,
    insertion: `DEF PROCarrange(items%(),total%)
LOCAL entry%,cursor%,right%
${sweep('1', '1', 'cursor%>0')}
ENDPROC`,
    shell: `DEF PROCarrange(items%(),total%)
LOCAL cursor%,gap%,entry%,right%
gap%=total%
WHILE gap%
  IF gap%=2 THEN gap%=1 ELSE gap% DIV=2.5
  ${sweep('gap%', 'gap%', 'cursor%>=gap%')}
ENDWHILE
ENDPROC`,
    stooge: `DEF PROCarrange(items%(),first%,last%)
LOCAL third%
IF items%(last%)<items%(first%) THEN SWAP items%(first%),items%(last%)
IF last%-first%>1 THEN
  third%=(last%-first%+1) DIV 3
  PROCarrange(items%(),first%,last%-third%)
  PROCarrange(items%(),first%+third%,last%)
  PROCarrange(items%(),first%,last%-third%)
ENDIF
ENDPROC`
};

const compile = source => compileExchange(parseCompilerSource(source));
function program(kind, values) {
    const last = values.length - 1;
    const bounds = kind === 'stooge' ? '0,DIM(scores%(),1)' : String(values.length);
    return `DIM scores%(${last})
scores%()=${values.join(',')}
PROCarrange(scores%(),${bounds})
FOR slot%=0 TO ${last}
  PRINT scores%(slot%);
NEXT
PRINT
END
${routines[kind]}`;
}

test('recognized procedures produce their own ordered schedules on original values', () => {
    const values = [8, -999, 999, 8];
    const bubble = compile(program('bubble', values));
    const insertion = compile(program('insertion', values));
    const shell = compile(program('shell', values));
    const stooge = compile(program('stooge', values));
    assert.deepEqual(bubble, {values, pairs: [[0, 1], [1, 2], [2, 3], [0, 1], [1, 2], [0, 1]]});
    assert.deepEqual(insertion, {values, pairs: [[0, 1], [1, 2], [0, 1], [2, 3], [1, 2], [0, 1]]});
    assert.deepEqual(shell.pairs, [[0, 2], [1, 3], ...insertion.pairs]);
    assert.deepEqual(stooge.pairs.slice(0, 5), [[0, 3], [0, 2], [0, 1], [1, 2], [0, 1]]);
    assert.equal(stooge.pairs.length, 13);
});

test('values do not affect decisions or comparator order', () => {
    for (const [kind, count] of [['bubble', 45], ['insertion', 45], ['shell', 70], ['stooge', 364]]) {
        const values = [2, 3, 5, 7, 11, 13, 17, -19, 23, 29];
        const alternate = values.toReversed();
        const a = compile(program(kind, values));
        const b = compile(program(kind, alternate));
        assert.deepEqual(a.values, values);
        assert.deepEqual(b.values, alternate);
        assert.deepEqual(a.pairs, b.pairs);
        assert.equal(a.pairs.length, count);
        assert.ok(a.pairs.every(([lo, hi]) => lo >= 0 && lo < hi && hi < values.length));
        assert.deepEqual(compile(program(kind, [1, -999]))?.pairs, [[0, 1]]);
    }
});

test('rejects procedure, loop, input, and output mutations', () => {
    const bubble = program('bubble', [8, 1, -3]);
    const insertion = program('insertion', [8, 1, -3]);
    const shell = program('shell', [8, 1, -3]);
    const stooge = program('stooge', [8, 1, -3]);
    for (const source of [
        bubble.replace('PROCarrange(scores%(),3)', 'PROCarrange(scores%(),2)'),
        bubble.replace('FOR scan%=1 TO total%-1', 'FOR scan%=1 TO total%-2'),
        bubble.replace(')>items%(scan%)', ')<items%(scan%)'),
        bubble.replace('SWAP items%(scan%-1),items%(scan%)', 'SWAP items%(scan%),items%(scan%)'),
        bubble.replace('UNTIL last%=0', 'UNTIL last%<>0'),
        bubble.replace('PRINT scores%(slot%);', 'PRINT ;scores%(slot%);'),
        bubble.replace('PRINT scores%(slot%);', 'PRINT scores%(slot%)'),
        bubble.replace('FOR slot%=0 TO 2', 'FOR slot%=0 TO 1'),
        bubble.replace('scores%()=8,1,-3', 'scores%()=8,1,-1000'),
        bubble.replace('scores%()=8,1,-3', 'scores%()=8,1'),
        bubble.replace('END\nDEF', '@%=1\nEND\nDEF'),
        insertion.replace('ABS(cursor%-1)', 'cursor%-1'),
        insertion.replace('cursor%-=1', 'cursor%-=2'),
        shell.replace('DIV=2.5', 'DIV=3'),
        stooge.replace('DIV 3', 'DIV 2'),
        stooge.replace('first%+third%,last%', 'first%,last%'),
        program('bubble', [5]),
        program('bubble', Array(11).fill(3)),
        'PRINT 12'
    ]) assert.equal(compile(source), undefined);
});

const quick = `DEF PROCarrange(a%(), start%, count%)
LOCAL left%, right%, last%, pivot
IF count%<2 THEN ENDPROC
last%=start%+count%-1
left%=start%
right%=last%
pivot=a%((left%+right%) DIV 2)
REPEAT
  WHILE a%(left%)<pivot : left%+=1 : ENDWHILE
  WHILE a%(right%)>pivot : right%-=1 : ENDWHILE
  IF left%<=right% THEN
    SWAP a%(left%),a%(right%)
    left%+=1
    right%-=1
  ENDIF
UNTIL left%>right%
IF start%<right% PROCarrange(a%(),start%,right%-start%+1)
IF left%<last% PROCarrange(a%(),left%,last%-left%+1)
ENDPROC`;

const counting = `DEF PROCarrange(a%(), minimum%, maximum%)
LOCAL slot%, dest%, counts%()
DIM counts%(maximum%-minimum%)
FOR slot%=0 TO DIM(a%(),1)
  counts%(a%(slot%)-minimum%)+=1
NEXT
FOR slot%=minimum% TO maximum%
  WHILE counts%(slot%-minimum%)
    a%(dest%)=slot%
    dest%+=1
    counts%(slot%-minimum%)-=1
  ENDWHILE
NEXT
ENDPROC`;

test('whole-array quicksort and counting sort lower to live comparisons', () => {
    const values = [8, -9, 0, 8, 2];
    const sort = (data, bounds, routine) => program('bubble', data)
        .replace(`scores%(),${data.length}`, `scores%(),${bounds}`)
        .replace(routines.bubble, routine);
    const partition = sort(values, '0,5', quick);
    const histogram = sort(values, '-9,8', counting);
    const expected = compile(program('insertion', values));
    assert.deepEqual(compile(partition), expected);
    assert.deepEqual(compile(histogram), expected);
    assert.deepEqual(compile(sort(values.toReversed(), '0,5', quick)).pairs, expected.pairs);
    assert.deepEqual(compile(sort(values.toReversed(), '-9,8', counting)).pairs, expected.pairs);
    for (const source of [
        sort(values, '1,4', quick),
        sort(values, '0,4', quick),
        sort(values, '-8,8', counting),
        sort(values, '-9,7', counting),
        partition.replace('a%(left%)<pivot', 'a%(left%)<=pivot'),
        partition.replace('right%-start%+1', 'right%-start%'),
        histogram.replace('dest%+=1', 'dest%+=2'),
        histogram.replace('LOCAL slot%, dest%, counts%()', 'LOCAL slot%, counts%()')
    ]) assert.equal(compile(source), undefined);
});

function inlineProgram(schedule, values = [8, -999, 999, 8]) {
    return `DIM cells%(${values.length - 1})
cells%()=${values.join(',')}
${schedule}
FOR show%=0 TO DIM(cells%(),1)
  PRINT cells%(show%);
NEXT
PRINT
END`;
}

const fixedSweeps = `FOR limit%=DIM(cells%(),1) TO 1 STEP -1
  FOR position%=0 TO limit%-1
    IF cells%(position%)>cells%(position%+1) THEN SWAP cells%(1+position%),cells%(position%)
  NEXT
NEXT`;

test('inline FOR nests emit comparisons in source iteration order', () => {
    const values = [8, -999, 999, 8];
    const expected = [[0, 1], [1, 2], [2, 3], [0, 1], [1, 2], [0, 1]];
    assert.deepEqual(compile(inlineProgram(fixedSweeps, values)), {values, pairs: expected});
    const descending = fixedSweeps.replace(')>cells%', ')<cells%');
    assert.deepEqual(compile(inlineProgram(descending))?.pairs, expected.map(pair => pair.toReversed()));
    assert.deepEqual(compile(inlineProgram(fixedSweeps, values.toReversed()))?.pairs, expected);
});

test('inline scheduling preserves the first FOR iteration and omits self exchanges', () => {
    const source = inlineProgram(`FOR position%=1 TO 0
  IF cells%(position%)>cells%(position%+1) THEN
    SWAP cells%(position%),cells%(position%+1)
  ENDIF
NEXT
IF cells%(0)>=cells%(0) THEN SWAP cells%(0),cells%(0)`);
    assert.deepEqual(compile(source)?.pairs, [[1, 2]]);
});

test('inline scheduling refuses effects, dynamic indices, and excess work', () => {
    for (const body of [
        fixedSweeps.replace('DIM(cells%(),1) TO', 'RND(3) TO'),
        fixedSweeps.replace('TO 1 STEP -1', 'TO 1 STEP 0'),
        fixedSweeps.replace('limit%-1', 'limit%'),
        fixedSweeps.replace('cells%(position%)>cells%(position%+1)', 'cells%(cells%(position%))>cells%(position%+1)'),
        fixedSweeps.replace('SWAP cells%(1+position%),cells%(position%)', 'SWAP cells%(2),cells%(position%)'),
        fixedSweeps.replace('THEN SWAP', 'THEN PRINT "effect":SWAP'),
        fixedSweeps.replace('THEN SWAP cells%(1+position%),cells%(position%)', 'THEN SWAP cells%(1+position%),cells%(position%) ELSE PRINT "effect"'),
        fixedSweeps.replace('IF cells%(position%)>cells%(position%+1) THEN SWAP', 'SWAP'),
        'FOR repeat%=1 TO 511\nIF cells%(0)>cells%(1) THEN SWAP cells%(0),cells%(1)\nNEXT',
        'FOR repeat%=1 TO 1000000000\nIF cells%(0)>cells%(0) THEN SWAP cells%(0),cells%(0)\nNEXT'
    ]) assert.equal(compile(inlineProgram(body)), undefined);
});

const pancakeRoutine = `DEF PROCarrange(items%())
LOCAL span%, scan%, biggest%
FOR span%=DIM(items%(),1)+1 TO 2 STEP -1
  biggest%=0
  FOR scan%=1 TO span%-1
    IF items%(scan%)>items%(biggest%) THEN biggest%=scan%
  NEXT
  biggest%+=1
  IF biggest%<span% THEN
    IF biggest%>1 THEN PROCreverse(items%(),biggest%)
    PROCreverse(items%(),span%)
  ENDIF
NEXT
ENDPROC
DEF PROCreverse(series%(), length%)
IF length%<2 THEN ENDPROC
LOCAL index%
length%-=1
FOR index%=0 TO length% DIV 2
  SWAP series%(index%),series%(length%-index%)
NEXT
ENDPROC`;

const heapRoutine = `DEF PROCarrange(items%())
LOCAL stop%
PROCbuild(items%())
FOR stop%=DIM(items%(),1) TO 1 STEP -1
  SWAP items%(stop%),items%(0)
  PROCdrop(items%(),0,stop%-1)
NEXT
ENDPROC
DEF PROCbuild(records%())
LOCAL origin%, limit%
limit%=DIM(records%(),1)
FOR origin%=(limit%-1) DIV 2 TO 0 STEP -1
  PROCdrop(records%(),origin%,limit%)
NEXT
ENDPROC
DEF PROCdrop(heap%(), origin%, limit%)
LOCAL parent%, child%
parent%=origin%
WHILE parent%*2+1<=limit%
  child%=parent%*2+1
  IF child%+1<=limit% THEN
    IF heap%(child%)<heap%(child%+1) THEN child%+=1
  ENDIF
  IF heap%(parent%)<heap%(child%) THEN
    SWAP heap%(parent%),heap%(child%)
    parent%=child%
  ELSE
    ENDPROC
  ENDIF
ENDWHILE
ENDPROC`;

function guardedProgram(routine, values) {
    return `DIM cells%(${values.length - 1})
cells%()=${values.join(',')}
PROCarrange(cells%())
FOR show%=0 TO DIM(cells%(),1)
  PRINT cells%(show%);
NEXT
PRINT
END
${routine}`;
}

function executeGuarded({values, pairs}) {
    const cells = values.slice();
    let cursor;
    for (const {left, right, action, guard, set, target} of pairs) {
        if (guard !== undefined && guard !== cursor) continue;
        if (set !== undefined) cursor = set;
        else if (action === 'force' || cells[left] > cells[right]) {
            if (action !== 'probe') [cells[left], cells[right]] = [cells[right], cells[left]];
            if (target !== undefined) cursor = target;
        }
    }
    return cells;
}

test('pancake and heap schedules sort live data using bounded cursor operations', () => {
    for (const [routine, actions] of [[pancakeRoutine, ['force','probe']], [heapRoutine, ['force','probe','follow']]]) {
        for (let n = 2; n <= 10; n++) {
            const values = Array.from({length: n}, (_, i) => (37 * i + n) % 17 - i);
            const result = compile(guardedProgram(routine, values));
            assert.deepEqual(result?.values, values);
            assert.ok(result.pairs.length + n + 2 <= 512);
            for (const op of result.pairs) {
                for (const cursor of [op.guard, op.set, op.target])
                    assert.ok(cursor === undefined || (Number.isInteger(cursor) && cursor >= 0 && cursor < 20));
                if (op.set === undefined) {
                    assert.ok(actions.includes(op.action));
                    assert.ok(op.left >= 0 && op.left < n && op.right >= 0 && op.right < n);
                }
            }
            const sorted = values.toSorted((a, b) => a - b);
            for (const alternate of [values, values.toReversed(), sorted, Array(n).fill(-999)]) {
                const alternative = compile(guardedProgram(routine, alternate));
                assert.deepEqual(alternative.pairs, result.pairs);
                assert.deepEqual(executeGuarded(alternative), alternate.toSorted((a, b) => a - b));
            }
        }
    }
});

test('guarded scheduling refuses changes to prefix reversal and heap descent', () => {
    const values = [8, 1, -3, 5];
    for (const changed of [
        pancakeRoutine.replace('length% DIV 2', 'length% DIV 3'),
        pancakeRoutine.replace('items%(scan%)>items%(biggest%)', 'items%(scan%)<items%(biggest%)'),
        heapRoutine.replace('child%+1<=limit%', 'child%+1<limit%'),
        heapRoutine.replace('parent%=child%', 'parent%=origin%')
    ]) assert.equal(compile(guardedProgram(changed, values)), undefined);
});

test('next permutation selects the successor at layout time, including ties and wraparound', async () => {
    const {render} = await import('./test-shape.mjs');
    const {encodeExchange} = await import('./vector.mjs');
    const source = `DIM keys%(2)
keys%()=2,-1,-1
FOR step%=1 TO 4
  FOR index%=0 TO DIM(keys%(),1)
    PRINT keys%(index%);
  NEXT
  PRINT
  PROCadvance(keys%())
NEXT
END
DEF PROCadvance(data%())
LOCAL top%,pivot%,other%
top%=DIM(data%(),1)
IF top%<1 THEN
  ENDPROC
ENDIF
pivot%=top%-1
WHILE data%(pivot%)>=data%(pivot%+1)
  pivot%-=1
  IF pivot%<0 THEN
    PROCflip(data%(),0,top%)
    ENDPROC
  ENDIF
ENDWHILE
other%=top%
WHILE data%(other%)<=data%(pivot%)
  other%-=1
ENDWHILE
SWAP data%(pivot%),data%(other%)
PROCflip(data%(),pivot%+1,top%)
ENDPROC
DEF PROCflip(items%(),lo%,hi%)
WHILE lo%<hi%
  SWAP items%(lo%),items%(hi%)
  lo%+=1
  hi%-=1
ENDWHILE
ENDPROC`;
    const plan = compile(source);
    assert.deepEqual(plan.pairs, compile(source.replace('2,-1,-1', '3,5,4')).pairs);
    const rows = sets => sets.map(row => row.map(n => String(n).padStart(10)).join('') + '\r\n').join('');
    assert.equal(render(encodeExchange(plan).program), rows([[2,-1,-1],[-1,-1,2],[-1,2,-1],[2,-1,-1]]));
    assert.equal(render(encodeExchange({...plan, values: [3,5,4]}).program),
        rows([[3,5,4],[4,3,5],[4,5,3],[5,3,4]]));
    assert.equal(compile(source.replace('>=', '>')), undefined);
    assert.equal(compile(source.replace('hi%-=1', 'hi%-=2')), undefined);
});
