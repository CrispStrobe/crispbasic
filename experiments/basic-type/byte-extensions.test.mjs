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

test('byte division keeps register values and intermediate comparisons in the font', async () => {
    const source = 'value%=67\nIF value%>0 THEN PRINT ;value% DIV 10;",";value% MOD 10\nPRINT ;value% DIV 1;",";value% MOD 1';
    const {program, specialized} = compileGrid(source);
    assert.equal(specialized, undefined);
    assert.match(program, /IF [A-Z]>=80 THEN/);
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
