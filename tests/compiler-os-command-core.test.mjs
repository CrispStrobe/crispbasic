// SPDX-License-Identifier: BSD-3-Clause
// Star-command statements. Expected classifications and ON/OFF values are
// anchored to the pinned bbccli.c lookup and console interpreter
// (validation/ide-escape-20261204), not derived from this implementation.
import assert from 'node:assert/strict';
import test from 'node:test';
import {compileSource, CompileError} from '../src/compiler/index.mjs';
import {parseOnOff, resolveOSCommand} from '../src/compiler/os-command.mjs';
import {GRAPHICS_OPERATIONS, graphicsOperation, graphicsOperationRevision} from '../src/graphics-protocol.mjs';

const wasm = source => compileSource(source, {target: 'wasm32-wasi', filename: 'esc.bas'});
const requests = c => [...c.matchAll(/cb_platform_graphics_request\((\d+),/g)].map(m => Number(m[1]));
const refuses = (source, code, line, column, options = {target: 'wasm32-wasi'}) => assert.throws(
    () => compileSource(source, {filename: 'esc.bas', ...options}), error => {
        assert.ok(error instanceof CompileError, String(error));
        assert.equal(error.code, code, error.message);
        assert.equal(error.line, line, error.message);
        if (column !== undefined) assert.equal(error.column, column, error.message);
        return true;
    });

test('reference command lookup: binary search, dot abbreviation, RUN fallback and catalogue', () => {
    for (const [text, name] of [['ESC OFF', 'esc'], ['esc', 'esc'], ['ES. OFF', 'esc'], ['ESCOFF', 'esc'],
        ['ESC.OFF', 'esc'], ['E.', 'ega'], ['SYS 4', 'sys'], ['KEY 2 #', 'key'], ['REFRESH OFF', 'refresh'],
        ['ES OFF', 'run'], ['ESCAPE', 'esc'], ['**ESC OFF', 'run'], ['. x', 'dir'], ['TIMER 100', 'timer']])
        assert.equal(resolveOSCommand(text).name, name, text);
    for (const text of ['', '   ', '|', ' |ESC OFF']) assert.deepEqual(resolveOSCommand(text), {kind: 'empty'});
    assert.equal(resolveOSCommand('  ESC   OFF').argumentOffset, 8);
});

test('reference ON/OFF argument rule, including swallowed statement text', () => {
    for (const [argument, on] of [['', true], ['ON', true], ['OFF', false], ['off', false], ['O', true], ['OX', true],
        ['OF', false], ['0', true], ['1', false], ['FF', false], ['G', true], ['0x', true], ['0x1', false], ['-0', true],
        ['-1', false], ['\tOFF', true], ['O\t1', false], ['OFF:PRINT 5', false], ['OFF ELSE *ESC ON', false],
        ['"OFF"', true], ['00000000001', false], ['FFFFFFFF', false]])
        assert.deepEqual(parseOnOff(argument), {on}, JSON.stringify(argument));
    assert.equal(parseOnOff('123456789'), null);
});

test('operation 17 is revision 3 with one argument and no result', () => {
    assert.equal(GRAPHICS_OPERATIONS.ESCAPE, 17);
    assert.deepEqual(graphicsOperation(17), {argumentsCount: 1, resultsCount: 0});
    assert.deepEqual([1, 12, 13, 16, 17].map(graphicsOperationRevision), [1, 1, 2, 2, 3]);
    assert.throws(() => graphicsOperation(18), RangeError);
});

test('*ESC compiles to one ordered Escape-state request with the reference value', () => {
    const c = wasm('*ESC OFF\n*ESC ON\n*ES. 1\n*esc\n').c;
    assert.deepEqual(requests(c), [17, 17, 17, 17]);
    const result = wasm('*ESC OFF\n');
    assert.equal(result.metadata.graphicsHostABI, 1);
});

test('star text is literal to the end of the physical line in every statement-start position', () => {
    // The colon, ELSE and the following PRINT are command text, as in the reference.
    assert.deepEqual(requests(wasm('PRINT "a":*ESC OFF:PRINT "b"\n').c), [17]);
    assert.deepEqual(requests(wasm('IF x THEN *ESC OFF ELSE *ESC ON\n').c), [17]);
    assert.deepEqual(requests(wasm('IF x ELSE *ESC ON\n').c), [17]);
    assert.deepEqual(requests(wasm('*ESC OFF "unterminated\n').c), [17]);
    // Outside statement-start mode '*' remains multiplication.
    const product = compileSource('x%=2:y%=x% *3:PRINT y%*2\n', {target: 'native'});
    assert.deepEqual(requests(product.c), []);
});

test('blank and comment star commands are no-ops on every target, without a graphics host', () => {
    for (const target of ['native', 'wasm32-wasi'])
        assert.equal(compileSource('*|comment\n*\nPRINT 1\n', {target, filename: 'c.bas'}).metadata.graphicsHostABI, undefined);
});

test('other commands, hosts and ambiguous forms are refused with exact locations', () => {
    refuses('PRINT 1\n*SYS 4\n', 'unsupported-os-command', 2, 1);
    refuses('x=1: *KEY 2 #\n', 'unsupported-os-command', 1, 6);
    refuses('*ES OFF\n', 'unsupported-os-command', 1, 1); // the reference would RUN "ES OFF"
    refuses('*ESC 123456789\n', 'unsupported-os-command', 1, 1);
    refuses('*ESC OFF\n', 'unsupported-graphics-target', 1, 1, {target: 'native'});
    refuses('*ESC OFF\n', 'unsupported-graphics-target', 1, 1, {target: 'native', numericProfile: 'binary64'});
    // After a continuation marker the tokenizer is not at a statement start.
    assert.throws(() => wasm('PRINT 1:\\\n\\*ESC OFF\n'), CompileError);
    refuses('*ESC OFF \\\n\\x\n', 'unsupported-continuation', 1, 1);
    // A non-start '*' keeps the original multiplication/indirection boundary.
    refuses('REPEAT:UNTIL 1:!x=1\n', 'forbidden-feature', 1);
});

test('native graphics opt-in admits *ESC', () => {
    const result = compileSource('*ESC OFF\n', {target: 'native', allowNativeGraphics: true, filename: 'n.bas'});
    assert.deepEqual(requests(result.c), [17]);
    assert.equal(result.metadata.graphicsTransport, 'native-pipe');
});
