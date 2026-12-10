// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {runBasic} from './helpers/electron-starter.mjs';

const lines = result => result.text.replace(/\r\n/g, '\n').trim().split('\n');

test('piano keeps labelled octaves within the BBC sound range', async t => {
    const result = await runBasic(t, 'piano', `
PROCpianoInit
PRINT STR$(pianoOctave%);",";STR$(FNpianoPitch(0));",";STR$(FNpianoPitch(12))
FOR octave%=3 TO 7
PRINT STR$(FNpianoPitchAt(0,octave%));",";STR$(FNpianoPitchAt(12,octave%))
NEXT
PRINT FNpianoLabel$(0,4);",";FNpianoLabel$(1,4);",";FNpianoLabel$(12,4)
PROCpianoOctave(-20):PRINT STR$(pianoOctave%)
PROCpianoOctave(20):PRINT STR$(pianoOctave%)
PRINT STR$(FNpianoPitchAt(0,2));",";STR$(FNpianoPitchAt(13,4))
`);
    assert.deepEqual(lines(result), [
        '4,53,101', '5,53', '53,101', '101,149', '149,197', '197,245',
        'C4,C#4,C5', '3', '7', '-1,-1'
    ]);
});

test('piano stores notes and octaves together, bounds the score, and preserves it with printing off', async t => {
    const result = await runBasic(t, 'piano', `
PROCpianoInit
FOR i%=0 TO 24
  pianoOctave%=3+(i% MOD 5)
  PROCpianoRecord(i% MOD 13)
NEXT
PRINT STR$(pianoCount%);",";STR$(pianoDropped%)
PRINT STR$(pianoNotes%(0));",";STR$(pianoOctaves%(0));",";STR$(pianoNotes%(23));",";STR$(pianoOctaves%(23))
PROCpianoAction("N"):PROCpianoAction("A")
PRINT STR$(pianoPrint%);",";STR$(pianoCount%);",";STR$(pianoSoundPitch%)
PROCpianoAction("N"):PROCpianoAction("C")
PRINT STR$(pianoPrint%);",";STR$(pianoCount%);",";STR$(pianoDropped%);",";STR$(pianoOctave%)
`);
    assert.deepEqual(lines(result), ['24,1', '1,4,11,7', '0,24,197', '-1,0,0,7']);
});

test('piano playback uses stored octaves, terminates, and live input interrupts it', async t => {
    const result = await runBasic(t, 'piano', `
PROCpianoInit:PROCpianoAction("A"):PROCpianoAction("]"):PROCpianoAction("K")
PROCpianoAction("P")
PRINT STR$(pianoPlaying%);",";STR$(pianoCount%)
PROCpianoPlayStep
PRINT STR$(pianoSoundPitch%);",";STR$(pianoPlaying%);",";STR$(pianoActive%)
PROCpianoPlayStep
PRINT STR$(pianoSoundPitch%);",";STR$(pianoPlaying%);",";STR$(pianoActive%)
PROCpianoPlayStep
PRINT STR$(pianoSoundPitch%);",";STR$(pianoPlayIndex%)
PROCpianoAction("P"):PROCpianoAction("S")
PRINT STR$(pianoPlaying%);",";STR$(pianoSoundPitch%);",";STR$(pianoCount%)
PROCpianoAction("P"):PROCpianoAction("Q")
PRINT STR$(pianoPlaying%);",";STR$(pianoQuit%)
`);
    assert.deepEqual(lines(result), ['-1,2', '53,-1,0', '149,0,1', '-1,2', '0,109,3', '0,-1']);
});

test('piano ignores malformed input, handles empty playback and timer rollover', async t => {
    const result = await runBasic(t, 'piano', `
PROCpianoInit:PROCpianoAction(""):PROCpianoAction("AW"):PROCpianoAction("?")
PROCpianoAction("P"):PROCpianoPlayStep
PRINT STR$(pianoCount%);",";STR$(pianoPlaying%);",";STR$(pianoSoundPitch%)
PROCpianoRecord(-1):PROCpianoRecord(13)
PRINT STR$(pianoCount%)
PRINT STR$(FNpianoElapsed(-2147483596,2147483600));",";STR$(FNpianoElapsed(130,100))
`);
    assert.deepEqual(lines(result), ['0,0,-1', '0', '100,30']);
});
