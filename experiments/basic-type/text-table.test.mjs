// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';
import target from './target.json' with {type: 'json'};

const demo = readFileSync(new URL('./examples/dispatch.bas', import.meta.url), 'utf8');

test('CASE selects the first matching output during shaping', () => {
    const {program, mode, textSpecialized} = compileGrid(demo);
    assert.equal(mode, 'text-table');
    assert.equal(textSpecialized, true);
    const original = render(program);
    const selector = target.decisionEqualityBase + target.decisionEqualitySize;
    for (const [index, result] of [[1, 'Check lights?'], [2, '!Check lights']]) {
        const stream = Array.from(program);
        for (let i = 0; i < stream.length && stream[i].codePointAt(0) !== target.decisionBase + 97; i++)
            if (stream[i].codePointAt(0) === selector) stream[i] = String.fromCodePoint(selector + index);
        assert.equal(render(stream.join('')), original.replace('Check lights!', result));
    }
});

test('read-only tables support descending visits and reject invalid subscripts or writes', () => {
    const reverse = demo.replace('0 TO 3', '3 TO 0 STEP -1');
    assert.ok(render(compileGrid(reverse).program).startsWith('Booth: Start recording!\r\n'));
    for (const change of [demo.replace('0 TO 3', '0 TO 4'), demo.replace('i%,1', 'i%,2'),
        demo.replace('NEXT', 'job$(i%,0)="new"\nNEXT'), demo.replace('WHEN "?"', 'WHEN "!"')])
        assert.throws(() => compileGrid(change));
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('nested table visits preserve 41 returns and the final blank line', {skip: !corpus}, () => {
    const source = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/old_lady_swallowed_a_fly.bas'), 'utf8');
    const result = render(compileGrid(source).program);
    assert.equal(result.length, 1565);
    assert.equal(result.split('\r\n').length, 42);
    assert.ok(result.endsWith('\r\n\r\n'));
});
