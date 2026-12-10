// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileSource} from '../src/compiler/index.mjs';
import {buildCompiledC} from '../src/compiler-targets.mjs';
import {runCompiledWasm} from '../src/compiled-wasm.mjs';
import {runCompiledWasmInWorker} from '../src/compiled-wasm-session.mjs';

const assembler = 'nmos6502';
const demo = await readFile(new URL('../examples/assembler/nmos6502/multiply.bas', import.meta.url), 'utf8');
async function build(t, source, target = 'wasm32-wasi') {
    const directory = await mkdtemp(join(tmpdir(), 'crispbasic-6502-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const output = join(directory, 'guest.wasm'), sourcePath = join(directory, 'guest.c');
    const {c} = compileSource(source, {target, assembler});
    await writeFile(sourcePath, c);
    await buildCompiledC({sourcePath, output, target});
    return readFile(output);
}
function output(result) {
    assert.equal(result.exitCode, 0, Buffer.from(result.stderr).toString());
    assert.equal(result.stderr.length, 0);
    return result.text.trim().split(/\s+/).map(Number);
}

test('compiled guest reassembles 253 pairs in WASI with ordinary standard input', async t => {
    const bytes = await build(t, demo.replace('base%=7', 'INPUT ""base%'));
    const module = await WebAssembly.compile(bytes);
    await assert.rejects(runCompiledWasm(bytes), {code: 'missing-assembler'});
    for (let base = 1; base <= 253; ++base) {
        const expected = [base, base + 2].flatMap(n => [6 * n & 255, 10 * n & 255, 0]);
        const operands = [], writes = [];
        const result = await runCompiledWasm(module, {assembler, input: base + '\n',
            onAssembly: row => {
                if (row.pc === 0x2007 && row.opt === 2) operands.push(...row.bytes);
            },
            onGuestCall: row => writes.push(row.memory[0x201f])
        });
        assert.deepEqual(operands, [0x69, base, 0x69, base + 2]);
        assert.deepEqual(writes, expected);
        assert.deepEqual(output(result), expected);
    }
    assert.deepEqual(output(await runCompiledWasmInWorker(bytes, {assembler, input: '7\n'})),
        [42, 70, 0, 54, 90, 0]);
});

test('second block, self-modification, signed return, BASIC memory and procedure macros', async t => {
    const source = `DIM code% 15,buf% 15
P%=code%
PROCmake(42)
PRINT USR(code%) AND 255
code%?1=128
PRINT USR(code%)<0
!buf%=&12345678
PRINT buf%?2
$buf%="Hi"
PRINT LEN($buf%)
PRINT buf%?2
P%=buf%
[OPT 2:EQUB 11:EQUW &1234:EQUD 1:EQUS "A:B"]
PRINT buf%?2
PRINT buf%?8
END
DEF PROCmake(n%)
[OPT 2:LDA #n%:RTS]
ENDPROC`;
    const bytes = await build(t, source);
    const trace = [];
    const result = await runCompiledWasm(bytes, {assembler, onGuestStep: row => trace.push(row)});
    assert.deepEqual(output(result), [42, -1, 52, 2, 13, 18, 58]);
    assert.equal(trace[0].source.line, 18);
    assert.equal(trace[2].source, null);
});
