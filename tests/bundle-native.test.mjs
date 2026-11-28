import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {chmod, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createNativeSession} from '../index.mjs';
import {bundle} from '../src/bundle.mjs';
import {corpus} from './wasm-corpus.mjs';
import {executable, target, runner, nativeOptions} from './native-test-target.mjs';

function execute(path, args = [], input = '') {
    return spawnSync(runner?.executable ?? path, runner ? [...(runner.args ?? []), path, ...args] : args,
        {input: Buffer.from(input, 'latin1'), timeout: 10000,
            env: runner ? process.env : {...process.env, PATH: ''}});
}

const fixtures = [...corpus, {
    name: 'EVAL remains an interpreter feature in bundles',
    source: 'x%=21\nPRINT STR$(EVAL("x%*2"))\nEND\n', text: '42\r\n'
}];

for (const fixture of fixtures) {
    test(`native bundle byte parity: ${fixture.name}`, async t => {
        const directory = await mkdtemp(join(tmpdir(), 'crisp-bundle-native-'));
        t.after(() => rm(directory, {recursive: true, force: true}));
        const session = createNativeSession(nativeOptions());
        t.after(() => session.dispose());
        const direct = await session.run(fixture.source, {filename: 'program.bas', input: fixture.input ?? ''});
        assert.equal(direct.status, 'completed', JSON.stringify(direct.error));
        const artifact = await bundle(fixture.source, {filename: 'program.bas', target: target.name,
            runtime: executable, output: join(directory, 'original')});
        const moved = join(directory, 'renamed executable');
        await rename(artifact.path, moved);
        const result = execute(moved, [], fixture.input ?? '');
        assert.ifError(result.error);
        assert.equal(result.status, direct.exitCode, result.stderr.toString());
        assert.deepEqual(result.stdout, Buffer.from(direct.output));
        assert.deepEqual(result.stdout, Buffer.from(fixture.bytes ?? Buffer.from(fixture.text, 'latin1')));
        const info = execute(moved, ['--bundle-info']);
        assert.equal(info.status, 0, info.stderr.toString());
        assert.equal(JSON.parse(info.stdout).target, target.name);
    });
}

test('bundled runtime reports malformed overlay and runtime errors separately from stdout', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'crisp-bundle-errors-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const artifact = await bundle('10 PRINT "before"\n200 ERROR 100,"deliberate"', {
        target: target.name, runtime: executable, output: join(directory, 'error')});
    const result = execute(artifact.path);
    assert.equal(result.status, 1);
    assert.equal(result.stdout.toString(), 'before\r\n');
    assert.match(result.stderr.toString(), /line 200: deliberate/);
    const corrupt = await readFile(artifact.path);
    corrupt.writeUInt32LE(0xffffffff, corrupt.length - 24);
    await writeFile(artifact.path, corrupt); await chmod(artifact.path, 0o755);
    const rejected = execute(artifact.path);
    assert.equal(rejected.status, 1);
    assert.equal(rejected.stdout.length, 0);
    assert.match(rejected.stderr.toString(), /invalid embedded program/);
});
