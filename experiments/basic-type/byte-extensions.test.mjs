// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createNativeSession} from '../../src/native-session.mjs';
import {compileGrid, createRunner} from './runner.mjs';

const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const run = createRunner(font, {vdu: true});

async function checkOutput(source, expected) {
    const result = run(source);
    assert.equal(Buffer.from(result).toString('ascii'), expected);
    if (!process.env.CRISP_FONT_NATIVE) return;
    const session = createNativeSession();
    try {
        const native = await session.run(source);
        assert.equal(native.status, 'completed');
        assert.equal(native.exitCode, 0);
        assert.deepEqual(result, native.output);
    } finally {
        await session.dispose();
    }
}

test('byte division uses direct arithmetic instructions inside branches', async () => {
    const source = 'value%=67\nIF value%>0 THEN PRINT ;value% DIV 10;",";value% MOD 10\nPRINT ;value% DIV 1;",";value% MOD 1';
    const {program, specialized} = compileGrid(source);
    assert.equal(specialized, undefined);
    assert.match(program, /DIV 10/);
    assert.match(program, /MOD 10/);
    assert.equal(program.split('IF ').length, 2);
    await checkOutput(source, '6,7\r\n67,0\r\n');
});

test('scoped boolean fields run arithmetic in the font and use BASIC signed output', async () => {
    const source = `PROCflags(TRUE,FALSE)
END
DEF PROCflags(a%,b%)
LOCAL @%
@%=3
PRINT a% EOR b%;TAB(6);
PRINT NOT (a% OR b%)
ENDPROC`;
    const {program, specialized} = compileGrid(source);
    assert.equal(specialized, undefined);
    assert.match(program, /[A-Z]\*[A-Z]/);
    assert.match(program, /IF [A-Z]<>0 THEN/);
    await checkOutput(source, ' -1     0\r\n');
});

test('division and remainder accept live divisors and nested expressions', async () => {
    const source = `A=255
B=7
PRINT ;A DIV B;",";A MOD B
PRINT ;(A MOD B+15) DIV (B-1)
FOR I=1 TO 5
PRINT ;A DIV I;",";A MOD I
NEXT I`;
    await checkOutput(source, '36,3\r\n3\r\n255,0\r\n127,1\r\n85,0\r\n63,3\r\n51,0\r\n');
});

test('live division instructions survive a batch boundary and loop rewind', async () => {
    await checkOutput('A=255\nFOR I=1 TO 40\nB=A DIV I\nC=A MOD I\nNEXT I\nPRINT ;B;",";C', '6,15\r\n');
});
