// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CompileError, compileSource} from '../src/compiler/index.mjs';
import {runCompiledNativeGraphics} from '../src/compiled-native-graphics-host.mjs';

test('default native target still refuses interactive graphics; allowNativeGraphics opts in only on native C99', () => {
    const sample = 'MOVE 10,20\nPRINT POINT(10,20)\nEND\n';
    assert.throws(
        () => compileSource(sample, {target: 'native'}),
        err => err instanceof CompileError && err.code === 'unsupported-graphics-target'
    );
    for (const opts of [
        {target: 'pico', allowNativeGraphics: true},
        {target: 'arduino-uno', allowNativeGraphics: true},
        {target: 'esp32', allowNativeGraphics: true},
        {target: 'native', numericProfile: 'portable-integer', allowNativeGraphics: true}
    ]) {
        assert.throws(
            () => compileSource(sample, opts),
            err => err instanceof CompileError && err.code === 'unsupported-graphics-target'
        );
    }
    const compiled = compileSource(sample, {target: 'native', allowNativeGraphics: true});
    assert.equal(compiled.metadata.graphicsHostABI, 1);
    assert.equal(compiled.metadata.graphicsTransport, 'native-pipe');
    assert.match(compiled.c, /#define CB_GRAPHICS_HOST 1/);
});

test('native compiled graphics pipe host services ABI operations 1..16 in order under ASan/UBSan', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-native-gfx-'));
    t.after(() => rm(dir, {recursive: true, force: true}));

    const source = [
        'MOVE 10, 20',
        'DRAW 30, 40',
        'p% = POINT(10, 20)',
        't% = TINT(10, 20)',
        'k% = INKEY(5)',
        'g$ = GET$',
        'MOUSE mx%, my%, mb%',
        'WAIT 1',
        'SOUND 1, -15, 100, 10',
        'c% = POS',
        'r% = VPOS',
        'ch% = GET(2, 3)',
        'w% = WIDTH("Hello")',
        'PRINT ;p%;"|";t%;"|";k%;"|";ASC(g$);"|";mx%;",";my%;",";mb%;"|";c%;",";r%;"|";ch%;"|";w%',
        'END'
    ].join('\n') + '\n';

    const compiled = compileSource(source, {
        filename: 'native_gfx.bas',
        target: 'native',
        allowNativeGraphics: true
    });
    const cPath = path.join(dir, 'native_gfx.c');
    const exePath = path.join(dir, 'native_gfx');
    await writeFile(cPath, compiled.c);
    execFileSync('gcc', [
        '-std=c99', '-O1', '-fsanitize=address,undefined', '-fno-omit-frame-pointer',
        cPath, '-lm', '-o', exePath
    ], {stdio: 'pipe'});

    const seenVduBeforeFirstQuery = [];
    const result = await runCompiledNativeGraphics(exePath, {
        provider: {
            request(op, args, {stdoutSoFar}) {
                if (op === 1) {
                    seenVduBeforeFirstQuery.push(stdoutSoFar.length);
                    assert.deepEqual(args, [10, 20]);
                    return [7];
                }
                if (op === 2) { assert.deepEqual(args, [10, 20]); return [0x112233]; }
                if (op === 3) { assert.deepEqual(args, [5]); return [65]; }
                if (op === 4) { assert.deepEqual(args, []); return [66]; }
                if (op === 5) { assert.deepEqual(args, []); return [120, 240, 4]; }
                if (op === 6) { assert.deepEqual(args, [1]); return []; }
                if (op === 7) { assert.deepEqual(args, [1, -15, 100, 10]); return []; }
                if (op === 13) { assert.deepEqual(args, []); return [4]; }
                if (op === 14) { assert.deepEqual(args, []); return [9]; }
                if (op === 15) { assert.deepEqual(args, [2, 3]); return [88]; }
                if (op === 16) { assert.equal(args.toString('utf8'), 'Hello'); return [42]; }
                throw new Error(`unexpected op ${op}`);
            }
        }
    });

    assert.equal(result.exitCode, 0, result.stderr.toString('utf8'));
    assert.equal(result.signal, null);
    assert.equal(result.stderr.length, 0);
    // Preceding MOVE 10,20 + DRAW 30,40 VDU bytes (12 bytes) must be flushed before op 1.
    assert.ok(seenVduBeforeFirstQuery[0] >= 12, `expected VDU flush before POINT, got ${seenVduBeforeFirstQuery[0]} bytes`);
    assert.equal(result.requests.length, 11);
    assert.ok(result.stdout.toString('latin1').endsWith('7|1122867|65|66|120,240,4|4,9|88|42\r\n'));
});

test('native compiled graphics binary fails closed when host pipe is absent or returns error status', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-native-gfx-err-'));
    t.after(() => rm(dir, {recursive: true, force: true}));

    const source = '10 PRINT POINT(0,0)\n20 END\n';
    const compiled = compileSource(source, {target: 'native', allowNativeGraphics: true});
    const cPath = path.join(dir, 'err.c');
    const exePath = path.join(dir, 'err');
    await writeFile(cPath, compiled.c);
    execFileSync('gcc', ['-std=c99', '-O1', cPath, '-lm', '-o', exePath], {stdio: 'pipe'});

    // Without pipe env vars, executable fails closed with diagnostic instead of returning 0.
    let directFailed = false;
    try {
        execFileSync(exePath, {stdio: 'pipe', env: {...process.env, CRISPBASIC_GFX_REQ_FD: '', CRISPBASIC_GFX_RES_FD: ''}});
    } catch (err) {
        directFailed = true;
        assert.equal(err.status, 1);
        assert.match(err.stderr.toString('utf8'), /native graphics host pipe is not connected/);
    }
    assert.equal(directFailed, true);

    // Nonzero host status fails closed at source line 1.
    const hostErr = await runCompiledNativeGraphics(exePath, {
        provider: {
            request() { return {status: 2, results: []}; }
        }
    });
    assert.equal(hostErr.exitCode, 1);
    assert.match(hostErr.stderr.toString('utf8'), /BASIC line 1: graphics host request failed/);
});
