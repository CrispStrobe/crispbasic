// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {link, mkdtemp, readFile, readdir, rm, symlink, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {compileSource} from '../src/compiler/index.mjs';
import {SDK_BOARDS} from '../src/compiler/sdk-platform.mjs';
import {buildCompiledC} from '../src/compiler-targets.mjs';

for (const [target, board] of Object.entries(SDK_BOARDS)) {
    test(`${target}: independent binary64 program and GPIO adapter execute against a C host`, async () => {
        const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-contract-'));
        try {
            const pin = board.outputPins.find(p => p !== 16) ?? board.outputPins[0];
            const source = `PROCpinMode(${pin}, "output")\nPROCdigitalWrite(${pin},1)\nPROCdigitalToggle(${pin})\nPROCdelay(7)\nPRINT 1.25+2.5\nPRINT FNdigitalRead(${pin})\nPRINT FNmillis\nEND\n`;
            const generated = compileSource(source, {target}).c;
            assert.match(generated, /crispbasic_sdk_main/);
            assert.doesNotMatch(generated, /cowgol/);
            const host = `
#undef main
#undef fprintf
#undef fputc
#undef fwrite
#undef exit
#include <setjmp.h>
static jmp_buf finished;
static unsigned long clock_ms;
static int level, status;
void crispbasic_sdk_init(void) { clock_ms=0; }
void crispbasic_sdk_putchar(unsigned char c) { fputc(c,stdout); }
int crispbasic_sdk_getchar(void) { return EOF; }
void crispbasic_sdk_mode(int p,int m,int l) { if(p!=${pin}||m!=1||l!=0) abort(); }
void crispbasic_sdk_write(int p,int l) { if(p!=${pin}) abort(); level=l; }
int crispbasic_sdk_read(int p) { if(p!=${pin}) abort(); return level; }
unsigned long crispbasic_sdk_millis(void) { return clock_ms; }
void crispbasic_sdk_delay(unsigned long n) { clock_ms+=n; }
void crispbasic_sdk_exit(int s) { status=s; longjmp(finished,1); }
int main(void) { if(!setjmp(finished)) crispbasic_sdk_main(); return status; }
`;
            const input = path.join(dir, 'program.c'), executable = path.join(dir, 'program');
            await writeFile(input, generated + host);
            const build = spawnSync(process.env.CC || 'gcc', ['-std=c99', '-Os', input, '-lm', '-o', executable], {encoding: 'utf8', timeout: 20000});
            assert.equal(build.status, 0, build.stderr);
            const run = spawnSync(executable, [], {encoding: 'utf8', timeout: 2000});
            assert.equal(run.status, 0, run.stderr);
            assert.equal(run.stdout, '      3.75\r\n         0\r\n         7\r\n');
        } finally { await rm(dir, {recursive: true, force: true}); }
    });
}

test('SDK project export includes original compiled C, host adapter, exact SDK pin and licence', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-project-'));
    try {
        const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'firmware.zip');
        await writeFile(sourcePath, compileSource('PRINT "SDK"\nEND\n', {target: 'stm32'}).c);
        const receipt = await buildCompiledC({sourcePath, target: 'stm32', output, emitProject: true});
        assert.equal(receipt.status, 'project');
        assert.equal(receipt.validation.status, 'project-only');
        assert.deepEqual(receipt.commands, []);
        const check = spawnSync('python3', ['-c', 'import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))', output], {encoding: 'utf8'});
        assert.equal(check.status, 0, check.stderr);
        const files = JSON.parse(check.stdout);
        assert.equal(files['src/program.c'], await readFile(sourcePath, 'utf8'));
        assert.match(files['platformio.ini'], /ststm32@19\.5\.0/);
        assert.match(files['platformio.ini'], /_printf_float/);
        assert.match(files['include/profile.h'], /case 45: return PC13/);
        assert.ok(files['LICENSE.crispbasic']);
        assert.match(files['src/host.cpp'], /crispbasic_sdk_main/);
    } finally { await rm(dir, {recursive: true, force: true}); }
});

test('micro:bit matrix intrinsics are native to V2 and travel with the SDK project', async () => {
    const source = 'PROCmatrixPlot(4,0,15)\nPROCmatrixClear\nEND\n';
    const generated = compileSource(source, {target: 'microbit-v2'}).c;
    assert.ok(generated);
    assert.match(generated, /#define CB_SDK_MICROBIT_MATRIX 1/);
    assert.match(generated, /cb_matrix_plot\([^;]+\);/);
    assert.match(generated, /crispbasic_microbit_matrix_clear\(\);/);
    assert.throws(() => compileSource(source, {target: 'stm32'}));
    assert.throws(() => compileSource('PROCmatrixPlot(0,0)\n', {target: 'microbit-v2'}));

    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-microbit-matrix-'));
    try {
        const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'firmware.zip');
        await writeFile(sourcePath, generated);
        await buildCompiledC({sourcePath, target: 'microbit-v2', output, emitProject: true});
        const check = spawnSync('python3', ['-m', 'zipfile', '-l', output], {encoding: 'utf8'});
        assert.equal(check.status, 0, check.stderr);
        assert.match(check.stdout, /src[/]microbit-led-matrix[.]cpp/);
    } finally { await rm(dir, {recursive: true, force: true}); }
});

test('SDK missing toolchain is an explicit failure and preserves an existing output', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-failure-'));
    try {
        const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'firmware.zip');
        await writeFile(sourcePath, compileSource('END\n', {target: 'esp32'}).c);
        await writeFile(output, 'prior verified artifact');
        await assert.rejects(buildCompiledC({sourcePath, target: 'esp32', output, platformio: path.join(dir, 'missing-pio')}), error => error.code === 'toolchain-unavailable');
        assert.equal(await readFile(output, 'utf8'), 'prior verified artifact');
        await assert.rejects(buildCompiledC({sourcePath, target: 'esp32', output: sourcePath, emitProject: true}), /\.zip/);
    } finally { await rm(dir, {recursive: true, force: true}); }
});

test('SDK project export publishes long names with a matching ZIP receipt', {
    skip: process.platform === 'win32' ? 'POSIX filename length fixture' : false
}, async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-long-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'a'.repeat(248) + '.zip');
    await writeFile(sourcePath, compileSource('END\n', {target: 'stm32'}).c);
    const receipt = await buildCompiledC({sourcePath, target: 'stm32', output, emitProject: true});
    const bytes = await readFile(output);
    assert.equal(receipt.artifacts[0].sha256, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(receipt.artifacts[0].bytes, bytes.length);
    assert.ok(!(await readdir(dir)).some(name => name.startsWith('.crispbasic-sdk-')));
});

test('SDK project export replaces the selected symlink without changing its target', {
    skip: process.platform === 'win32' ? 'POSIX symlink fixture' : false
}, async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-link-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'export.zip');
    const original = path.join(dir, 'original.zip');
    await writeFile(sourcePath, compileSource('END\n', {target: 'stm32'}).c);
    await writeFile(original, 'retain this file');
    await symlink(original, output);
    const receipt = await buildCompiledC({sourcePath, target: 'stm32', output, emitProject: true});
    assert.equal(receipt.artifacts[0].path, output);
    assert.equal((await readFile(output)).subarray(0, 4).toString('hex'), '504b0304');
    assert.equal(await readFile(original, 'utf8'), 'retain this file');
});

test('SDK output validation protects additional inputs and rejects hard-linked firmware companions', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-collision-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const sourcePath = path.join(dir, 'program.c'), output = path.join(dir, 'out.zip'), elf = path.join(dir, 'out.elf');
    await writeFile(sourcePath, compileSource('END\n', {target: 'stm32'}).c);
    await writeFile(output, 'prior artifact');
    await assert.rejects(buildCompiledC({sourcePath, target: 'stm32', output, emitProject: true,
        additionalInputs: [output]}), /must not overwrite.*SDK input/);
    await link(output, elf);
    await assert.rejects(buildCompiledC({sourcePath, target: 'stm32', output, platformio: path.join(dir, 'missing-pio')}),
        /SDK artifact paths must be distinct/);
    assert.equal(await readFile(output, 'utf8'), 'prior artifact');
    assert.equal(await readFile(elf, 'utf8'), 'prior artifact');
});

test('SDK project-only CLI ignores unused firmware companion paths', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sdk-project-paths-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const filename = path.join(dir, 'out.elf'), output = path.join(dir, 'out.zip');
    const source = 'PRINT "SDK"\nEND\n';
    await writeFile(filename, source);
    const cli = new URL('../bin/crispbasic.mjs', import.meta.url);
    const result = spawnSync(process.execPath, [fileURLToPath(cli), 'compile', filename,
        '--target', 'stm32', '--emit-project', '--output', output, '--json'], {encoding: 'utf8', timeout: 30000});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout || result.stderr);
    assert.equal(JSON.parse(result.stdout).status, 'project');
    assert.equal(await readFile(filename, 'utf8'), source);
});
