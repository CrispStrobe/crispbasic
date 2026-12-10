// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {cp, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packageElectronStarter, starterSourceDirectory} from '../scripts/package-electron-starter.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {runSDL} from './helpers/electron-starter-sdl.mjs';

let directory;
let packaged;
const farewell = /Thanks for exploring Electron Starter\./;
const pages = text => [...text.matchAll(/CHOOSE AN ACTIVITY\s+([12])\/2/g)].map(match => Number(match[1]));

// Require the real native tokenizer and matching full SDL runtime. Source is
// snapshotted once so parallel development edits cannot mix package versions.
before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'crisp starter launch '));
    const sourceDir = join(directory, 'source snapshot');
    await cp(starterSourceDirectory, sourceDir, {recursive: true});
    const outputDir = join(directory, 'tokenized activities');
    packaged = await packageElectronStarter({sourceDir, outputDir, native: nativeOptions()});
}, {timeout: 60000});

after(async () => {
    if (directory) await rm(directory, {recursive: true, force: true});
});

async function runBinary(t, name, filename, keys, expectedOutput, setup = '') {
    assert.ok(filename.includes(' '), 'exercise CHAIN and @dir$ with spaces in the package path');
    const literal = filename.replaceAll('"', '""');
    return runSDL(t, name, `${setup}\nCHAIN "${literal}"`, {
        // Binary CHAIN replaces the test wrapper. Every subsequent transition
        // must be made by the packaged source, outside the process cwd.
        programPath: filename, keys, expectedOutput
    });
}

async function launch(t, outputDir, keys, expectedOutput = farewell) {
    return runBinary(t, 'intro', join(outputDir, 'intro.bbc'), keys, expectedOutput);
}

const journeys = [
    {name: 'clock', choice: 1, keys: '12\r34\r56\rQ', title: /CLOCK - follow the hands/},
    {name: 'sketch', choice: 2, keys: 'ddwwp2ssQ', title: /SKETCH - make your own picture/},
    {name: 'piano', choice: 3, keys: 'awsekQ', title: /P I A N O/},
    {name: 'marslander', choice: 4, keys: 'yx Q', title: /MARSLANDER  SCORE/}
];

for (const journey of journeys) {
    test(`packaged INTRO launches ${journey.name.toUpperCase()} and Q returns to the real menu`, {timeout: 30000}, async t => {
        const {text} = await launch(t, packaged.outputDir, `x${journey.choice}\r${journey.keys}Q\r`);
        assert.match(text, journey.title);
        assert.match(text, /WELCOME TO ELECTRON STARTER/);
        assert.deepEqual(pages(text), [1, 1]);
        assert.equal(text.match(/WELCOME TO ELECTRON STARTER/g)?.length, 1,
            'returning from an activity skips the welcome and its extra keypress');
        assert.doesNotMatch(text, /Cannot load |Menu unavailable/);
        assert.doesNotMatch(text, /STARTER_OK/, 'the packaged CHAIN must replace the test wrapper');
    });
}

test('one packaged SDL session runs several activities and returns after each', {timeout: 30000}, async t => {
    const {text} = await launch(t, packaged.outputDir, 'x2\rddQ3\rawsekQ9\rQQ\r');
    const sketchAt = text.indexOf('SKETCH - make your own picture');
    const pianoAt = text.indexOf('P I A N O');
    const messageAt = text.indexOf('MESSAGE - turning the page');
    assert.ok(sketchAt >= 0 && pianoAt > sketchAt && messageAt > pianoAt,
        'the actual programs execute in the requested order');
    assert.deepEqual(pages(text), [1, 1, 1, 1]);
    assert.equal(text.match(/WELCOME TO ELECTRON STARTER/g)?.length, 1);
    assert.doesNotMatch(text, /Cannot load |Menu unavailable|STARTER_OK/);
});

test('an activity launched from page two returns to page two', {timeout: 30000}, async t => {
    const {text} = await launch(t, packaged.outputDir, 'xN\r11\rQQ\r');
    assert.match(text, /BUGZAP  SCORE/);
    assert.deepEqual(pages(text), [1, 2, 2]);
    assert.doesNotMatch(text, /Cannot load |Menu unavailable/);
});

test('packaged INTRO reports a missing menu companion, then accepts another menu command', {timeout: 30000}, async t => {
    const incomplete = join(directory, 'missing companion activities');
    await cp(packaged.outputDir, incomplete, {recursive: true});
    await rm(join(incomplete, 'menu', 'clock.bbc'));
    const {text} = await launch(t, incomplete, 'x1\rxQ\r');
    const errorAt = text.indexOf('Cannot load clock. Press a key.');
    assert.ok(errorAt >= 0);
    assert.ok(text.lastIndexOf('CHOOSE AN ACTIVITY') > errorAt,
        'dismiss the error and redraw the menu before the queued Q exits');
    assert.deepEqual(pages(text), [1, 1]);
    assert.doesNotMatch(text, /CLOCK - set a time|STARTER_OK/);
});

test('a generated companion reports a missing return menu and ends gracefully', {timeout: 30000}, async t => {
    const incomplete = join(directory, 'missing return menu');
    await cp(packaged.outputDir, incomplete, {recursive: true});
    // Load the unchanged INTRO bytes under another name in the same root.
    // Its outward CHAIN still works, while the actual return target is absent.
    // @dir$ belongs to this initial program and remains fixed across CHAIN.
    await cp(join(incomplete, 'intro.bbc'), join(incomplete, 'start.bbc'));
    await rm(join(incomplete, 'intro.bbc'));
    const {text} = await runBinary(t, 'intro', join(incomplete, 'start.bbc'), 'x3\rQ',
        /Menu unavailable\. Run INTRO again\./);
    assert.match(text, /P I A N O/);
    assert.deepEqual(pages(text), [1]);
    assert.doesNotMatch(text, /Thanks for exploring|STARTER_OK/);
});

test('canonical packaged activity remains standalone even with a stale launcher cookie', {timeout: 30000}, async t => {
    const {text} = await runBinary(t, 'piano', join(packaged.outputDir, 'piano.bbc'), 'Q',
        /P I A N O/, 'Z%=&454C53:Y%=1');
    assert.doesNotMatch(text, /CHOOSE AN ACTIVITY|Menu unavailable|Thanks for exploring|STARTER_OK/);
});

test('a menu companion launched directly without a cookie also remains standalone', {timeout: 30000}, async t => {
    const {text} = await runBinary(t, 'piano', join(packaged.outputDir, 'menu', 'piano.bbc'), 'Q',
        /P I A N O/, 'Z%=0');
    assert.doesNotMatch(text, /CHOOSE AN ACTIVITY|Menu unavailable|Thanks for exploring|STARTER_OK/);
});

test('INTRO time entry is validated, retained after cancellation and reused across activities', {timeout: 30000}, async t => {
    const {text} = await launch(t, packaged.outputDir,
        'xT\r25:00:00\r12:34:56\rT\rQ\r1\rQ2\rQ1\rQQ\r');
    assert.match(text, /Use 00-23 hours and 00-59 min\/sec\./);
    assert.doesNotMatch(text, /CLOCK - set a time|Hours \(0-23\)/,
        'valid time entered in INTRO bypasses repeated clock setup');
    const clockViews = text.split('CLOCK - follow the hands').slice(1);
    assert.ok(clockViews.length >= 2, 'CLOCK opens before and after the drawing activity');
    const displayedSeconds = clockViews.map(view => {
        const time = view.match(/\b(\d\d):(\d\d):(\d\d)\b/);
        assert.ok(time, 'each CLOCK view displays a digital time');
        return Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]);
    });
    for (const seconds of displayedSeconds) assert.ok(seconds >= 45296 && seconds <= 45326,
        'the shared entered time survives both a cancelled reset and another program');
    assert.deepEqual(displayedSeconds, [...displayedSeconds].sort((a, b) => a - b));
    assert.match(text, /SKETCH - make your own picture/);
    assert.deepEqual(pages(text), [1, 1, 1, 1, 1, 1]);
    assert.doesNotMatch(text, /Cannot load |Menu unavailable|STARTER_OK/);
});

test('INTRO arrows, activity cards and Return launch the selected program and restore its selection', {timeout: 30000}, async t => {
    const down = String.fromCharCode(138);
    const {text} = await launch(t, packaged.outputDir, `x${down}\t\rddQ\tqQ\r`);
    assert.match(text, /TRY THIS/);
    assert.match(text, /Draw a house, undo a line, redo it\./);
    assert.match(text, /SKETCH - make your own picture/);
    assert.equal(text.match(/Draw a house, undo a line, redo it\./g)?.length, 2,
        'Tab after the activity opens the same selected card');
    assert.doesNotMatch(text, /Cannot load |Menu unavailable|Unknown choice/);
});

test('INTRO accepts complete names, edits input, and reports unknown names without launching them', {timeout: 30000}, async t => {
    const {text} = await launch(t, packaged.outputDir,
        'xmissing\r?missing\r PiAnOx\b \rQH\rxQ\r');
    assert.match(text, /Unknown choice\. Try a name, 1-19 or H\./);
    assert.match(text, /Try \?3 or \?piano for activity help\./);
    assert.match(text, /P I A N O/);
    assert.match(text, /YOUR FIRST FIVE MINUTES/);
    assert.doesNotMatch(text, /Cannot load |Menu unavailable/);
});

test('tour follows the index, replays the last stop and returns to that selection', async t => {
    const {text} = await launch(t, packaged.outputDir, 'G  QrQ ddQQ\tqQ\r');
    assert.match(text, /CASSETTE TOUR/);
    assert.match(text, /R replay KEYBOARD/);
    assert.ok(text.indexOf('1  Find the keys') < text.indexOf('SKETCH - make your own picture'));
    assert.equal(text.match(/1  Find the keys/g)?.length, 2);
    assert.match(text, /R replay SKETCH/);
    assert.match(text, /Draw a house, undo a line, redo it/);
    assert.doesNotMatch(text, /Cannot load |Unknown choice/);
});

test('tour side B shortcut, forward navigation, and the closing page run in the relocated package', async t => {
    const {text} = await launch(t, packaged.outputDir, 'xG\r2 Qnnnn n kQ\r');
    assert.match(text, /SIDE B/);
    assert.match(text, /R replay PATTERNS/);
    assert.match(text, /END OF THE TAPE/);
    assert.match(text, /Activities visited\s+1 \/ 17/);
    assert.match(text, /See you at the keys!/);
    assert.match(text, /Tour complete/);
    assert.deepEqual(pages(text), [1, 2]);
});

test('book tour can start at Solver and return to the browser', async t => {
    const {text} = await launch(t, packaged.outputDir, 'xB\r p QQ\r');
    assert.match(text, /BOOK TOUR/);
    assert.match(text, /Source  solver.bas/);
    assert.match(text, /Tour complete/);
    assert.deepEqual(pages(text), [1, 2]);
});

test('last menu row is accessible by arrow and number, and the final card can be revisited', async t => {
    const up = String.fromCharCode(139);
    const {text} = await launch(t, packaged.outputDir, 'x' + up + '\rQ19\rQ\tqQ\r');
    assert.equal(text.match(/END OF THE TAPE/g)?.length, 2);
    assert.match(text, /bye.bas/);
    assert.doesNotMatch(text, /Unknown choice|Cannot load/);
});

test('three-field clock entry survives a cancelled edit and a guided trip to CLOCK', async t => {
    const {text} = await launch(t, packaged.outputDir, 'GT12\r65\r34\r56\rT2\rQ\r nnnnn QQQ\r');
    assert.match(text, /Minutes \(0-59\)[\s\S]*Minutes \(0-59\)[\s\S]*Seconds \(0-59\)/);
    assert.match(text, /CLOCK - follow the hands[\s\S]*12:3[45]:\d\d/);
    assert.doesNotMatch(text, /CLOCK - set a time|Unknown choice|Cannot load/);
});

test('a complete cassette tour launches every main program, flips sides and returns from BYE', {timeout: 45000}, async t => {
    const stops = ['Q','Q','CVOZPQ','Q','Q\r','Q','Q','  ','34Q','Q','Q','Q','Q',' Q'];
    const {text} = await launch(t, packaged.outputDir, 'GT12:00:00\r ' + stops.map(input => ' ' + input).join('') + 'Q\r');
    const sources = [...text.matchAll(/Source  ([a-z]+)\.bas/g)].map(m => m[1]);
    assert.deepEqual(sources, ['keyboard','sketch','piano','dodgems','biorhythms','clock','gomoku',
        'message','patterns','marslander','bugzap','island','planets','bye']);
    assert.match(text, /P I A N O     Electron[\s\S]*Note C4/);
    assert.match(text, /Next on your tour is PATTERNS/);
    assert.match(text, /Activities visited\s+13 \/ 17/);
    assert.match(text, /Tour complete/);
    assert.doesNotMatch(text, /Menu unavailable|Cannot load |Unknown choice|STARTER_OK/);
});

test('book tour teaches a phrase, lands the chicken, draws a route and walks a maze', {timeout: 45000}, async t => {
    const stops = ['2Maya\rFind the river!\rN1Maya\rQ', 'C   Q',
        'PROCFORWARD(3)\rPROCRIGHT(90)\rPROCFORWARD(5)\rQ\r', '3TWHQ'];
    const {text} = await launch(t, packaged.outputDir, ' B\r ' + stops.map(input => ' ' + input).join('') + 'Q\r');
    assert.deepEqual([...text.matchAll(/Source  ([a-z]+)\.bas/g)].map(m => m[1]),
        ['greeter', 'rivergame', 'turtle', 'solver']);
    assert.match(text, /I remember you![\s\S]*Find the river!/);
    assert.match(text, /B Quick play[\s\S]*Crossings 1/);
    assert.match(text, /At \(6,4\) East[\s\S]*On target!/);
    assert.match(text, /TURTLE +X 1 +Y 2[\s\S]*Hint[\s\S]*Tour complete/);
});
