// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {compileSource} from '../../src/compiler/index.mjs';
import {fileRecordCases} from '../../tests/compiler-file-record-corpus.mjs';
import {prepareRecordCase, recordBytes} from '../../tests/compiler-file-record-helpers.mjs';

const output = resolve(process.argv[2] || '.build/windows-record-diagnostic');
const compiler = process.env.CRISP_BASIC_C99_CC || 'gcc';
const run = (command, args, options = {}) => {
    const result = spawnSync(command, args, {encoding: 'utf8', timeout: 15000, maxBuffer: 1 << 20, ...options});
    return {status: result.status, signal: result.signal, error: result.error?.message,
        stdout: result.stdout || '', stderr: result.stderr || ''};
};
const variants = [
    ['baseline', ['-O1']],
    ['without-seh', ['-O1', '-D__USE_MINGW_SETJMP_NON_SEH=1']],
    ['no-sibling-calls', ['-O1', '-fno-optimize-sibling-calls']],
    ['frame-pointer', ['-O1', '-fno-omit-frame-pointer']],
    ['unoptimized', ['-O0']]
];
const cases = [
    ['channel-type', 'PRINT channel type conversion precedes expression effects', 'binary64'],
    ['read-only', 'record overflow on a read-only channel writes no pending bytes', 'native-bbcsdl'],
    ['overflow', 'caught record overflow flushes the earlier item on END: 2^128', 'binary64']
];
const macros = run(compiler, ['-E', '-dM', '-x', 'c', '-'], {input: '#include <setjmp.h>\n'});
const report = {platform: process.platform, arch: process.arch, node: process.version,
    image: process.env.ImageVersion, compiler: run(compiler, ['-v']), target: run(compiler, ['-dumpmachine']),
    includedHeaders: run(compiler, ['-E', '-H', '-x', 'c', '-'], {input: '#include <setjmp.h>\n'}).stderr,
    jumpMacros: macros.stdout.split('\n').filter(line => /\b(setjmp|longjmp|__SEH__|__MINGW\w*|_UCRT)\b/.test(line)),
    gdb: run('gdb', ['--version']), cases: []};
await mkdir(output, {recursive: true});
for (const [id, name, numericProfile] of cases) {
    const fixture = fileRecordCases.find(item => item.name === name);
    assert.ok(fixture, name);
    for (const [variant, flags] of process.platform === 'win32' ? variants : variants.slice(0, 1)) {
        const directory = join(output, `${id}-${variant}`);
        await mkdir(directory, {recursive: true});
        const {path, source} = await prepareRecordCase(directory, fixture);
        const cFile = join(directory, 'program.c');
        const binary = join(directory, process.platform === 'win32' ? 'program.exe' : 'program');
        await writeFile(cFile, compileSource(source, {filename: 'file-records.bas', allowFileIO: true, numericProfile}).c);
        const args = ['-std=c99', '-pedantic-errors', '-Werror=implicit-function-declaration',
            ...flags, cFile, '-lm', '-o', binary];
        const built = run(compiler, args, {timeout: 30000});
        const row = {name, numericProfile, variant, args, built};
        report.cases.push(row);
        if (built.status === 0) {
            for (let attempt = 0; attempt < 3; attempt++) {
                await prepareRecordCase(directory, fixture);
                const result = run(binary, [], {timeout: 5000});
                const bytes = await recordBytes(path);
                const expected = fixture.bytes ?? fixture.seed ?? null;
                const fileMatches = bytes === null ? expected === null : expected !== null && bytes.equals(expected);
                const matched = result.status === (fixture.exitCode || 0) && result.stdout === fixture.output && fileMatches;
                if (!row.runs) row.runs = [];
                row.runs.push({...result, statusHex: Number.isInteger(result.status) ?
                    `0x${(result.status >>> 0).toString(16)}` : null, fileMatches, matched});
                if (!matched && process.platform === 'win32' && report.gdb.status === 0) {
                    await prepareRecordCase(directory, fixture);
                    row.trace = run('gdb', ['--batch', '--quiet', '-ex', 'set pagination off', '-ex', 'run',
                        '-ex', 'thread apply all bt', '-ex', 'info registers rip rsp rbp', '--args', binary]);
                    break;
                }
            }
        }
        const statuses = row.runs?.map(result => result.matched ? 'passed' : result.statusHex || 'process error');
        console.log(`${id} ${variant}: ${statuses?.join(', ') || 'compile failed'}`);
        await writeFile(join(output, 'diagnostic.json'), JSON.stringify(report, null, 2) + '\n');
    }
}
