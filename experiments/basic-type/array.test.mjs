// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {render} from './test-shape.mjs';
import {compileGrid} from './runner.mjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileSwitches} from './switches.mjs';
import {compileScan} from './scans.mjs';
import {compileRanks} from './ranks.mjs';

const file = path => readFileSync(new URL(path, import.meta.url));
const example = name => file('examples/' + name + '.bas').toString();
const shape = program => render(program).replaceAll('\r\n', '\n');

test('switches emit each update, including cancelling flips', () => {
    const src = example('switches');
    const {program} = compileGrid(src);
    const flip = String.fromCodePoint(0xf0201);
    assert.equal(program.split(flip).length - 1, 10);
    assert.equal(shape(program.replace(flip, '')), 'Lamp 3\nLamp 4\nLamp 8\nLamp 9\nLamp 10\n');
    assert.equal(shape(compileGrid(src.replace('IF lamps', 'IF NOT lamps')).program),
        'Lamp 1\nLamp 5\nLamp 6\nLamp 7\nLamp 11\nLamp 12\n');
    for (const invalid of [src.replace('12 STEP', '14 STEP'), src.replace('NOT', '-'), src.replace('STEP 2', 'STEP 0')])
        assert.equal(compileSwitches(parseCompilerSource(invalid)), undefined);
});

test('direction is encoded in the operands and can be reversed', () => {
    const source = example('sort');
    const desc = compileGrid(source.replace('>', '<'));
    assert.equal(shape(desc.program), [105, 28, 4, 0, -7, -7].map(n => String(n).padStart(10)).join('') + '\n');
});

test('rank traversal branches in the WIDE font', () => {
    const source = example('weights');
    const {program} = compileGrid(source);
    assert.equal(shape(program.replaceAll('IF C>=0', 'IF C<0')), '-15\n');
    assert.equal(compileRanks(parseCompilerSource(source.replace('ABCB', 'ABXD'))), undefined);
});

test('prefix and suffix comparisons handle repeated and empty matches', () => {
    const source = 'DIM v%(2)\nv%()=1,0,1\nPRINT FNpick(v%())\nEND\n' +
        'DEF FNpick(x%())\nLOCAL k%,left%,sum%,out$\nsum%=SUM(x%())\n' +
        'FOR k%=0 TO DIM(x%(),1)\nIF left%=sum%-left%-x%(k%) THEN out$+=STR$(k%)+"|"\n' +
        'left%+=x%(k%)\nNEXT\n=LEFT$(out$)';
    const {program} = compileGrid(source);
    assert.equal(shape(program), '1\n');
    assert.equal(shape(program.replaceAll('IF A=0', 'IF A<>0')), '0|2\n');
    assert.equal(shape(compileGrid(source.replace('1,0,1', '1,2,4')).program), '\n');
    assert.equal(compileScan(parseCompilerSource(source.replace('left%+=', 'left%-='))), undefined);
});

test('set membership, separators and both IF arms follow the encoded byte', () => {
    const {program, mode} = compileGrid(example('sets'));
    assert.equal(mode, 'sets');
    const byte = n => String.fromCodePoint(0xf0300 + n);
    assert.equal(shape(program.replaceAll(byte(6), byte(7))),
        'Warm: red/gold\nCool: red/green/blue\nTogether: red/green/blue/gold\nShared colours\n');
    assert.equal(shape(program.replaceAll(byte(9), byte(0))),
        'Warm: \nCool: green/blue\nTogether: green/blue\nNo overlap\n');
});

test('set operators handle the high bit, complements and equality', () => {
    const source = example('sets').replace('paint$(3)', 'paint$(7)').replace('"gold"', '"gold","a","b","c","d"')
        .replace('TO 3', 'TO 7').replace('%1001', '%10000001').replace('%0110', '%10000010')
        .replace('warm% OR cool%', 'warm% EOR cool%').replace('IF warm% AND cool%', 'IF (warm% AND NOT cool%)=1');
    assert.equal(shape(compileGrid(source).program),
        'Warm: red/d\nCool: green/d\nTogether: red/green\nShared colours\n');
    assert.equal(shape(compileGrid(source.replace('=1 THEN', '=0 THEN')).program).split('\n')[3], 'No overlap');
});
