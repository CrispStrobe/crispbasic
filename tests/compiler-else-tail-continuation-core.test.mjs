// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {compileSource, CompileError} from '../src/compiler/index.mjs';
import {listCompilerTargets, verifyNativeCompiledExecutable} from '../src/compiler-targets.mjs';
import {resolveToolCommand} from '../src/toolchain-command.mjs';
import {workspace} from './compiler-regression-helpers.mjs';
import {elseTailCases, elseTailOracleRefusals} from './compiler-else-tail-continuation-cases.mjs';

const slash = '\\';
const source = (...lines) => lines.join('\n') + '\n';
const richProfiles = process.platform === 'win32' ? ['binary64'] : ['native-bbcsdl', 'binary64'];
const targets = listCompilerTargets();
const routes = [...targets.map(target => ({target: target.id})), {numericProfile: 'binary64'}];

async function execute(t, code, numericProfile) {
    const directory = await workspace(t), file = join(directory, 'else-tail.c');
    const binary = join(directory, process.platform === 'win32' ? 'else-tail.exe' : 'else-tail');
    await writeFile(file, compileSource(code, {numericProfile, filename: 'else-tail.bas'}).c);
    const command = resolveToolCommand(process.env.CRISP_BASIC_C99_CC || process.env.CC || 'gcc', [
        numericProfile === 'portable-integer' ? '-std=c89' : '-std=c99',
        '-pedantic-errors', '-Werror=implicit-function-declaration', '-O2',
        ...(process.platform === 'win32' ? [] : ['-fsanitize=undefined', '-fno-sanitize-recover=all']),
        file, '-lm', '-o', binary
    ]);
    const built = spawnSync(command.executable, command.args, {encoding: 'utf8', timeout: 30000});
    assert.ifError(built.error);
    assert.equal(built.status, 0, built.stderr);
    assert.equal(verifyNativeCompiledExecutable(await readFile(binary)).architecture, process.arch);
    const result = spawnSync(binary, [], {timeout: 5000, maxBuffer: 1 << 20});
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr.toString());
    return result;
}

// Expected bytes come from the separately observed interpreter fixtures.
for (const numericProfile of richProfiles) {
    for (const item of elseTailCases) {
        test(numericProfile + ': continued ELSE tail fixed output: ' + item.name, async t => {
            const result = await execute(t, item.source, numericProfile);
            assert.equal(result.status, 0, result.stderr.toString());
            assert.deepEqual(result.stdout, Buffer.from(item.output, 'latin1'));
            assert.equal(result.stderr.length, 0);
        });
    }
    test(numericProfile + ': computed entry into a continued ELSE record is terminal', async t => {
        const item = elseTailOracleRefusals.find(candidate => candidate.runtime);
        const result = await execute(t, item.source, numericProfile);
        assert.equal(result.status, 1);
        assert.equal(result.stdout.length, 0);
        assert.equal(result.stderr.toString(), item.runtime);
    });
}
for (const item of elseTailCases.filter(candidate => candidate.compact)) {
    test('portable-integer: continued ELSE tail fixed output: ' + item.name, async t => {
        const result = await execute(t, item.source, 'portable-integer');
        assert.equal(result.status, 0, result.stderr.toString());
        assert.deepEqual(result.stdout, Buffer.from(item.output, 'latin1'));
        assert.equal(result.stderr.length, 0);
    });
}

test('all 36 catalog targets emit continued ELSE tails', () => {
    assert.equal(targets.length, 36);
    for (const target of targets) for (const item of elseTailCases.filter(candidate => candidate.compact)) {
        const result = compileSource(item.source, {target: target.id});
        assert.equal(result.metadata.target, target.id);
        assert.equal(result.metadata.independentImplementation, true);
        assert.equal(result.metadata.interpreterEmbedded, false);
    }
});

for (const item of elseTailOracleRefusals.filter(candidate => candidate.code)) {
    test('all routes retain independently observed ELSE-tail boundary: ' + item.name, () => {
        for (const options of routes) {
            assert.throws(() => compileSource(item.source, {...options, filename: 'else-tail-refusal.bas'}),
                error => error instanceof CompileError && error.code === item.code &&
                    error.filename === 'else-tail-refusal.bas' && error.line === item.line &&
                    error.column === item.column);
        }
    });
}

const malformed = [
    {name: 'a join after an operator is not an ELSE tail', column: 23, source: source(
        'IF 0 PRINT "a" ELSE 1+' + slash, slash + '2', 'END')},
    {name: 'CASE in a continued clause', column: 21, source: source(
        'IF 0 PRINT "a" ELSE ' + slash, slash + ' CASE 1 OF', 'WHEN 1:PRINT "w"', 'ENDCASE')},
    {name: 'computed ON GOTO before the join', column: 37, source: source(
        'ON 2 GOTO 10,20 ELSE PRINT "x" ELSE ' + slash, slash + ' PRINT "y"', 'END')},
    {name: 'LOCAL as a statement in a continued clause', column: 21, source: source(
        'IF 0 PRINT "a" ELSE ' + slash, slash + ' LOCAL x%', 'END')},
    {name: 'DATA in a continued clause', column: 21, source: source(
        'IF 0 PRINT "a" ELSE ' + slash, slash + ' DATA 1', 'END')}
];
for (const item of malformed) {
    test('all routes refuse ELSE-tail form: ' + item.name, () => {
        for (const options of routes) {
            assert.throws(() => compileSource(item.source, {...options, filename: 'else-tail-malformed.bas'}),
                error => error instanceof CompileError && error.code === 'unsupported-continuation' &&
                    error.line === 1 && error.column === item.column);
        }
    });
}

// TouchIDE 397-398: the join is admitted; the handler then refuses by name.
test('a continued ON CLOSE LOCAL handler refuses as an event handler on every route', () => {
    const code = source('PROCe', 'END', 'DEF PROCe',
        'ON CLOSE LOCAL IF FNa QUIT ELSE ' + slash,
        slash + '              IF FNa QUIT ELSE RETURN', 'ENDPROC', 'DEF FNa = 0');
    for (const options of routes) {
        assert.throws(() => compileSource(code, {...options, filename: 'on-close.bas'}),
            error => error instanceof CompileError && error.code === 'unsupported-event-handler' &&
                error.line === 4 && error.column === 4 && /^ON CLOSE event handlers/.test(error.message.split(': ').at(-1)));
    }
});
for (const event of ['TIME', 'MOVE', 'MOUSE', 'SYS']) {
    test(`ON ${event} refuses as an event handler on every route`, () => {
        for (const options of routes) {
            assert.throws(() => compileSource(source(`ON ${event} PRINT 1 : RETURN`, 'END'), options),
                error => error instanceof CompileError && error.code === 'unsupported-event-handler' &&
                    error.line === 1 && error.column === 4);
        }
    });
}
