// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid} from './runner.mjs';
import {render} from './test-shape.mjs';

const source = readFileSync(new URL('./examples/distance.bas', import.meta.url), 'utf8');
const route = coordinates => source.replace(/FNarc\(.+?\)/, 'FNarc(' + coordinates + ')')
    .replace('London to New York', 'Arc');

test('great-circle distances cross the date line and omit trailing fractional zeros', () => {
    for (const [coordinates, expected] of [['-12,170,7,-170', '3058.44099'], ['0,0,0,30', '3335.8478'],
        ['0,0,0,40', '4447.79707']])
        assert.equal(render(compileGrid(route(coordinates)).program), 'Arc = ' + expected + ' km\r\n');
});

test('fractional contributions carry into kilometres during shaping', () => {
    const {program} = compileGrid(source);
    assert.equal(render(program), 'London to New York = 5570.22218 km\r\n');
    // Reduce a fractional contribution by 0.3 km without recompiling.
    const changed = program.replace(/A=(\d+)↵B=B\+A/, (_, v) => 'A=' + (Number(v) - 30000) + '↵B=B+A');
    assert.equal(render(changed), 'London to New York = 5569.92218 km\r\n');
});

test('reject invalid coordinates, unsupported ranges and changes to the formula', () => {
    for (const text of [route('0,0,0,1'), route('0,0,0,179'), route('91,0,45,0'), route('0,181,0,150'),
        source.replace('h+=', 'h='), source.replace('COSRAD', 'SINRAD'), source.replace('6371', '1')])
        assert.throws(() => compileGrid(text));
});

const corpus = process.env.CRISP_FONT_CORPUS;
test('vector chord length matches native BASIC and checks each component', {skip: !corpus}, () => {
    const text = readFileSync(join(corpus,
        'tier2-copyleft/rosettacode-bbc-basic/haversine_formula.bas'), 'utf8');
    assert.equal(render(compileGrid(text).program), 'Distance = 2887.25995 km\r\n');
    for (const part of ['COSRAD(e1-e2)', 'SINRAD(e1-e2)', 'SINRAD(n2)', 'MOD(d())']) {
        assert.ok(text.includes(part));
        assert.throws(() => compileGrid(text.replace(part, '1')));
    }
});
