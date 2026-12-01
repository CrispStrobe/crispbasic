// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CompileError, compileSource} from '../src/compiler/index.mjs';

const cases = [
    ['leading newline + prompt', 'INPUT\'"BET";M\nPRINT M\nEND\n', '42\n', '\r\nBET? \r\n        42\r\n'],
    ['two prompts ; , ;', 'INPUT"W";H," L";V\nPRINT H;V\nEND\n', '10\n20\n', 'W? \r\n L? \r\n        1020\r\n'],
    ['two prompts comma', 'INPUT"W",H," L",V\nPRINT H;V\nEND\n', '10\n20\n', 'W? \r\n L? \r\n        1020\r\n'],
    ['shared input line across two prompts', 'INPUT"W";H," L";V\nPRINT H;V\nEND\n', '10,20\n30\n', 'W? \r\n L        1020\r\n'],
    ['leading newline no string', 'INPUT\'A\nPRINT A\nEND\n', '7\n', '\r\n\r\n         7\r\n'],
    ['multiple newlines and prompts', 'INPUT\'\'"X";A\'\'"Y",B\nPRINT A;B\nEND\n', '3\n4\n', '\r\n\r\nX? \r\n\r\n\r\nY? \r\n         34\r\n'],
    ['INPUT LINE two prompts', 'INPUT LINE "A";A$,"B";B$\nPRINT A$;"|";B$\nEND\n', 'foo\nbar\n', 'A? \r\nB? \r\nfoo|bar\r\n'],
    ['no separator suppresses question mark', 'INPUT "X" A, B\nPRINT A;B\nEND\n', '1\n2\n', 'X\r\n\r\n         12\r\n'],
    ['trailing newline after variable', 'INPUT "X";A\'\nPRINT A\nEND\n', '8\n', 'X? \r\n\r\n         8\r\n']
];

test('multi-segment and newline INPUT prompts match BBCSDL byte-for-byte', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-input-prompts-'));
    t.after(() => rm(dir, {recursive: true, force: true}));

    for (let i = 0; i < cases.length; i++) {
        const [name, source, input, expected] = cases[i];
        const compiled = compileSource(source, {filename: `case${i}.bas`, target: 'native'});
        const cPath = path.join(dir, `case${i}.c`), exePath = path.join(dir, `case${i}`);
        await writeFile(cPath, compiled.c);
        execFileSync('gcc', ['-std=c99', '-O1', cPath, '-lm', '-o', exePath], {stdio: 'pipe'});
        const out = execFileSync(exePath, {input: Buffer.from(input, 'latin1')});
        assert.deepEqual(out, Buffer.from(expected, 'latin1'), `${name} stdout mismatch`);
    }
});

test('SPC and TAB inside INPUT continue to fail closed with unsupported-print-format', () => {
    for (const bad of ['INPUT SPC(2); A\n', 'INPUT TAB(5); A\n']) {
        assert.throws(
            () => compileSource(bad, {target: 'native'}),
            err => err instanceof CompileError && err.code === 'unsupported-print-format'
        );
    }
});
