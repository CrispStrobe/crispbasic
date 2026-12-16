// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import fs, {link, mkdir, mkdtemp, readFile, readdir, readlink, rm, symlink, writeFile} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {buildCompiledC} from '../src/compiler-targets.mjs';

const cli = fileURLToPath(new URL('../bin/crispbasic.mjs', import.meta.url));
const basic = 'PRINT "preserved"\nEND\n';
const c = 'int main(void) { return 0; }\n';
async function workspace(t) {
    const dir = await mkdtemp(join(tmpdir(), 'crispbasic-output-safety-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    return dir;
}
function compile(dir, filename, ...args) {
    const result = spawnSync(process.execPath, [cli, 'compile', filename, ...args, '--json'],
        {cwd: dir, encoding: 'utf8', timeout: 30000});
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout || result.stderr);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.status, 'error');
    assert.match(receipt.error.message, /must not replace.*source file/);
}

test('CLI preserves BASIC sources that collide with native build-directory files', async t => {
    for (const filename of ['program.c', 'program']) {
        const dir = await workspace(t);
        await writeFile(join(dir, filename), basic);
        compile(dir, filename, '--output', 'out', '--build-dir', dir);
        assert.equal(await readFile(join(dir, filename), 'utf8'), basic);
        assert.deepEqual(await readdir(dir), [filename]);
    }
});

test('CLI protects BASIC sources from all firmware companion outputs before writing C', async t => {
    for (const [target, filename, output] of [
        ['uno', 'program.elf', 'program.hex'],
        ['pico', 'program.elf', 'program.uf2'],
        ['pico', 'program.bin', 'program.uf2'],
        ['bk10dx', 'program.ack', 'program.bin'],
        ['amigacpm', 'program.elf', 'program.68k'],
        ['ataritos', 'program.elf', 'program.tos'],
        ['rp2040-sram', 'program.image.json', 'program.elf'],
        ['riscv32', 'program.bin', 'program.elf']
    ]) {
        const dir = await workspace(t);
        await writeFile(join(dir, filename), basic);
        compile(dir, filename, '--target', target, '--output', output, '--cc', join(dir, 'missing-compiler'));
        assert.equal(await readFile(join(dir, filename), 'utf8'), basic);
        assert.deepEqual(await readdir(dir), [filename]);
    }
});

test('CLI protects sources from firmware build scratch files and the CMake build tree', async t => {
    for (const [target, filename, output] of [
        ['uno', 'program.elf', 'out.hex'],
        ['uno', 'program.hex', 'out.hex'],
        ['pico', 'CMakeLists.txt', 'out.uf2'],
        ['pico', 'build/original.bas', 'out.uf2'],
        ['rp2040-sram', 'program.elf', 'out.elf'],
        ['lx386', 'program.elf', 'out.elf']
    ]) {
        const dir = await workspace(t);
        if (filename.includes('/')) await mkdir(join(dir, 'build'));
        await writeFile(join(dir, filename), basic);
        compile(dir, filename, '--target', target, '--output', output, '--build-dir', dir);
        assert.equal(await readFile(join(dir, filename), 'utf8'), basic);
        assert.deepEqual((await readdir(dir)).sort(), [filename.split('/')[0]]);
    }
});

test('C builder refuses firmware companions that would replace its C source', async t => {
    for (const [target, filename, output] of [
        ['uno', 'program.elf', 'program.hex'],
        ['pico', 'program.elf', 'program.uf2'],
        ['pico', 'program.bin', 'program.uf2']
    ]) {
        const dir = await workspace(t), sourcePath = join(dir, filename);
        await writeFile(sourcePath, c);
        await assert.rejects(buildCompiledC({sourcePath, target, output: join(dir, output)}),
            /must not replace.*source file/);
        assert.equal(await readFile(sourcePath, 'utf8'), c);
        assert.deepEqual(await readdir(dir), [filename]);
    }
});

test('source protection resolves directory aliases and hard-linked file aliases', async t => {
    const dir = await workspace(t), sourceDir = join(dir, 'sources'), alias = join(dir, 'alias');
    await mkdir(sourceDir);
    await writeFile(join(sourceDir, 'program.bas'), basic);
    await symlink(sourceDir, alias, 'junction');
    compile(dir, 'sources/program.bas', '--emit-c', '--output', 'alias/program.bas');
    await link(join(sourceDir, 'program.bas'), join(dir, 'linked.c'));
    compile(dir, 'sources/program.bas', '--emit-c', '--output', 'linked.c');
    assert.equal(await readFile(join(sourceDir, 'program.bas'), 'utf8'), basic);
    assert.equal(await readFile(join(dir, 'linked.c'), 'utf8'), basic);
});

test('C builder still builds an existing build-directory program.c without replacing it', async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'program.c'), output = join(dir, 'out');
    await writeFile(sourcePath, c);
    const receipt = await buildCompiledC({sourcePath, output, buildDirectory: dir});
    assert.equal(receipt.validation.status, 'build-only');
    assert.equal(await readFile(sourcePath, 'utf8'), c);
    const run = spawnSync(output, [], {timeout: 5000});
    assert.ifError(run.error);
    assert.equal(run.status, 0);
});

test('compiler refuses aliased final artifacts before changing generated C or invoking tools', async t => {
    const dir = await workspace(t), previous = 'previous output\n';
    await writeFile(join(dir, 'program.bas'), basic);
    await writeFile(join(dir, 'out.c'), previous);
    await link(join(dir, 'out.c'), join(dir, 'out'));
    const result = spawnSync(process.execPath, [cli, 'compile', 'program.bas', '--output', 'out',
        '--cc', join(dir, 'missing-compiler'), '--json'], {cwd: dir, encoding: 'utf8', timeout: 30000});
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout || result.stderr);
    assert.match(JSON.parse(result.stdout).error.message, /Compiler output paths must be distinct/);
    assert.equal(await readFile(join(dir, 'out.c'), 'utf8'), previous);
    assert.equal(await readFile(join(dir, 'out'), 'utf8'), previous);

    const hex = join(dir, 'board.hex'), elf = join(dir, 'board.elf');
    await writeFile(hex, previous);
    await link(hex, elf);
    await assert.rejects(buildCompiledC({sourcePath: join(dir, 'out.c'), target: 'uno', output: hex,
        cc: join(dir, 'missing-compiler')}), /Compiler output paths must be distinct/);
    assert.equal(await readFile(hex, 'utf8'), previous);
    assert.equal(await readFile(elf, 'utf8'), previous);
});

test('native binary publication supports a long output basename', {
    skip: process.platform === 'win32' ? 'POSIX filename length fixture' : false
}, async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'source.c'), output = join(dir, 'a'.repeat(240));
    await writeFile(sourcePath, c);
    const receipt = await buildCompiledC({sourcePath, output});
    const bytes = await readFile(output);
    assert.equal(receipt.artifacts[0].sha256, createHash('sha256').update(bytes).digest('hex'));
    const result = spawnSync(output, [], {timeout: 5000});
    assert.ifError(result.error);
    assert.equal(result.status, 0);
});

test('native binary publication reports its own bytes if another writer replaces the destination', async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'source.c'), output = join(dir, 'out');
    await writeFile(sourcePath, c);
    const replacement = Buffer.from('another writer');
    const rename = fs.rename;
    let published;
    const mock = t.mock.method(fs, 'rename', async (from, to) => {
        if (to === output) published = await readFile(from);
        await rename(from, to);
        if (to === output) await writeFile(to, replacement);
    });
    syncBuiltinESMExports();
    try {
        const receipt = await buildCompiledC({sourcePath, output});
        assert.equal(receipt.artifacts[0].sha256, createHash('sha256').update(published).digest('hex'));
        assert.equal(receipt.artifacts[0].bytes, published.length);
    } finally {
        mock.mock.restore();
        syncBuiltinESMExports();
    }
    assert.deepEqual(await readFile(output), replacement);
    assert.deepEqual((await readdir(dir)).sort(), ['out', 'source.c']);
});

test('Pico leaves the whole previous artifact set when the toolchain omits a companion', {
    skip: process.platform === 'win32' ? 'POSIX toolchain fixture' : false
}, async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'input.c'), output = join(dir, 'pico.uf2');
    const elf = join(dir, 'pico.elf'), binary = join(dir, 'pico.bin');
    const sdk = join(dir, 'sdk'), cmake = join(dir, 'cmake-fixture');
    await mkdir(join(sdk, 'external'), {recursive: true});
    await writeFile(join(sdk, 'external', 'pico_sdk_import.cmake'), '');
    await writeFile(sourcePath, c);
    await writeFile(cmake, `#!${process.execPath}
const fs = require('node:fs');
if (process.argv.includes('--build')) {
    fs.mkdirSync('build', {recursive: true});
    fs.writeFileSync('build/crispbasic_program.uf2', 'new UF2');
    fs.writeFileSync('build/crispbasic_program.elf', 'new ELF');
}
`, {mode: 0o755});
    await writeFile(output, 'prior UF2');
    await writeFile(elf, 'prior ELF');
    await writeFile(binary, 'prior binary');
    await assert.rejects(buildCompiledC({sourcePath, target: 'pico', output, picoSdkPath: sdk, cmake}), {code: 'ENOENT'});
    assert.equal(await readFile(output, 'utf8'), 'prior UF2');
    assert.equal(await readFile(elf, 'utf8'), 'prior ELF');
    assert.equal(await readFile(binary, 'utf8'), 'prior binary');
    assert.ok(!(await readdir(dir)).some(file => file.startsWith('.crispbasic-output-')));
});

async function failingWorkspaceTool(directory) {
    const tool = join(directory, 'tool-fixture');
    await writeFile(tool, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('-S')) process.exit(0);
if (args.includes('--build')) {
    fs.mkdirSync('build', {recursive: true});
    fs.writeFileSync('build/crispbasic_program.uf2', 'incomplete toolchain output');
} else {
    fs.writeFileSync(args[args.indexOf('-o') + 1], 'incomplete toolchain output');
}
process.exitCode = 1;
`, {mode: 0o755});
    return tool;
}

for (const [target, outputName, scratchName] of [
    ['native', 'program', 'program'],
    ['arduino-uno', 'program.hex', 'program.elf'],
    ['lx386', 'program.elf', 'program.elf'],
    ['pico', 'build/crispbasic_program.uf2', 'build/crispbasic_program.uf2']
]) {
    test(`retained ${target} builds isolate scratch files that overlap published artifacts`, {
        skip: process.platform === 'win32' ? 'POSIX toolchain fixture' : false
    }, async t => {
        const dir = await workspace(t), sourcePath = join(dir, 'input.c');
        const buildDirectory = join(dir, 'workspace');
        const output = join(buildDirectory, outputName), original = join(buildDirectory, scratchName);
        const sdk = join(dir, 'sdk'), tool = await failingWorkspaceTool(dir);
        await mkdir(join(buildDirectory, 'build'), {recursive: true});
        await mkdir(join(sdk, 'external'), {recursive: true});
        await writeFile(join(sdk, 'external', 'pico_sdk_import.cmake'), '');
        await writeFile(sourcePath, c);
        await writeFile(original, 'prior artifact');
        await assert.rejects(buildCompiledC({sourcePath, target, output, buildDirectory,
            cc: tool, cmake: tool, picoSdkPath: sdk}), {code: 'build-failed'});
        assert.equal(await readFile(original, 'utf8'), 'prior artifact');
        assert.ok((await readdir(buildDirectory)).some(file => file.startsWith('.crispbasic-')));
    });
}

test('retained native builds publish successfully from a private workspace on a scratch collision', async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'input.c');
    const buildDirectory = join(dir, 'workspace');
    const output = join(buildDirectory, process.platform === 'win32' ? 'program.exe' : 'program');
    await mkdir(buildDirectory);
    await writeFile(sourcePath, c);
    await writeFile(output, 'prior executable');
    const receipt = await buildCompiledC({sourcePath, output, buildDirectory});
    assert.equal(receipt.artifacts[0].path, output);
    assert.ok(receipt.buildDirectory.startsWith(join(buildDirectory, '.crispbasic-build-')));
    assert.equal(await readFile(join(receipt.buildDirectory, 'program.c'), 'utf8'), c);
    const result = spawnSync(output, [], {timeout: 5000});
    assert.ifError(result.error);
    assert.equal(result.status, 0);
});

test('retained native builds isolate a dangling scratch symlink to a new output', {
    skip: process.platform === 'win32' ? 'POSIX toolchain fixture' : false
}, async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'input.c'), output = join(dir, 'new-program');
    const buildDirectory = join(dir, 'workspace'), scratch = join(buildDirectory, 'program');
    await mkdir(buildDirectory);
    await writeFile(sourcePath, c);
    await symlink(output, scratch);
    await assert.rejects(buildCompiledC({sourcePath, output, buildDirectory, cc: await failingWorkspaceTool(dir)}),
        {code: 'build-failed'});
    await assert.rejects(readFile(output), {code: 'ENOENT'});
    assert.equal(await readlink(scratch), output);
});

test('concurrent native builds sharing a retained directory compile their own input', {
    skip: process.platform === 'win32' ? 'POSIX toolchain fixture' : false
}, async t => {
    const dir = await workspace(t), buildDirectory = join(dir, 'workspace'), alias = join(dir, 'alias');
    const firstSource = join(dir, 'first.c'), secondSource = join(dir, 'second.c');
    const firstOutput = join(dir, 'first'), secondOutput = join(dir, 'second');
    await mkdir(buildDirectory);
    await symlink(buildDirectory, alias, 'dir');
    await writeFile(firstSource, 'int main(void) { return 11; }\n');
    await writeFile(secondSource, 'int main(void) { return 22; }\n');

    const server = createServer();
    const connected = once(server, 'connection');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const tool = join(dir, 'waiting-compiler');
    await writeFile(tool, `#!${process.execPath}
const {spawnSync} = require('node:child_process');
const net = require('node:net');
const socket = net.createConnection(${server.address().port}, '127.0.0.1');
socket.on('end', () => {
    const built = spawnSync(process.env.CC || 'gcc', process.argv.slice(2), {stdio: 'inherit'});
    process.exitCode = built.status ?? 1;
});
socket.resume();
`, {mode: 0o755});
    const first = buildCompiledC({sourcePath: firstSource, output: firstOutput, buildDirectory, cc: tool, timeoutMs: 45000});
    const [socket] = await Promise.race([connected, first.then(() => {
        throw new Error('First build completed before it reached the compiler');
    })]);
    let second;
    try {
        const module = new URL('../src/compiler-targets.mjs', import.meta.url).href;
        second = spawnSync(process.execPath, ['--input-type=module', '-e',
            `import {buildCompiledC} from ${JSON.stringify(module)};
             console.log(JSON.stringify(await buildCompiledC(JSON.parse(process.argv[1]))));`,
            JSON.stringify({sourcePath: secondSource, output: secondOutput, buildDirectory: alias})],
        {encoding: 'utf8', timeout: 30000});
    } finally { socket.end(); }
    const firstReceipt = await first;
    assert.ifError(second.error);
    assert.equal(second.status, 0, second.stderr);
    const secondReceipt = JSON.parse(second.stdout);
    assert.equal(spawnSync(firstOutput, [], {timeout: 5000}).status, 11);
    assert.equal(spawnSync(secondOutput, [], {timeout: 5000}).status, 22);
    assert.equal(firstReceipt.buildDirectory, buildDirectory);
    assert.ok(secondReceipt.buildDirectory.startsWith(join(alias, '.crispbasic-build-')));
    assert.equal(await readFile(join(buildDirectory, 'program.c'), 'utf8'), await readFile(firstSource, 'utf8'));
    assert.equal(await readFile(join(secondReceipt.buildDirectory, 'program.c'), 'utf8'),
        await readFile(secondSource, 'utf8'));
    assert.ok(!(await readdir(buildDirectory)).includes('.crispbasic-workspace-lock'));
});

test('a busy retained workspace stays intact when an isolated freestanding build fails', {
    skip: process.platform === 'win32' ? 'POSIX toolchain fixture' : false
}, async t => {
    const dir = await workspace(t), sourcePath = join(dir, 'input.c'), output = join(dir, 'result.elf');
    const buildDirectory = join(dir, 'workspace'), lock = join(buildDirectory, '.crispbasic-workspace-lock');
    await mkdir(buildDirectory);
    await writeFile(lock, 'existing workspace owner');
    await writeFile(join(buildDirectory, 'program.c'), 'other source');
    await writeFile(join(buildDirectory, 'program.elf'), 'other artifact');
    await writeFile(sourcePath, c);
    const plan = {sourcePath, output, buildDirectory, target: 'lx386', cc: await failingWorkspaceTool(dir)};
    await assert.rejects(buildCompiledC(plan), {code: 'build-failed'});
    assert.equal(await readFile(lock, 'utf8'), 'existing workspace owner');
    assert.equal(await readFile(join(buildDirectory, 'program.c'), 'utf8'), 'other source');
    assert.equal(await readFile(join(buildDirectory, 'program.elf'), 'utf8'), 'other artifact');
    await rm(lock);
    await assert.rejects(buildCompiledC(plan), {code: 'build-failed'});
    await assert.rejects(readFile(lock), {code: 'ENOENT'});
});

for (const [mode, target, expected, suffix = '.elf', standalone = false] of [
    ['abort', 'native', 'build-cancelled'],
    ['timeout', 'lx386', 'build-timeout'],
    ['overflow', 'native', 'build-output-limit'],
    ['CLI interrupt', 'native', 'build-cancelled'],
    ['abort', 'cpm8080', 'build-cancelled', '.com'],
    ['abort', 'ataritos', 'build-cancelled', '.tos'],
    ['abort', 'stm32', 'build-cancelled', '.zip'],
    ['timeout', 'stm32', 'build-timeout', '.zip'],
    ['abort', 'stm32', 'build-cancelled', '.zip', true],
    ['timeout', 'stm32', 'build-timeout', '.zip', true]
]) {
    test(`compiler ${mode} stops subprocesses before releasing the ${standalone ? 'standalone SDK ' : ''}${target} workspace`, {
        skip: process.platform === 'win32' ? 'POSIX process-group fixture' : false
    }, async t => {
        const dir = await workspace(t), buildDirectory = join(dir, 'workspace');
        const sourcePath = join(dir, 'input.c'), output = join(dir, 'result' + suffix);
        const marker = join(buildDirectory, 'late-toolchain-write');
        await mkdir(buildDirectory);
        await writeFile(sourcePath, mode === 'CLI interrupt' ? 'END\n' : c);

        const server = createServer(), connected = once(server, 'connection');
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        t.after(() => server.close());
        const worker = `
const {createConnection} = require('node:net');
const {writeFileSync} = require('node:fs');
process.on('SIGTERM', () => {});
const socket = createConnection(${server.address().port}, '127.0.0.1', () => process.send('ready'));
socket.on('data', () => {
    writeFileSync(${JSON.stringify(marker)}, 'subprocess escaped');
    socket.end();
});
`;
        const tool = join(dir, 'driver');
        await writeFile(tool, `#!${process.execPath}
const {spawn} = require('node:child_process');
const worker = spawn(process.execPath, ['-e', ${JSON.stringify(worker)}], {stdio: ['ignore', 'ignore', 'ignore', 'ipc']});
if (${JSON.stringify(mode)} === 'overflow') worker.once('message', () => process.stdout.write('x'.repeat(1048577)));
`, {mode: 0o755});
        const controller = new AbortController();
        let cliProcess, settled;
        if (mode === 'CLI interrupt' || standalone) {
            const sdkScript = fileURLToPath(new URL('../scripts/build-sdk-target.py', import.meta.url));
            const args = standalone ? [sdkScript, sourcePath, '--target', target, '--platformio', tool,
                '--timeout-ms', mode === 'timeout' ? '3500' : '15000', '-o', output] :
                [cli, 'compile', sourcePath, '--json', '--build-dir', buildDirectory, '--cc', tool, '-o', output];
            cliProcess = spawn(standalone ? process.env.PYTHON || 'python3' : process.execPath, args,
                {stdio: ['ignore', 'pipe', 'ignore']});
            let stdout = '';
            cliProcess.stdout.setEncoding('utf8');
            cliProcess.stdout.on('data', chunk => { stdout += chunk; });
            settled = once(cliProcess, 'close').then(([exitCode]) =>
                ({code: stdout ? JSON.parse(stdout).error?.code : undefined, exitCode}));
        } else {
            const build = buildCompiledC({target, sourcePath, output, buildDirectory, cc: tool,
                platformio: tool, timeoutMs: mode === 'timeout' ? 3500 : 15000, signal: controller.signal});
            settled = build.then(() => null, error => error);
        }
        const [socket] = await Promise.race([connected, settled.then(error => {
            throw new Error('Compiler stopped before the subprocess was ready', {cause: error});
        })]);
        const closed = socket.destroyed ? Promise.resolve() : new Promise(resolve => socket.once('close', resolve));
        socket.on('error', () => {});
        if (mode === 'abort') {
            if (standalone) cliProcess.kill('SIGTERM');
            else controller.abort();
        }
        if (mode === 'CLI interrupt') cliProcess.kill('SIGINT');
        const error = await settled;
        // A surviving subprocess would still be able to write to the released workspace.
        if (!socket.destroyed) socket.end('probe');
        await closed;
        assert.equal(error?.code, expected);
        if (cliProcess) assert.equal(error.exitCode, standalone ? 1 : 130);
        await assert.rejects(readFile(marker), {code: 'ENOENT'});
        await assert.rejects(readFile(join(buildDirectory, '.crispbasic-workspace-lock')), {code: 'ENOENT'});
        await assert.rejects(readFile(output), {code: 'ENOENT'});
        if (target === 'stm32') assert.ok(!(await readdir(dir)).some(file => file.startsWith('.crispbasic-sdk-')));
    });
}
