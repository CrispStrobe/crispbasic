#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Bounded Linux GUI qualification of unchanged SDLIDE using public SDL events.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!['--runtime-pack', '--output', '--sdl-include', '--cc'].includes(key) || !process.argv[index + 1]) {
        throw new Error('Usage: node scripts/verify-ide-linux.mjs --runtime-pack DIRECTORY [--output NEW_DIRECTORY] [--sdl-include SDL2_INCLUDE] [--cc CC]');
    }
    options[key.slice(2)] = process.argv[index + 1];
}
assert.equal(process.platform, 'linux', 'This verifier uses Linux LD_PRELOAD and /proc; other hosts require their own interaction evidence');
assert.ok(options['runtime-pack'], '--runtime-pack is required');
const pack = resolve(options['runtime-pack']);
const output = options.output ? resolve(options.output) : await mkdtemp(join(tmpdir(), 'crispbasic ide interaction '));
if (options.output) await mkdir(output);
const digest = value => createHash('sha256').update(value).digest('hex');
const delay = milliseconds => new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds));
const report = {schemaVersion: 1, format: 'crispbasic-linux-sdlide-interaction', status: 'running',
    runtimePack: pack, output, scope: 'Original SDLIDE open/edit/save/run/return/quit and independent saved-file reopen/run; Linux only', checks: []};
report.verifier = {sha256: digest(await readFile(fileURLToPath(import.meta.url))), node: process.version,
    platform: process.platform, architecture: process.arch};
const children = [];

async function available(path) { try { return await readFile(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } }
async function waitFor(name, predicate, timeout = 10000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
        if (await predicate()) { report.checks.push(name); return; }
        await delay(50);
    }
    throw new Error('Timed out waiting for ' + name);
}
function launch(args, env, stem) {
    // A separate group lets failure cleanup stop this verifier's own parent,
    // shell and generated BASIC child, including asynchronous upstream Run.
    const child = spawn(process.execPath, [join(root, 'scripts/run-sdl-native.mjs'), ...args], {cwd: join(output, 'caller directory'), env, detached: true});
    const stdout = [], stderr = [];
    child.stdout.on('data', chunk => stdout.push(chunk));
    child.stderr.on('data', chunk => stderr.push(chunk));
    const completion = new Promise((resolveExit, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolveExit({code, signal}));
    });
    const result = {child, completion, async save() {
        await writeFile(join(output, stem + '.stdout'), Buffer.concat(stdout));
        await writeFile(join(output, stem + '.stderr'), Buffer.concat(stderr));
        return {stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr)};
    }};
    children.push(result);
    return result;
}
try {
    const receiptBytes = await readFile(join(pack, 'runtime.json'));
    const receipt = JSON.parse(receiptBytes);
    assert.equal(receipt.target, 'linux-x64');
    assert.equal(receipt.ideResources?.entryPoint, 'examples/tools/SDLIDE.bbc');
    for (const entry of receipt.files) {
        const bytes = await readFile(join(pack, entry.path));
        assert.equal(bytes.length, entry.bytes, entry.path);
        assert.equal(digest(bytes), entry.sha256, entry.path);
    }
    const ide = join(pack, receipt.ideResources.entryPoint);
    const lock = JSON.parse(await readFile(join(root, 'ide/upstream.lock.json'), 'utf8'));
    const locked = lock.bbcSDL.files.find(entry => entry.name === 'SDLIDE');
    const ideBytes = await readFile(ide);
    assert.equal(digest(ideBytes), locked.sha256);
    assert.equal(ideBytes.length, locked.bytes);
    report.original = {path: locked.path, upstreamCommit: lock.bbcSDL.commit, bytes: ideBytes.length, sha256: digest(ideBytes)};
    report.runtime = {target: receipt.target, receiptSha256: digest(receiptBytes), binarySha256: digest(await readFile(join(pack, 'bbcsdl')))};
    report.checks.push('staged runtime receipt and original SDLIDE bytes verified');
    for (const name of ['caller directory', 'document directory', 'isolated user data', 'captures']) await mkdir(join(output, name));
    const filename = join(output, 'document directory', 'program with spaces.bas');
    const source = 'f% = OPENOUT("ide-run-marker.bin")\nBPUT#f%,81\nCLOSE#f%\nPRINT "IDE_CHILD_OK"\nQUIT 0\n';
    // Pinned SDLIDE FNformat gives unnumbered records a six-column label
    // margin. FNsave writes CRLF, including the blank final Return record.
    // Assert these exact authored expected bytes, never trim the saved file.
    const expectedSaved = Buffer.from(source.trimEnd().split('\n').map(line => '      ' + line + '\r\n').join('') + '\r\n');
    const original = 'REM BEFORE_EDIT\nPRINT "ORIGINAL_SHOULD_BE_REPLACED"\nQUIT 99\n';
    await writeFile(filename, original);
    await writeFile(join(output, 'original-input.bas'), original);
    await writeFile(join(output, 'typed-input.bas'), source);
    await writeFile(join(output, 'expected-saved.bas'), expectedSaved);
    const commands = join(output, 'events.txt'), log = join(output, 'events.log');
    const childLog = join(output, 'child-exit.log');
    await writeFile(commands, '');
    const helper = join(output, 'ide-event-driver.so');
    const compileArgs = ['-std=c11', '-O2', '-Wall', '-Wextra', '-Werror', '-fPIC', '-shared',
        join(root, 'tests/fixtures/ide-event-driver.c'), '-I', options['sdl-include'] || '/usr/include/SDL2', '-ldl', '-o', helper];
    const compiler = spawnSync(options.cc || 'cc', compileArgs, {encoding: 'utf8'});
    await writeFile(join(output, 'helper-build.stdout'), compiler.stdout || '');
    await writeFile(join(output, 'helper-build.stderr'), compiler.stderr || '');
    assert.ifError(compiler.error);
    assert.equal(compiler.status, 0, compiler.stderr);
    report.helper = {sourceSha256: digest(await readFile(join(root, 'tests/fixtures/ide-event-driver.c'))), binarySha256: digest(await readFile(helper)), compiler: options.cc || 'cc', arguments: compileArgs};
    const baseEnv = {...process.env, CRISP_BASIC_SDL_RUNTIME_PACK: pack, CRISP_BASIC_TARGET: 'linux-x64',
        SDL_VIDEODRIVER: 'offscreen', SDL_RENDER_DRIVER: 'software', SDL_AUDIODRIVER: 'dummy', CRISP_BASIC_VDU_STDOUT: '1',
        XDG_DATA_HOME: join(output, 'isolated user data')};
    for (const key of Object.keys(baseEnv)) {
        if (key === 'LD_PRELOAD' || key === 'CRISP_BASIC_SDL_RUNNER' || key.startsWith('CRISP_IDE_TEST_')) delete baseEnv[key];
    }
    const env = {...baseEnv, LD_PRELOAD: helper, CRISP_IDE_TEST_ORIGINAL: ide, CRISP_IDE_TEST_DOCUMENT: filename,
        CRISP_IDE_TEST_COMMANDS: commands, CRISP_IDE_TEST_LOG: log, CRISP_IDE_TEST_CAPTURES: join(output, 'captures'),
        CRISP_IDE_TEST_CHILD: join(output, 'isolated user data', 'tmp', basename(filename) + '.tmp'), CRISP_IDE_TEST_CHILD_LOG: childLog};
    const first = launch([ide, filename], env, 'interaction');
    const events = async () => (await available(log))?.toString('utf8') || '';
    const send = async line => appendFile(commands, line + '\n');
    await waitFor('original SDLIDE opens the filename containing spaces and renders', async () => (await events()).includes('\tREADY\t'));
    await send('CAPTURE opened');
    await waitFor('open screenshot captured', async () => (await events()).includes('\tCAPTURED\topened'));
    await send('KEY CTRL_A');
    for (const line of source.trimEnd().split('\n')) {
        const bytes = Buffer.from(line);
        for (let offset = 0; offset < bytes.length; offset += 31) await send('TEXT ' + bytes.subarray(offset, offset + 31).toString('hex'));
        await send('KEY RETURN');
    }
    await send('KEY CTRL_S');
    await waitFor('Ctrl+S saves changed source through the original editor', async () => {
        const bytes = await available(filename);
        return bytes && bytes.equals(expectedSaved);
    }, 20000);
    const saved = await readFile(filename);
    await writeFile(join(output, 'saved-input.bas'), saved);
    report.saved = {bytes: saved.length, sha256: digest(saved)};
    await send('CAPTURE saved');
    await waitFor('saved source screenshot captured', async () => (await events()).includes('\tCAPTURED\tsaved'));
    await send('KEY F9');
    const marker = join(dirname(filename), 'ide-run-marker.bin');
    await waitFor('F9 runs the edited program and writes its exact marker', async () => {
        const bytes = await available(marker);
        return bytes && bytes.equals(Buffer.from([81]));
    });
    await waitFor('child prints the independent completion marker', async () => (await first.save()).stdout.includes(Buffer.from('IDE_CHILD_OK\r\n')));
    await waitFor('generated child exits normally with status zero', async () => {
        const bytes = await available(childLog);
        return bytes && /\tEXIT\t0\n/.test(bytes.toString('utf8'));
    });
    const childRecords = (await readFile(childLog, 'utf8')).trim().split('\n').map(line => line.split('\t'));
    assert.equal(childRecords.length, 1);
    assert.equal(childRecords[0][2], 'EXIT');
    assert.equal(childRecords[0][3], '0');
    report.childExit = {pid: Number(childRecords[0][1]), code: 0, mechanism: 'test-only passive GNU on_exit observer for the exact generated child path'};
    assert.equal(first.child.exitCode, null, 'The parent IDE must remain alive after the child exits');
    await send('CAPTURE returned');
    await waitFor('editor is responsive and renders after child execution', async () => (await events()).includes('\tCAPTURED\treturned'));
    await send('QUIT');
    await waitFor('original SDL_QUIT handler exits the parent', () => first.child.exitCode !== null);
    const firstExit = await first.completion;
    assert.deepEqual(firstExit, {code: 0, signal: null});
    const firstBytes = await first.save();
    assert.equal(firstBytes.stderr.length, 0, firstBytes.stderr.toString());
    const ini = join(output, 'isolated user data', 'BBCBasic', 'sdlide.ini');
    const iniBytes = await readFile(ini);
    assert.match(iniBytes.toString('utf8'), /windowwidth/);
    report.checks.push('original exit handler writes its preference file');
    report.firstExit = firstExit;
    await writeFile(join(output, 'preferences.ini'), iniBytes);
    await rm(marker);
    const second = launch([ide, '-r', '-a', filename], baseEnv, 'reopen');
    await waitFor('second invocation reopens the saved file and runs it', async () => {
        const bytes = await available(marker);
        return bytes && bytes.equals(Buffer.from([81]));
    });
    await waitFor('second original -r -a invocation exits cleanly', () => second.child.exitCode !== null);
    report.secondExit = await second.completion;
    assert.deepEqual(report.secondExit, {code: 0, signal: null});
    const secondBytes = await second.save();
    assert.equal(secondBytes.stderr.length, 0, secondBytes.stderr.toString());
    assert.ok(secondBytes.stdout.includes(Buffer.from('IDE_CHILD_OK\r\n')));
    assert.deepEqual(await readFile(filename), saved);
    assert.deepEqual(await readFile(ide), ideBytes);
    const journal = await events();
    assert.ok(!journal.includes('\tERROR\t'), journal);
    assert.equal(new Set(journal.trim().split('\n').map(line => line.split('\t')[1])).size, 1,
        'Only the parent SDLIDE process may consume injected events');
    assert.notEqual(Number(journal.trim().split('\n')[0].split('\t')[1]), report.childExit.pid);
    report.eventLogSha256 = digest(Buffer.from(journal));
    report.status = 'passed';
} catch (error) {
    report.status = 'failed';
    report.error = {message: error.message, stack: error.stack};
    process.exitCode = 1;
} finally {
    for (const result of children) {
        if (result.child.exitCode === null) {
            try { process.kill(-result.child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
            await Promise.race([result.completion, delay(1000)]);
            if (result.child.exitCode === null) {
                try { process.kill(-result.child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
            }
        }
        await result.save();
    }
    await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({status: report.status, output, checks: report.checks, error: report.error?.message}, null, 2));
}
