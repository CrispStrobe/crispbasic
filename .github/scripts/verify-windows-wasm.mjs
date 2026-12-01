#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Real Windows-built WASM artifacts, fresh executions and independent BBCSDL
// observations. A command wrapper must never re-interpret source/output paths.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {release} from 'node:os';
import {createWasmSession} from '../../index.mjs';
import {verifyCompiledWasm} from '../../src/compiler-extended-targets.mjs';

assert.equal(process.platform, 'win32', 'requires an actual Windows host');
assert.equal(process.arch, 'x64', 'this job qualifies the Windows x64 toolchain');
assert.match(process.env.EMCC || '', /[\\/]emcc\.bat$/i,
    'exercise the normal Windows Emscripten batch entry point');
const directory = resolve('.build/windows-wasm evidence & bytes');
await mkdir(directory, {recursive: true});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const json = (name, value) => writeFile(join(directory, name), JSON.stringify(value, null, 2) + '\n');
function command(executable, args) {
    const run = spawnSync(executable, args, {
        encoding: 'buffer', timeout: 120000, shell: false,
        env: {...process.env, NODE_NO_WARNINGS: '1'}
    });
    assert.ifError(run.error);
    assert.equal(run.signal, null, run.stderr?.toString());
    assert.equal(run.status, 0, run.stderr?.toString());
    return run;
}
const interpreter = JSON.parse(await readFile('.build/wasm/build.json', 'utf8'));
assert.match(interpreter.compiler, / 3\.1\.64 /);
assert.ok(interpreter.compilerCommand.args.some(arg => /[\\/]emcc\.py$/i.test(arg)),
    'the interpreter build invoked Python directly without a command shell');
await json('provenance.json', {
    schemaVersion: 1,
    commit: command('git', ['rev-parse', 'HEAD']).stdout.toString().trim(),
    platform: process.platform, architecture: process.arch, node: process.version,
    operatingSystem: release(), requestedCompiler: process.env.EMCC,
    compilerCommand: interpreter.compilerCommand, compilerVersion: interpreter.compiler,
    interpreterModuleSha256: digest(await readFile('.build/wasm/crispbasic.mjs')),
    interpreterWasmSha256: digest(await readFile('.build/wasm/crispbasic.wasm'))
});
const fixtures = [
    {name: 'portable', source: await readFile('examples/compiler/targets/portable.bas', 'utf8'),
        expected: Buffer.from('CrispBASIC target qualification\r\n        55\r\n      3.75\r\n')},
    {name: 'return-parameters', source: await readFile('examples/compiler/return-parameters.bas', 'utf8'),
        expected: Buffer.from('8:go!:10\r\n8:2\r\n')},
    {name: 'binary-vdu', source: 'VDU 0,10,13,26,128,255\nEND\n',
        expected: Buffer.from([0, 10, 13, 26, 128, 255])}
];
const session = createWasmSession({timeoutMs: 10000});
const records = [];
try {
    for (const fixture of fixtures) {
        const source = join(directory, fixture.name + ' & source.bas');
        await writeFile(source, fixture.source);
        const reference = await session.run(fixture.source, {filename: fixture.name + '.bas'});
        assert.equal(reference.status, 'completed', JSON.stringify(reference));
        assert.deepEqual(Buffer.from(reference.output), fixture.expected,
            'independent interpreter agrees with the fixed observation');
        await json(fixture.name + '.reference.json', reference);
        for (const target of ['wasm32-wasi', 'wasm32-brickwright']) {
            const name = target + '-' + fixture.name;
            const output = join(directory, name + ' & output.wasm');
            const build = command(process.execPath, ['bin/crispbasic.mjs', 'compile', source,
                '--target', target, '-o', output, '--json']);
            await writeFile(join(directory, name + '.build.json'), build.stdout);
            await writeFile(join(directory, name + '.build.stderr'), build.stderr);
            const receipt = JSON.parse(build.stdout);
            assert.equal(receipt.status, 'built');
            assert.equal(receipt.target, target);
            assert.equal(receipt.validation.status, 'build-only');
            assert.ok(receipt.commands.some(item => item.args.some(arg => /[\\/]emcc\.py$/i.test(arg))),
                'the application build invoked Python directly without a shell');
            const bytes = await readFile(output);
            const abi = verifyCompiledWasm(bytes, target);
            assert.deepEqual(receipt.abi, abi);
            for (const artifact of receipt.artifacts) {
                const artifactBytes = await readFile(artifact.path);
                assert.equal(artifactBytes.length, artifact.bytes);
                assert.equal(digest(artifactBytes), artifact.sha256);
            }
            const executions = [];
            for (let boot = 1; boot <= 2; boot++) {
                const result = command(process.execPath, ['tests/fixtures/compiler-wasm-runner.mjs', output]);
                await writeFile(join(directory, name + '.execution-' + boot + '.stdout'), result.stdout);
                await writeFile(join(directory, name + '.execution-' + boot + '.stderr'), result.stderr);
                assert.deepEqual(result.stdout, fixture.expected);
                const execution = JSON.parse(result.stderr.toString().trim());
                assert.equal(execution.status, 0);
                assert.equal(execution.memoryBytes, 16 * 1024 * 1024);
                assert.deepEqual(execution.events, []);
                executions.push({boot, exitCode: result.status, outputBytes: result.stdout.length,
                    outputSha256: digest(result.stdout), ...execution});
            }
            assert.deepEqual(await readFile(output), bytes, 'execution preserves the complete artifact');
            assert.equal(await readFile(source, 'utf8'), fixture.source, 'the original source is preserved');
            records.push({target, fixture: fixture.name, sourceSha256: digest(Buffer.from(fixture.source)),
                bytes: bytes.length, sha256: digest(bytes), abi, executions});
        }
    }
} finally { await session.dispose(); }
const qualification = {schemaVersion: 1, status: 'passed', platform: process.platform,
    architecture: process.arch, reference: 'fresh Windows-built pinned BBCSDL WASM interpreter',
    programs: records.length, executions: records.reduce((n, r) => n + r.executions.length, 0),
    fixtures: records};
await json('qualification.json', qualification);
console.log(JSON.stringify(qualification));
