// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {formatFields, printItems} from './print.mjs';

const refuse = (_node, message) => { throw new Error(message); };
const format = (source, formatNumber) => formatFields(parseCompilerSource(source).main, refuse, formatNumber);
function row(statement) {
    const {values, hold} = printItems(statement, refuse);
    return {
        fields: values.map(({value, field}) => [value.value ?? value.name, field]),
        hold
    };
}

test('PRINT commas align known compact values and text to the field boundary', () => {
    assert.deepEqual(format('PRINT ;2,3\nPRINT "ABCDEFGHIJ", "Z"\nPRINT "x",,').map(row), [
        {fields: [['2', false], [' '.repeat(9), false], ['3', true]], hold: false},
        {fields: [['ABCDEFGHIJ', false], ['Z', false]], hold: false},
        {fields: [['x', false], [' '.repeat(9), false]], hold: false}
    ]);
});

test('SPC and one-argument TAB keep known columns across adjacent PRINT statements', () => {
    const statements = format('PRINT "ABC";\nPRINT TAB(6);SPC(2);"X";\nPRINT TAB(2);"Y"\nPRINT "Z";SPC(-3);');
    assert.deepEqual(statements.map(row), [
        {fields: [['ABC', false]], hold: true},
        {fields: [['   ', false], ['  ', false], ['X', false]], hold: true},
        {fields: [], hold: false},
        {fields: [['  ', false], ['Y', false]], hold: false},
        {fields: [['Z', false]], hold: true}
    ]);
});

test('literal @% changes field width without moving the logical PRINT cursor', () => {
    const statements = format('PRINT "ABC";\n@%=&905\nPRINT ,4,32,"X",5\n@%=0\nPRINT 4,32,"X",5');
    assert.deepEqual(statements.map(row), [
        {fields: [['ABC', false]], hold: true},
        {fields: [['  ', false], ['    ', false], ['4', false], ['   ', false], ['32', false],
            ['X', false], ['    ', false], ['    ', false], ['5', false]], hold: false},
        {fields: [['4', false], ['32', false], ['X', false], ['5', false]], hold: false}
    ]);
    assert.throws(() => format('@%=5\nPRINT value'), /require known numeric values/);
    assert.throws(() => format('IF 1 THEN\n@%=5\nENDIF'), /unconditional/);
});

test('formatting retains runtime numeric operands and allows supplied literal precision', () => {
    const [loop] = format('FOR I=1 TO 3\nPRINT "x",I\nNEXT');
    assert.deepEqual(row(loop.body[0]), {
        fields: [['x', false], [' '.repeat(9), false], ['I', true]], hold: false
    });
    assert.throws(() => format('PRINT ;value;\nPRINT TAB(6)'), /known PRINT column/);
    const [statement] = format('@%=&2050A\nPRINT 1.25', (literal, word) => {
        assert.equal(word, 0x2050A);
        assert.equal(literal.value, '1.25');
        return '1.25000';
    });
    assert.deepEqual(row(statement), {fields: [['   1.25000', false]], hold: false});
});

test('held fields retain column alignment through an inner loop', () => {
    const [outer] = format('FOR I=1 TO 2\nFOR J=1 TO 2\nPRINT J,;\nNEXT\nPRINT\nNEXT');
    assert.deepEqual(row(outer.body[0].body[0]), {fields: [['J', true]], hold: true});
    assert.throws(() => format('FOR I=1 TO 2\nPRINT 2,;"x";\nNEXT'), /known or aligned/);
});
