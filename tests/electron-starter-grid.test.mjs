// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {runBasic} from './helpers/electron-starter.mjs';

const lines = result => result.text.trim().split(/\r?\n/);
const pose = `PRINT STR$(turtleX);",";STR$(turtleY);",";STR$(turtleAngle);",";STR$(turtleLines%);",";STR$(turtleHistoryCount%);",";STR$(turtlePen%);",";STR$(turtleColour%)`;

test('GRID and FREE retain independent strokes, colours, pen settings and command histories', async t => {
    const result = await runBasic(t, 'turtle', `
PROCturtleReset:PROCturtleCommand("INK 3; F 150; U")
PROCturtleCommand(" grid ")
${pose}
PROCturtleCommand("F 3; R 90; F 5")
${pose}
PRINT FNturtleHeading$;",";STR$(FNturtleAtGoal)
PROCturtleCommand("FREE")
${pose}
PRINT STR$(turtleFromX(0));",";STR$(turtleToX(0));",";STR$(turtleInk%(0))
PROCturtleCommand("GRID")
PRINT STR$(turtleFromX(1));",";STR$(turtleToX(1));",";STR$(turtleInk%(1))
PROCturtleCommand("Z")
${pose}
PROCturtleCommand("SQUARE")
${pose}
PROCturtleCommand("C")
${pose}
PROCturtleCommand("FREE")
${pose}
PROCturtleCommand("UNDO")
${pose}
`);
    assert.deepEqual(lines(result), [
        '1,1,90,0,0,-1,2', '6,4,0,2,1,-1,2', 'East,-1', '790,576,0,1,1,0,3', '640,790,3',
        '1,6,2', '1,1,90,0,0,-1,2', '1,1,90,4,1,-1,2', '1,1,90,0,0,-1,2', '790,576,0,1,1,0,3',
        '640,576,0,0,0,-1,2'
    ]);
});

test('GRID refuses malformed sequences atomically and stops a valid route at the first edge', async t => {
    const result = await runBasic(t, 'turtle', `
PROCturtleReset:PROCturtleCommand("GRID")
PROCturtleCommand("F 4; L 45")
PRINT STR$(turtleValid%)
PROCturtleCommand("F 5; B .25")
PRINT STR$(turtleValid%)
PROCturtleCommand("F 1; SPIRAL")
PRINT STR$(turtleValid%)
PROCturtleCommand("F 2; FREE")
PRINT STR$(turtleValid%)
${pose}
PROCturtleCommand("F 19; R 90; F 30; L 90")
${pose}
PRINT STR$(turtleClipped%)
PROCturtleCommand("U; HOME; R 180; B 3; D")
${pose}
PROCturtleCommand("B 50")
${pose}
PROCturtleCommand("Z")
${pose}
`);
    assert.deepEqual(lines(result), [
        '0', '0', '0', '0', '1,1,90,0,0,-1,2', '30,20,0,2,1,-1,2', '-1',
        '1,4,270,2,2,-1,2', '1,20,270,3,3,-1,2', '1,4,270,2,2,-1,2'
    ]);
});

test('GRID offers executable route hints for all headings and five goals without moving automatically', async t => {
    const result = await runBasic(t, 'turtle', `
PROCturtleReset:PROCturtleCommand("GRID"):PROCturtleCommand("?")
PRINT turtleNotice$
FOR goal%=0 TO 4
  FOR face%=0 TO 3
    FOR place%=0 TO 3
      PROCturtleCommand("C")
      IF place%=1 turtleX=turtleGoalX%
      IF place%=2 turtleY=turtleGoalY%
      IF place%=3 turtleX=30:turtleY=20
      turtleAngle=90*face%
      oldX=turtleX:oldY=turtleY
      PROCturtleCommand("?")
      IF turtleX<>oldX OR turtleY<>oldY OR turtleHistoryCount%<>0 PRINT "mutated"
      IF NOT FNturtleAtGoal PROCturtleCommand(turtleNotice$)
      IF NOT FNturtleAtGoal OR NOT turtleValid% OR turtleClipped% PRINT "bad route"
    NEXT
  NEXT
  PROCturtleCommand("NEXT")
NEXT
PRINT STR$(turtleGoalX%);",";STR$(turtleGoalY%)
`);
    assert.deepEqual(lines(result), ['F 3; R 90; F 5', '6,4']);
});

test('GRID accepts the five observed Turtle spellings and validates the whole line before moving', async t => {
    const result = await runBasic(t, 'turtle', `
PROCturtleReset:PROCturtleCommand("GRID")
PROCturtleCommand("procforward(3); procright(90); PROCFORWARD(5)")
${pose}
PROCturtleCommand("PROCPENUP; PROCLEFT(90); PROCFORWARD(3)")
${pose}
PROCturtleCommand("PROCPENDOWN; PROCFORWARD(2)")
${pose}
FOR i%=1 TO 6
  READ bad$
  PROCturtleCommand("F 1; "+bad$)
  IF turtleValid% PRINT "accepted "+bad$
NEXT
${pose}
PROCturtleCommand("Z")
${pose}
DATA "PROCLEFT(23)","PROCFORWARD(2+3)","PROCBACK(1)","PROCLEFT()","PROCLEFT(90","PROCPENUP(1)"
`);
    assert.deepEqual(lines(result), ['6,4,0,2,1,-1,2', '6,7,90,2,2,0,2', '6,9,90,3,3,-1,2',
        '6,9,90,3,3,-1,2', '6,7,90,2,2,0,2']);
});
