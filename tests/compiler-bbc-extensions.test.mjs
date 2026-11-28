// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {CompileError, compileSource} from '../src/compiler/index.mjs';
import {runCompileCli} from '../src/compile-cli.mjs';

async function compileAndRun(t, basicSource, extraFlags = []) {
    const {c} = compileSource(basicSource, {filename: 'ext.bas'});
    const dir = await mkdtemp(join(tmpdir(), 'crispbasic-ext-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const exe = join(dir, 'prog');
    execFileSync(
        'gcc',
        ['-std=c99', '-Wall', '-Wextra', '-Wno-unused-function', '-Werror', ...extraFlags, '-x', 'c', '-', '-lm', '-o', exe],
        {input: c}
    );
    return execFileSync(exe);
}

test('compiler clean-room boundary excludes detokenize.mjs and refuses tokenized .bbc binaries', async t => {
    const compilerIndex = await readFile(new URL('../src/compiler/index.mjs', import.meta.url), 'utf8');
    const sourceModule = await readFile(new URL('../src/source.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(compilerIndex, /detokenize/);
    assert.doesNotMatch(sourceModule, /detokenize/);

    const dir = await mkdtemp(join(tmpdir(), 'crispbasic-bbc-refusal-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const bbcFile = join(dir, 'prog.bbc');
    await writeFile(bbcFile, Uint8Array.from([10, 10, 0, 0xf1, 0x20, 0x22, 0x48, 0x49, 0x22, 0x0d, 0x00]));
    let errText = '';
    const prevExit = process.exitCode;
    const res = await runCompileCli([bbcFile, '--emit-c', '-o', join(dir, 'prog.c')], {
        writeOut: () => {},
        writeError: (s) => {
            errText += s;
        }
    });
    process.exitCode = prevExit;
    assert.equal(res, null);
    assert.match(errText, /tokenized \.bbc binaries/);
});

test('programs without READ/RESTORE emit zero DATA runtime tables or state', () => {
    const {c} = compileSource('PRINT 1+2\nEND\n', {target: 'arduino-uno'});
    assert.doesNotMatch(c, /cb_data_items/);
    assert.doesNotMatch(c, /cb_data_pos/);
    assert.doesNotMatch(c, /cb_line_data/);
});

test('compiler enforces paired \\ line continuations and rejects unpaired \\', async t => {
    const buf = await compileAndRun(
        t,
        `x% = 10 \\
\\ + 20
IF x% = 30 PRINT ;x%
END
`
    );
    assert.equal(buf.toString('latin1'), '30\r\n');
    assert.throws(() => compileSource('x% = 10 \\\n+ 20\nEND\n'), CompileError);
    assert.throws(() => compileSource('x% = 10\n\\ + 20\nEND\n'), CompileError);
    assert.throws(() => compileSource('x% = 10 \\\n'), CompileError);
});

test('compiler supports @% formatting on native/pico and refuses @% on arduino-uno', async t => {
    assert.throws(
        () => compileSource('@% = &20208\nPRINT 1.5\nEND\n', {target: 'arduino-uno'}),
        (err) => err instanceof CompileError && err.code === 'target-capability'
    );
    assert.doesNotThrow(() => compileSource('@% = &20208\nPRINT 1.5\nEND\n', {target: 'pico'}));
    const buf = await compileAndRun(
        t,
        `@% = &00020206
PRINT 1.5; "|"; STR$(1.5)
@% = &01020206
PRINT STR$(1.5)
END
`
    );
    assert.equal(buf.toString('latin1'), '  1.50|1.5\r\n1.50\r\n');
});

test('compiler supports WIDTH wrapping, COUNT/WIDTH queries, and non-wrapping raw VDU bytes', async t => {
    const buf = await compileAndRun(
        t,
        `WIDTH 5
PRINT "12345678";
PRINT ;COUNT;",";WIDTH
WIDTH 0
MODE 7
CLS
MOVE 10, 20
DRAW BY 5, -5
VDU 65, 66;
END
`
    );
    assert.deepEqual(
        [...buf],
        [
            ...Buffer.from('12345\r\n6783,\r\n5\r\n', 'latin1'),
            22, 7,
            12,
            25, 4, 10, 0, 20, 0,
            25, 1, 5, 0, 251, 255,
            65, 66, 0
        ]
    );
});

test('compiler supports & byte variables, strict SWAP, whole-array SWAP, and 1/2/3-arg slice assignment', async t => {
    const buf = await compileAndRun(
        t,
        `a& = -1 : b& = 257
SWAP a&, b&
DIM x%(1), y%(1)
x%(0) = 11 : y%(0) = 99
SWAP x%(), y%()
s$ = "abcdef"
LEFT$(s$) = "123456"
RIGHT$(s$) = "Z"
MID$(s$, 0, 2) = "!!"
MID$(s$, 2, 2) = "XY"
PRINT ;a&;",";b&;",";x%(0);",";y%(0);",";s$
END
`
    );
    assert.equal(buf.toString('latin1'), '1,255,99,11,1XY45Z\r\n');
});

test('compiler supports DATA expressions, unquoted spaces, RESTORE line/+offset, and LOCAL DATA', async t => {
    const buf = await compileAndRun(
        t,
        `10 k% = 7
20 READ a$, b$, n%, m%
30 PROCsub
40 READ tail$
50 RESTORE +4
60 READ rel%
70 DATA 42, hello world, k% * 6, -3
80 DATA "after-local"
90 DATA 888
100 PRINT ;a$;"|";b$;"|";n%;"|";m%;"|";tail$;"|";rel%
110 END
120 DEF PROCsub
130 LOCAL x%
140 LOCAL DATA
150 RESTORE 90
160 READ x%
170 PRINT ;x%;
180 RESTORE DATA
190 ENDPROC
`
    );
    assert.equal(buf.toString('latin1'), '88842|hello world|42|-3|after-local|888\r\n');
    assert.throws(() => compileSource('PRINT 1 : DATA 2\nEND\n'), CompileError);
});

test('compiler supports binary PRINT#/INPUT#, BPUT# semicolon, and GET$# on native only', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'crispbasic-fileio-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const dataPath = join(dir, 'record.dat');
    const textPath = join(dir, 'lines.txt');
    const buf = await compileAndRun(
        t,
        `f% = OPENOUT("${dataPath}")
PRINT#f%, "hello", 123, -1.5
BPUT#f%, 65
PTR#f% = 0
INPUT#f%, s$, n%, r
b% = BGET#f%
e% = EXT#f%
p% = PTR#f%
CLOSE#f%
t% = OPENOUT("${textPath}")
BPUT#t%, "ab";
BPUT#t%, "cd"
BPUT#t%, "ef";
PTR#t% = 0
l1$ = GET$#t%
l2$ = GET$#t%
eof% = EOF#t%
CLOSE#t%
PRINT ;s$;":";n%;":";r;":";b%;":";e%;":";p%;":";l1$;":";l2$;":";eof%
END
`
    );
    assert.equal(buf.toString('latin1'), 'hello:123:-1.5:65:17:17:abcd:ef:-1\r\n');
    assert.throws(() => compileSource('f% = OPENIN("x")\nEND\n', {target: 'pico'}), /native target/);
    assert.throws(() => compileSource('PRINT GET$#1\nEND\n', {target: 'arduino-uno'}), /native target/);
});
