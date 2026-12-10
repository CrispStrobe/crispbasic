// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {NMOS6502_OPCODES} from '../src/assembler/bw-board/nmos6502.js';
import {disasm6502} from '../src/assembler/bw-board/w65c02-disasm.js';
import {mixedDebugger} from '../examples/assembler/debugger.mjs';
import {compileSource} from '../src/compiler/index.mjs';
import {buildCompiledC} from '../src/compiler-targets.mjs';
import {runCompiledWasm} from '../src/compiled-wasm.mjs';
import {runCompiledWasmInWorker} from '../src/compiled-wasm-session.mjs';

const assembler = 'nmos6502';
const demo = await readFile(new URL('../examples/assembler/nmos6502/multiply.bas', import.meta.url), 'utf8');
async function build(t, source, target = 'wasm32-wasi', debug = false) {
    const directory = await mkdtemp(join(tmpdir(), 'crispbasic-6502-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const output = join(directory, 'guest.wasm'), sourcePath = join(directory, 'guest.c');
    const {c} = compileSource(source, {target, assembler, debug});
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

test('compiled Brickwright profile emits the 151 documented forms in order', async t => {
    let pc = 0x2000;
    const expected = [], instructions = [];
    for (const op of NMOS6502_OPCODES) {
        const row = disasm6502(a => [op, 0xd4, 0x83][a - pc], pc);
        const bytes = op === 0 ? [0] : row.bytes;
        instructions.push(op === 0 ? 'BRK' : row.text.replaceAll('$', '&'));
        expected.push(...bytes);
        pc += bytes.length;
    }
    const source = ['DIM c% 511', 'P%=c%', '[OPT 2', ...instructions, ']', 'PRINT P%-c%', 'END'].join('\n');
    const bytes = await build(t, source, 'wasm32-brickwright');
    const emitted = [];
    const result = await runCompiledWasm(bytes, {assembler, onAssembly: r => emitted.push(...r.bytes)});
    assert.deepEqual(output(result), [expected.length]);
    assert.deepEqual(emitted, expected);
});

test('offset assembly uses logical branch addresses and reports unstable passes', async t => {
    const bytes = await build(t, `DIM code% 31
INPUT ""shift%
FOR pass%=0 TO 2 STEP 2
P%=&4000+shift%*pass%:O%=code%
[OPT pass%+4
.entry LDX #2
.loop DEX:BNE loop:RTS
]
NEXT
PRINT P%
PRINT O%-code%
PRINT USR(code%) AND &FF00
END`);
    const rows = [];
    const result = await runCompiledWasm(bytes, {assembler, input: '0\n', onAssembly: row => rows.push(row)});
    assert.deepEqual(output(result), [0x4006, 6, 0]);
    const branch = rows.find(r => r.opt === 6 && r.pc === 0x4003);
    assert.equal(branch.dest, 0x2003);
    assert.deepEqual([...branch.bytes], [0xd0, 0xfd]);
    const failure = await runCompiledWasm(bytes, {assembler, input: '1\n'});
    assert.notEqual(failure.exitCode, 0);
    assert.match(Buffer.from(failure.stderr).toString(), /label moved between passes/);
});

test('one debug instance stops in BASIC, enters USR, watches a store and returns', async t => {
    const bytes = await build(t, demo, 'wasm32-wasi', true);
    const commands = ['b 22', 'w 201f', 'c', 's', 'c', 'o', 'v', 'b 22', 'w 201f', 'c'];
    const transcript = [];
    const hooks = mixedDebugger({read: () => commands.shift(), write: line => transcript.push(line)});
    const result = await runCompiledWasm(bytes, hooks);
    assert.deepEqual(output(result), [42, 70, 0, 54, 90, 0]);
    assert.equal(commands.length, 0);
    const log = transcript.join('\n');
    assert.match(log, /BASIC 22 [^\n]*\n6502 &2000 LDA .*line 8/);
    assert.match(log, /6502 &200C STA .*line 17.*&201F=2A\nBASIC 23 /);
    assert.match(log, /X%/);
});
