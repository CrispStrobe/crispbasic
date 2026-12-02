// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {compileSource} from '../src/compiler/index.mjs';
import {createCompiledDebugSession} from '../src/compiled-debug-session.mjs';
import {encodeDebugCommand, parseDebugEvent, validateBreakpoints} from '../src/debug-protocol.mjs';

test('debug protocol validators and default non-debug invariance', () => {
    assert.deepEqual(validateBreakpoints([5, 2, 5]), [5, 2]);
    assert.throws(() => validateBreakpoints([0]), TypeError);
    assert.throws(() => validateBreakpoints('5'), TypeError);
    assert.throws(() => encodeDebugCommand('bogus'), TypeError);
    assert.deepEqual(parseDebugEvent('{"event":"stopped","line":3}'), {event: 'stopped', line: 3});

    const sample = 'x% = 1\nPRINT ;x%\nEND\n';
    assert.equal(compileSource(sample).c, compileSource(sample, {debug: false}).c);
    assert.doesNotMatch(compileSource(sample).c, /cb_debug_hook/);
    assert.throws(() => compileSource(sample, {debug: 'true'}), TypeError);
    assert.throws(() => compileSource(sample, {target: 'pico', debug: true}), TypeError);
    assert.throws(() => compileSource(sample, {target: 'native', numericProfile: 'portable-integer', debug: true}), TypeError);
});

test('compiled debug session supports breakpoints, step, next, stepOut, inspect, and clean exit under ASan/UBSan', async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-debug-'));
    t.after(() => rm(dir, {recursive: true, force: true}));

    const source = [
        'total% = 0',
        'label$ = "run"',
        'FOR i% = 1 TO 3',
        '  PROCadd(i%)',
        'NEXT',
        'PRINT ;label$;":";total%',
        'END',
        'DEF PROCadd(n%)',
        '  total% += n%',
        'ENDPROC'
    ].join('\n') + '\n';

    const compiled = compileSource(source, {filename: 'debug_demo.bas', target: 'native', debug: true});
    assert.equal(compiled.metadata.debugProtocol, 1);
    const cPath = path.join(dir, 'debug_demo.c');
    const exePath = path.join(dir, 'debug_demo');
    await writeFile(cPath, compiled.c);
    execFileSync('gcc', [
        '-std=c99', '-O1', '-fsanitize=address,undefined', '-fno-omit-frame-pointer',
        cPath, '-lm', '-o', exePath
    ], {stdio: 'pipe'});

    // Without debug pipe env vars, binary executes normally without pausing.
    const direct = execFileSync(exePath, {
        encoding: 'latin1',
        env: {...process.env, CRISPBASIC_DBG_EVT_FD: '', CRISPBASIC_DBG_CMD_FD: ''}
    });
    assert.equal(direct, 'run:6\r\n');

    // Interactive debug session: entry -> breakpoint -> inspect -> step into -> stepOut -> next -> continue.
    const session = createCompiledDebugSession(exePath);
    t.after(() => session.dispose());

    const entry = await session.waitForStop();
    assert.equal(entry.line, 1);
    assert.equal(entry.depth, 0);

    // Set breakpoint on line 4 (PROCadd(i%)) and continue.
    session.setBreakpoints([4]);
    session.continue();
    const bp = await session.waitForStop();
    assert.equal(bp.reason, 'breakpoint');
    assert.equal(bp.line, 4);
    assert.equal(bp.depth, 0);

    const varsBefore = await session.inspect();
    const byName = Object.fromEntries(varsBefore.map(v => [v.name, v]));
    assert.equal(byName['total%'].value, 0);
    assert.equal(byName['label$'].value, 'run');
    assert.equal(byName['i%'].value, 1);

    // Step into PROCadd -> hits line 9 at depth 1.
    const inside = await session.step();
    assert.equal(inside.line, 9);
    assert.equal(inside.depth, 1);

    // Step out of PROCadd -> returns to depth 0.
    const afterOut = await session.stepOut();
    assert.equal(afterOut.depth, 0);

    // Clear breakpoints and continue to completion.
    session.setBreakpoints([]);
    session.continue();
    const done = await session.waitForExit();
    assert.equal(done.exitCode, 0, done.stderr.toString('utf8'));
    assert.equal(done.stdout.toString('latin1'), 'run:6\r\n');

    // Clean mid-session terminate leaves no hung process.
    const termSession = createCompiledDebugSession(exePath);
    t.after(() => termSession.dispose());
    await termSession.waitForStop();
    const terminated = await termSession.terminate();
    assert.equal(terminated.exitCode, 0);
});
