// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileSequences} from './sequences.mjs';
import {render} from './test-shape.mjs';

const compile = s => compileSequences(parseCompilerSource(s), 'fixture.bas');

function subsequences(values = ['a', 'bee', 'c', 'd']) {
    return `DIM labels$(${values.length - 1})
labels$()=${values.map(v => '"' + v + '"').join(',')}
PRINT "Selections"
PROCchoose(labels$())
END
DEF PROCchoose(items$())
LOCAL i%, j%, gap%, last%, bits%, start%, skip%, prefix$, line$
last%=DIM(items$(),1)
FOR start%=0 TO last%-2
  FOR gap%=start%+1 TO last%-1
    prefix$="<"
    FOR i%=start% TO gap%-1
      prefix$+=items$(i%)+"| "
    NEXT
    FOR skip%=1 TO last%-gap%
      bits%=last%+1-gap%-skip%
      FOR i%=1 TO 2^bits%-1 STEP 2
        line$=prefix$
        FOR j%=0 TO bits%-1
          IF i% AND 2^j% line$+=items$(gap%+skip%+j%)+"| "
        NEXT
        PRINT LEFT$(LEFT$(line$))+">"
      NEXT
    NEXT
  NEXT
NEXT
ENDPROC
`;
}

function ranges(values) {
    return `input$="${values}"
PRINT FNcondense(input$)
END
DEF FNcondense(text$)
LOCAL head%, at%, size%, item%, output$
head%=VAL(text$)
REPEAT
  at%=INSTR(text$,",",at%+1)
  item%=VAL(MID$(text$,at%+1))
  IF item%=head%+size%+1 THEN
    size%+=1
  ELSE
    CASE size% OF
      WHEN 0: output$+=STR$(head%)+","
      WHEN 1: output$+=STR$(head%)+","+STR$(head%+size%)+","
      OTHERWISE: output$+=STR$(head%)+"-"+STR$(head%+size%)+","
    ENDCASE
    size%=0
    head%=item%
  ENDIF
UNTIL at%=0
=LEFT$(output$)
`;
}

test('font mask bits choose the optional subsequence elements', () => {
    const result = compile(subsequences());
    assert.equal(result?.mode, 'sets');
    assert.equal(render(result.program), 'Selections\r\n<a| c>\r\n<a| c| d>\r\n<a| d>\r\n<a| bee| d>\r\n<bee| d>\r\n');
    const before = String.fromCodePoint(0xf0301, 0xf026d);
    const after = String.fromCodePoint(0xf0303, 0xf026d);
    assert.equal(render(result.program.replace(before, after)).split('\r\n')[1], '<a| c| d>');
});

test('font detects adjacency and formats short and long signed ranges', () => {
    const result = compile(ranges('-2,-1,0,2,4,5'));
    assert.equal(result?.wide, true);
    assert.equal(render(result.program), '-2-0,2,4,5\r\n');
    const short = compile(ranges('0,1,2'));
    const replacement = short.program.replace('B=0↵C=1↵C=C-B', 'B=0↵C=3↵C=C-B');
    assert.notEqual(replacement, short.program);
    assert.equal(render(replacement), '0,1,2\r\n');
});

test('unmatched sequence operations decline structural lowering', () => {
    assert.equal(compile(subsequences().replace('STEP 2', 'STEP 1')), undefined);
    assert.equal(compile(ranges('1,2,3').replace('size%+=1', 'size%+=2')), undefined);
});
