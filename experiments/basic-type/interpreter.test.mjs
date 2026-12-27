// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

function cli(args, input) {
    const result = spawnSync(process.execPath, ['run.mjs', '--interpreter', ...args], {
        cwd: import.meta.dirname, input, timeout: 10000
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return {...result, stderr: result.stderr.toString()};
}

function fixtures(t, files) {
    const directory = mkdtempSync(join(tmpdir(), 'crispbasic-font-interpreter-'));
    t.after(() => rmSync(directory, {force: true, recursive: true}));
    return Object.fromEntries(Object.entries(files).map(([name, bytes]) => {
        const path = join(directory, name);
        writeFileSync(path, bytes);
        return [name, path];
    }));
}

test('interpreter renders the final VDU text or writes the exact VDU byte stream', () => {
    const source = 'PRINT "hide"\nCLS\nVDU 31,2,1\nPRINT STR$(FNdouble(250))\nEND\nDEF FNdouble(X)=X*2\n';
    const text = cli(['-'], source);
    assert.equal(text.status, 0, text.stderr);
    assert.equal(text.stderr, '');
    assert.equal(text.stdout.toString(), '\n  500\n');
    const vdu = cli(['--vdu', '-'], source);
    assert.equal(vdu.status, 0, vdu.stderr);
    assert.equal(vdu.stderr, '');
    assert.deepEqual(vdu.stdout, Buffer.from('hide\r\n\x0c\x1f\x02\x01500\r\n'));
});

test('interpreter accepts tokenized .bbc files and stdin', t => {
    const binary = Buffer.from([10, 10, 0, 0xF1, 0x20, 0x22, 72, 73, 0x22, 13, 0, 255, 255]);
    const {'hello world.bbc': file} = fixtures(t, {'hello world.bbc': binary});
    for (const result of [cli([file]), cli(['-'], binary)]) {
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stdout.toString(), 'HI\n');
        assert.equal(result.stderr, '');
    }
});

test('interpreter reads binary runtime input from a separate file and returns the BASIC quit code', t => {
    const {'answer.txt': input} = fixtures(t, {'answer.txt': Buffer.from([233])});
    const result = cli(['--input', input, '-'], 'PRINT STR$(GET)\nQUIT 13\n');
    assert.equal(result.status, 13, result.stderr);
    assert.equal(result.stdout.toString(), '233\n');
    assert.equal(result.stderr, '');
});

test('interpreter preserves output and reports the physical source line on a BASIC error', () => {
    const result = cli(['--vdu', '-'], '10 PRINT "first"\n\n25 ERROR 42,"expected failure"\n');
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout.toString(), 'first\r\n');
    assert.match(result.stderr, /^-:3: expected failure\n$/);
});

test('interpreter bounds raw output and reports its own failure on stderr', () => {
    const result = cli(['--vdu', '-'], 'REPEAT\nVDU 65\nUNTIL FALSE\n');
    assert.equal(result.status, 125, result.stderr);
    assert.deepEqual(result.stdout, Buffer.alloc(65536, 65));
    assert.match(result.stderr, /output limit/);
});

test('interpreter rejects incompatible and incomplete CLI options', () => {
    for (const args of [['--emit-grid', '-'], ['--input'], []]) {
        const result = cli(args);
        assert.equal(result.status, 2, result.stderr);
        assert.equal(result.stdout.length, 0);
        assert.match(result.stderr, /Usage:/);
    }
});
