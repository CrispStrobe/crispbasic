#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Build through the actual native CLI on Darwin, retain its complete Mach-O
// artifact, and compare two fresh executions with the pinned WASM reference.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createWasmSession} from '../../index.mjs';
import {verifyNativeCompiledExecutable} from '../../src/compiler-targets.mjs';

assert.equal(process.platform, 'darwin', 'this qualification requires an actual Darwin host');
if (process.env.CRISPBASIC_EXPECTED_ARCH)
    assert.equal(process.arch, process.env.CRISPBASIC_EXPECTED_ARCH, 'the runner must execute the requested host architecture');
const directory = resolve('.build/macos-compiler');
await mkdir(directory, {recursive: true});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const json = (name, value) => writeFile(join(directory, name), JSON.stringify(value, null, 2) + '\n');
function command(executable, args) {
    const result = spawnSync(executable, args, {encoding: 'buffer', timeout: 30000});
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr?.toString());
    assert.equal(result.status, 0, result.stderr?.toString());
    return result;
}
const cc = process.env.CC || 'clang';
await json('provenance.json', {
    schemaVersion: 1,
    commit: command('git', ['rev-parse', 'HEAD']).stdout.toString().trim(),
    platform: process.platform, architecture: process.arch, node: process.version,
    compiler: {executable: cc, version: command(cc, ['--version']).stdout.toString()},
    operatingSystem: command('sw_vers', []).stdout.toString(),
    sdk: command('xcrun', ['--show-sdk-version']).stdout.toString().trim()
});

const source = 'DIM numbers%(1),words$(1)\n' +
    'numbers%()=3,4\nwords$()="a","bc"\nPROCupdate(numbers%(),words$())\n' +
    'PRINT ;DIM(numbers%());",";DIM(numbers%(),1);",";SUM numbers%();":";SUM words$();":";SUMLEN words$()\n' +
    'END\nDEF PROCupdate(values%(),text$())\nvalues%(0)+=5\ntext$(1)+="!"\nENDPROC\n';
const sourcePath = join(directory, 'array-parameters.bas'), binary = join(directory, 'array-parameters');
await writeFile(sourcePath, source);
const built = command(process.execPath, ['bin/crispbasic.mjs', 'compile', sourcePath,
    '--cc', cc, '-o', binary, '--json']);
await writeFile(join(directory, 'build.json'), built.stdout);
await writeFile(join(directory, 'build.stderr'), built.stderr);
assert.equal(built.stderr.length, 0);
const receipt = JSON.parse(built.stdout);
assert.equal(receipt.status, 'built');
assert.equal(receipt.target, 'native');
assert.equal(receipt.validation.status, 'build-only');
assert.ok(receipt.commands.some(item => item.args.includes('-Wl,-dead_strip')),
    'the real native builder must use Darwin section removal');
assert.ok(receipt.commands.every(item => !item.args.includes('-Wl,--gc-sections')));
const executableBytes = await readFile(binary);
const abi = verifyNativeCompiledExecutable(executableBytes);
assert.equal(abi.format, 'mach-o-64');
assert.equal(abi.architecture, process.arch);
assert.equal(abi.fileType, 2);
assert.deepEqual(receipt.artifacts[0].abi, abi, 'the retained image matches its host ABI receipt');
for (const artifact of receipt.artifacts) {
    const bytes = await readFile(artifact.path);
    assert.equal(bytes.length, artifact.bytes);
    assert.equal(digest(bytes), artifact.sha256);
}

const session = createWasmSession({timeoutMs: 10000});
let reference;
try { reference = await session.run(source, {filename: 'array-parameters.bas'}); }
finally { await session.dispose(); }
assert.equal(reference.status, 'completed', JSON.stringify(reference));
const expected = Buffer.from('1,1,12:abc!:4\r\n');
assert.deepEqual(Buffer.from(reference.output), expected, 'the independent reference agrees with the fixed observation');
await writeFile(join(directory, 'reference.stdout'), Buffer.from(reference.output));
await json('reference.json', reference);
const executions = [];
for (let boot = 1; boot <= 2; boot++) {
    const run = command(binary, []);
    await writeFile(join(directory, `execution-${boot}.stdout`), run.stdout);
    await writeFile(join(directory, `execution-${boot}.stderr`), run.stderr);
    assert.deepEqual(run.stdout, expected);
    assert.equal(run.stderr.length, 0);
    executions.push({boot, exitCode: run.status, outputBytes: run.stdout.length,
        outputSha256: digest(run.stdout), stderrBytes: run.stderr.length});
}
assert.deepEqual(await readFile(binary), executableBytes, 'execution preserves the complete artifact');
const qualification = {schemaVersion: 1, status: 'passed', sourceSha256: digest(Buffer.from(source)),
    binaryBytes: executableBytes.length, binarySha256: digest(executableBytes),
    format: 'mach-o-64', architecture: process.arch, abi, reference: 'pinned BBCSDL WASM interpreter', executions};
await json('qualification.json', qualification);
console.log(JSON.stringify(qualification));
