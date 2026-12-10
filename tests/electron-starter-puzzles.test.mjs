// SPDX-License-Identifier: BSD-3-Clause
// Exercise the shipped puzzle procedures in the real native BASIC runtime.
import assert from 'node:assert/strict';
import test from 'node:test';
import {runBasic} from './helpers/electron-starter.mjs';

const lines = result => result.text.replace(/\r\n/g, '\n').trim().split('\n');

test('river undo recovers an unsafe crossing and ignores an absent passenger', async t => {
    const result = await runBasic(t, 'rivergame', `
PROCriverReset:PROCriverUndo
PRINT STR$(FNriverState);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverMove(0)
PRINT STR$(riverStatus%);",";STR$(riverHistoryCount%);",";FNriverMessage$
PROCriverHint
PRINT riverHint$
PROCriverUndo
PRINT STR$(FNriverState);",";STR$(riverStatus%);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverMove(2):PROCriverMove(1)
PRINT STR$(FNriverState);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverUndo
PRINT STR$(FNriverState);",";STR$(riverStatus%);",";STR$(riverMoves%)
`);
    assert.deepEqual(lines(result), [
        '0,0,0', '2,1,Fox and chicken alone! U undoes.', 'U undoes the unsafe crossing.',
        '0,1,0,0', '5,1,1', '0,1,0'
    ]);
});

test('river undo can revisit the winning crossing and bounds long experiment history', async t => {
    const result = await runBasic(t, 'rivergame', `
PROCriverReset
PROCriverMove(2):PROCriverMove(0):PROCriverMove(1):PROCriverMove(2):PROCriverMove(3):PROCriverMove(0):PROCriverMove(2)
PROCriverUndo
PRINT STR$(FNriverState);",";STR$(riverStatus%);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverMove(2)
PRINT STR$(FNriverWon);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverReset
FOR i%=1 TO 140:PROCriverMove(2):NEXT
PRINT STR$(FNriverState);",";STR$(riverMoves%);",";STR$(riverHistoryCount%);",";STR$(LEN(FNriverTrail$))
FOR i%=1 TO 129:PROCriverUndo:NEXT
PRINT STR$(FNriverState);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
PROCriverMove(2)
PRINT STR$(FNriverState);",";STR$(riverMoves%);",";STR$(riverHistoryCount%)
`);
    assert.deepEqual(lines(result), ['10,1,6,6', '-1,7,7', '0,140,128,29', '0,12,0', '5,13,1']);
});

test('river hints reveal one shortest safe move from every safe arrangement without moving pieces', async t => {
    const result = await runBasic(t, 'rivergame', `
PROCriverReset
FOR state%=0 TO 15
  PROCriverState(state%)
  IF FNriverSafe THEN
    riverStatus%=1:PROCriverHint
    PRINT STR$(state%);",";STR$(FNriverState);",";STR$(riverHintCargo%);",";STR$(riverHintSteps%);",";STR$(riverMoves%)
  ENDIF
NEXT
`);
    // These are the ten safe arrangements of the four-bit puzzle, with
    // independently enumerated distances to all four occupants on the far bank.
    assert.deepEqual(lines(result), [
        '0,0,2,7,0', '2,2,3,3,0', '4,4,1,5,0', '5,5,0,6,0', '7,7,2,4,0',
        '8,8,1,3,0', '10,10,2,1,0', '11,11,0,2,0', '13,13,2,4,0', '15,15,-1,0,0'
    ]);
});

test('following river hints reaches the seven-crossing solution and keeps correct history arrows', async t => {
    const result = await runBasic(t, 'rivergame', `
PROCriverReset
FOR i%=1 TO 7
  PROCriverHint
  PROCriverMove(riverHintCargo%)
  IF NOT FNriverSafe PRINT "UNSAFE"
NEXT
PRINT STR$(FNriverWon);",";STR$(riverMoves%);",";STR$(riverStatus%)
PRINT FNriverTrail$
PROCriverHint
PRINT riverHint$
PROCriverReset:PROCriverMove(1)
PRINT FNriverMessage$
`);
    assert.deepEqual(lines(result), [
        '-1,7,3', 'Recent: C> 0< F> C< G> 0< C> ',
        'Seven crossings is the shortest route.', 'Chicken and grain alone! U undoes.'
    ]);
});

test('maze pause and single stepping preserve a search instead of restarting it', async t => {
    const result = await runBasic(t, 'solver', `
PROCmazeClear:PROCmazeKey("n")
PRINT STR$(mazeSearch%);",";STR$(mazePaused%);",";STR$(mazeVisited%);",";STR$(mazeCurrentX%);",";STR$(mazeCurrentY%)
FOR i%=1 TO 12:PROCmazeTick:NEXT
PRINT STR$(mazeVisited%)
PROCmazeKey("p"):PROCmazeTick
PRINT STR$(mazeVisited%);",";STR$(mazePaused%)
PROCmazeKey("p"):PROCmazeTick
PRINT STR$(mazeVisited%);",";STR$(mazePaused%)
PROCmazeKey("n"):PROCmazeTick
PRINT STR$(mazeVisited%);",";STR$(mazePaused%)
PROCmazeKey("x"):PROCmazeTick
PRINT STR$(mazeSearch%);",";STR$(mazeVisited%);",";STR$(mazeTail%);",";STR$(mazeCurrentX%)
`);
    assert.deepEqual(lines(result), ['0,-1,1,1,1', '1', '2,0', '2,-1', '3,-1', '-1,0,0,-1']);
});

test('maze edits cancel the old search, protect endpoints and accept arrow navigation', async t => {
    const result = await runBasic(t, 'solver', `
PROCmazeClear:PROCmazeKey("p"):PROCmazeTick
PROCmazeKey(" ")
PRINT STR$(maze%(1,1));",";STR$(mazeSearch%)
PROCmazeKey(CHR$(137)):PROCmazeKey(" ")
PRINT STR$(mazeCursorX%);",";STR$(mazeCursorY%);",";STR$(maze%(2,1));",";STR$(mazeSearch%);",";STR$(mazeVisited%)
PROCmazeKey("b")
PRINT STR$(mazeStartX%);",";STR$(mazeStartY%);",";STR$(maze%(2,1))
PROCmazeKey("e")
PRINT STR$(mazeEndX%);",";STR$(mazeEndY%)
PROCmazeKey(CHR$(139)):PROCmazeKey("e")
PRINT STR$(mazeEndX%);",";STR$(mazeEndY%);",";STR$(mazeSearch%)
FOR i%=1 TO 20:PROCmazeKey(CHR$(136)):PROCmazeKey(CHR$(138)):NEXT
PRINT STR$(mazeCursorX%);",";STR$(mazeCursorY%)
PROCmazeKey("q"):PRINT STR$(mazeQuit%)
`);
    assert.deepEqual(lines(result), [
        '0,0', '2,1,1,-1,0', '2,1,0', '15,9', '2,2,-1', '1,1', '-1'
    ]);
});

test('maze presets expose contrasting searches with valid shortest routes', async t => {
    const result = await runBasic(t, 'solver', `
FOR preset%=1 TO 3
  PROCmazeKey(STR$(preset%)):PROCmazeSearchStart
  steps%=0
  WHILE mazeSearch%=0 AND steps%<188
    PROCmazeSearchStep:steps%+=1
  ENDWHILE
  bad%=0:count%=0
  FOR y%=0 TO 10
    FOR x%=0 TO 16
      IF mazePath%(x%,y%) THEN
        count%+=1
        IF maze%(x%,y%) bad%+=1
      ENDIF
    NEXT
  NEXT
  PRINT STR$(mazePreset%);",";STR$(mazeSearch%);",";STR$(mazeLength%);",";STR$(count%);",";STR$(bad%);",";STR$(mazeTail%<=187)
NEXT
`);
    assert.deepEqual(lines(result), ['1,1,79,79,0,-1', '2,1,23,23,0,-1', '3,1,23,23,0,-1']);
});

test('maze marks frontier separately from explored cells and keeps the queue accounting exact', async t => {
    const result = await runBasic(t, 'solver', `
PROCmazeClear:PROCmazeSearchStart:PROCmazeSearchStep
PRINT STR$(mazeSeen%(1,1));",";STR$(mazeSeen%(2,1));",";STR$(mazeSeen%(1,2));",";STR$(mazeTail%-mazeHead%)
FOR i%=1 TO 12:PROCmazeSearchStep:NEXT
explored%=0:frontier%=0
FOR y%=0 TO 10
  FOR x%=0 TO 16
    IF mazeSeen%(x%,y%)=1 frontier%+=1
    IF mazeSeen%(x%,y%)=2 explored%+=1
  NEXT
NEXT
PRINT STR$(explored%=mazeVisited%);",";STR$(frontier%=mazeTail%-mazeHead%);",";STR$(explored%+frontier%=mazeTail%)
PROCmazeKey("c")
PRINT STR$(mazeSeen%(1,1));",";STR$(mazeVisited%);",";STR$(mazeTail%)
`);
    assert.deepEqual(lines(result), ['2,1,1,2', '-1,-1,-1', '0,0,0']);
});

for (const [name, reset, change, state] of [
    ['rivergame', 'PROCriverReset', 'PROCriverMove(2):PROCriverHint',
        'STR$(FNriverState)+","+STR$(riverMoves%)+","+STR$(riverHistoryCount%)+","+STR$(riverHintCargo%)'],
    ['solver', 'PROCmazeInit', 'PROCmazeSearchStart:PROCmazeSearchStep',
        'STR$(mazeSearch%)+","+STR$(mazeVisited%)+","+STR$(mazeTail%)+","+STR$(mazeSeen%(1,1))']
]) test(`${name}: one thousand resets retain bounded native storage and restore clean state`, async t => {
    const result = await runBasic(t, name, `
before%%=0:after%%=0:i%=0
${reset}
FOR i%=1 TO 10:${change}:${reset}:NEXT
DIM before%% -1
FOR i%=1 TO 1000:${change}:${reset}:NEXT
DIM after%% -1
PRINT after%%-before%%
PRINT ${state}
`);
    assert.deepEqual(lines(result), ['0', name === 'rivergame' ? '0,0,0,-1' : '-1,0,0,0']);
});
