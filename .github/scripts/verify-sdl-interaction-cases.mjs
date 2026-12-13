import assert from 'node:assert/strict';

// Keep the acceptance inventory independent of the browser test registrations.
// A duplicate passing record must not substitute for a missing target or case.
const cases = [
    ...['readback', 'keyboard', 'mouse', 'timing', 'sound', 'system-flags'].map(
        fixture => fixture + ' matches actual full SDL source'),
    'display origin shifts mouse coordinates like the SDL interpreter',
    'display pan and zoom match the SDL interpreter',
    'window fullscreen and VDU fields match the SDL interpreter',
    'locked directory sort and EVAL match the SDL interpreter',
    'BASIC memory bounds and directory descriptor match the SDL interpreter',
    'CHAIN recovers from a missing file and hands the display to tokenized BASIC',
    'SDLIDE window title, performance counter and render hint match the SDL interpreter',
    'SDLIDE palette save and restore match SDL interpreter colours',
    'SDLIDE mouse capture and clipboard calls match the SDL interpreter',
    'SDLIDE synthetic keys preserve byte order and queue bounds',
    'audio device closes and reopens like the SDL interpreter',
    'OS commands and host values match actual full SDL source',
    'cancellation releases blocked input timing sound and readback requests',
    'physical Escape stops pending input and timing requests',
    '*KEY definitions expand through the original key reader',
    'ON ERROR traps Escape during GET and INKEY as error 17',
    'ON TIME, MOUSE, CLOSE, MOVE and SYS handlers match the reference SDL interpreter',
    '*ESC OFF queues Escape as 27 and *ESC ON restores interruption'
];
const expectedNames = ['wasm32-wasi', 'wasm32-brickwright'].flatMap(
    target => cases.map(name => target + ' ' + name)).sort();

export function verifySDLInteractionCases(interaction) {
    assert.equal(interaction.expectedTests, expectedNames.length, 'registered SDL interaction case count');
    assert.deepEqual(interaction.tests.map(test => test.name).sort(), expectedNames,
        'the receipt must contain every required SDL interaction case exactly once');
    for (const test of interaction.tests)
        assert.equal(test.status, 'passed', test.name);
}
