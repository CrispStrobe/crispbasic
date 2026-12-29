// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {clockProgram} from './clock.mjs';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

test('clock sums vectors across midnight and pads all three fields', () => {
    const {program} = clockProgram([86390, 20], 'Time ', 1);
    assert.equal(render(program), 'Time 00:00:05\r\n');
    assert.equal(render(clockProgram([3660, 3664], '', 1).program), '01:01:02\r\n');
    assert.equal(render(clockProgram([43198, 43204], '', 1).program), '12:00:01\r\n');
});

test('clock arithmetic stays live after export', () => {
    const {program} = clockProgram([60, 60], '', 1);
    assert.equal(render(program), '00:01:00\r\n');
    const changed = program.replace(/C=(\d+)/, (_, v) => 'C=' + (Number(v) + 4400));
    assert.equal(render(changed), '00:01:01\r\n');
});

test('clock refuses ambiguous rounding, midnight endpoints and wide spreads', () => {
    for (const times of [[61, 62], [1, 86399], [60, 43260], [1, 10000]])
        assert.equal(clockProgram(times, '', 1), undefined);
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('mean time checks conversion, quadrant logic, array traversal and DATA', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/averagesmean_time_of_day.bas'), 'utf8');
    assert.equal(render(compileGrid(source).program), 'Mean time is 23:47:43\r\n');
    const shifted = source.replace(/DATA .+/, 'DATA 07:00:10, 06:59:54, 07:00:06, 06:59:58');
    assert.equal(render(compileGrid(shifted).program), 'Mean time is 07:00:02\r\n');
    for (const [part, change] of [['SINRAD', 'COSRAD'], ['+PI', '-PI'], ['MOD 60', 'MOD 50'],
        ['23:00:17', '25:00:17'], ['N% = 0', 'N% = 1'], ['A% * 60', 'A% * 12']]) {
        const mutant = source.replace(part, change);
        assert.notEqual(source, mutant);
        assert.throws(() => compileGrid(mutant), part);
    }
});
