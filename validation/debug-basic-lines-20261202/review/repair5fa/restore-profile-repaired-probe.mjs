import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(process.argv[2]);
const {compileSource} = await import(pathToFileURL(join(root, 'src/compiler/index.mjs')));
const {onErrorRestoreCases} = await import(pathToFileURL(join(root, 'tests/compiler-on-error-cases.mjs')));
const fixture = onErrorRestoreCases.find(item => item.id === 'mixed-local-global-rethrow');
const directory = await mkdtemp(join(tmpdir(), 'crispbasic-review-restore-branch-'));
const results = [];
try {
    for (const [label, numericProfile, defines] of [
        ['native-x64-default', 'native-bbcsdl', []],
        ['native-profile-with-binary64-numeric-branch', 'native-bbcsdl', ['-DCB_REAL_BINARY64=1']],
        ['explicit-binary64-profile', 'binary64', []]
    ]) {
        const source = compileSource(fixture.source, {numericProfile}).c;
        const cFile = join(directory, label + '.c'), binary = join(directory, label);
        await writeFile(cFile, source);
        execFileSync('gcc', ['-std=c99', '-pedantic-errors', '-O1', '-g', '-fsanitize=address,undefined',
            '-fno-sanitize-recover=all', ...defines, cFile, '-lm', '-o', binary], {stdio: 'pipe'});
        const start = performance.now();
        const run = spawnSync(binary, [], {timeout: 1000, env: {...process.env, ASAN_OPTIONS: 'detect_leaks=0'}});
        const result = {label, numericProfile, defines, elapsedMs: performance.now() - start,
            status: run.status, signal: run.signal, error: run.error?.code || null,
            stdout: run.stdout.toString('latin1'), stderr: run.stderr.toString('latin1'),
            fatalMacro: source.match(/#define CB_FATAL_ERROR_CODE \d+/)?.[0]};
        results.push(result);
        assert.equal(result.stdout, '');
        if (label !== 'explicit-binary64-profile') {
            assert.equal(result.error, null); assert.equal(result.status, 1);
            assert.equal(result.stderr, 'BASIC line 9: error 512: ON ERROR not LOCAL\n');
        } else {
            assert.equal(result.error, 'ETIMEDOUT'); assert.equal(result.status, null); assert.equal(result.stderr, '');
        }
    }
    console.log(JSON.stringify({status: 'profile-mismatch-repaired', fixture, results,
        sourceIdentity: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim(),
        limitations: 'Linux x64 execution. -DCB_REAL_BINARY64 isolates the numeric preprocessor branch selected automatically on native ARM/ARM64; this is not ARM CPU execution or an ARM native-interpreter oracle. The original source, 1000ms budget, sanitizer flags and assertions remain unchanged.'}, null, 2));
} finally {await rm(directory, {recursive: true, force: true});}
