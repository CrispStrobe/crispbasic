#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Execute real Windows PE artifacts produced by the native compile CLI. The
// pinned WASM interpreter is an independent oracle, never the artifact under test.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {release} from 'node:os';
import {createWasmSession} from '../../index.mjs';
import {verifyWindowsCompiledExecutable} from '../../src/compiler-targets.mjs';
import {compilerWindowsCases as fixtures} from '../../tests/fixtures/compiler-windows-cases.mjs';

assert.equal(process.platform, 'win32', 'this qualification requires an actual Windows host');
assert.ok(['x64', 'arm64'].includes(process.arch), 'this qualification requires native x64 or ARM64 Node');
const architecture = process.arch;
const directory = resolve('.build/windows-compiler');
await mkdir(directory, {recursive: true});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const json = (name, value) => writeFile(join(directory, name), JSON.stringify(value, null, 2) + '\n');
function command(executable, args, {input, expectedStatus = 0} = {}) {
    const result = spawnSync(executable, args, {encoding: 'buffer', input, timeout: 30000});
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr?.toString());
    assert.equal(result.status, expectedStatus, result.stderr?.toString());
    return result;
}
const cc = process.env.CC || 'gcc';
const triplet = command(cc, ['-dumpmachine']).stdout.toString().trim();
assert.match(triplet, architecture === 'arm64' ? /^aarch64-.*(?:mingw32|windows-gnu)$/ : /^x86_64-.*(?:mingw32|windows-gnu)$/,
    'the C99 compiler must target the actual native Windows host architecture');
await json('provenance.json', {
    schemaVersion: 1,
    commit: command('git', ['rev-parse', 'HEAD']).stdout.toString().trim(),
    platform: process.platform, architecture: process.arch, node: process.version,
    operatingSystem: release(), compiler: {executable: cc, triplet,
        version: command(cc, ['--version']).stdout.toString()}
});


const session = createWasmSession({timeoutMs: 10000});
const records = [];
try {
    for (const fixture of fixtures) {
        const sourcePath = join(directory, `${fixture.name}.bas`), binary = join(directory, `${fixture.name}.exe`);
        await writeFile(sourcePath, fixture.source);
        const built = command(process.execPath, ['bin/crispbasic.mjs', 'compile', sourcePath, '--cc', cc,
            '--numeric-profile', fixture.numericProfile || 'binary64',
            ...(fixture.defaultOutput ? [] : ['-o', binary]), '--json']);
        await writeFile(join(directory, `${fixture.name}.build.json`), built.stdout);
        await writeFile(join(directory, `${fixture.name}.build.stderr`), built.stderr);
        assert.equal(built.stderr.length, 0);
        const receipt = JSON.parse(built.stdout);
        assert.equal(receipt.status, 'built'); assert.equal(receipt.target, 'native');
        assert.equal(receipt.validation.status, 'build-only');
        assert.equal(receipt.artifacts[0].path, binary, 'default and explicit names retain the correct .exe output');
        assert.ok(receipt.commands.some(item => item.args.at(-1) === 'program.exe'));
        const executableBytes = await readFile(binary);
        const abi = verifyWindowsCompiledExecutable(executableBytes, architecture);
        assert.deepEqual(receipt.artifacts[0].abi, abi);
        for (const artifact of receipt.artifacts) {
            const bytes = await readFile(artifact.path);
            assert.equal(bytes.length, artifact.bytes); assert.equal(digest(bytes), artifact.sha256);
        }
        const reference = await session.run(fixture.source, {filename: `${fixture.name}.bas`, input: fixture.input});
        assert.equal(reference.status, fixture.errorLine ? 'error' : 'completed', JSON.stringify(reference));
        if (fixture.errorLine) assert.equal(reference.error.line, fixture.errorLine);
        assert.deepEqual(Buffer.from(reference.output), fixture.expected, 'independent reference agrees with the fixed bytes');
        await writeFile(join(directory, `${fixture.name}.reference.stdout`), Buffer.from(reference.output));
        await json(`${fixture.name}.reference.json`, reference);
        const executions = [];
        for (let boot = 1; boot <= 2; boot++) {
            const run = command(binary, [], {input: fixture.input, expectedStatus: fixture.exitCode || 0});
            await writeFile(join(directory, `${fixture.name}.execution-${boot}.stdout`), run.stdout);
            await writeFile(join(directory, `${fixture.name}.execution-${boot}.stderr`), run.stderr);
            assert.deepEqual(run.stdout, fixture.expected);
            assert.deepEqual(run.stderr, fixture.diagnostic || Buffer.alloc(0));
            executions.push({boot, exitCode: run.status, outputBytes: run.stdout.length,
                outputSha256: digest(run.stdout), stderrBytes: run.stderr.length, stderrSha256: digest(run.stderr)});
        }
        assert.deepEqual(await readFile(binary), executableBytes, 'execution preserves the complete PE artifact');
        records.push({name: fixture.name, sourceSha256: digest(Buffer.from(fixture.source)),
            binaryBytes: executableBytes.length, binarySha256: digest(executableBytes), abi, executions});
    }
} finally { await session.dispose(); }
const qualification = {schemaVersion: 1, status: 'passed', platform: 'win32', architecture,
    reference: 'pinned BBCSDL WASM interpreter', programs: records.length,
    executions: records.reduce((count, fixture) => count + fixture.executions.length, 0), fixtures: records};
await json('qualification.json', qualification);
console.log(JSON.stringify(qualification));
