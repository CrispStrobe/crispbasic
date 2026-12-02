import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(process.argv[2] || './review-basic-lines');
const {compileSource} = await import(pathToFileURL(join(root, 'src/compiler/index.mjs')));
const {createCompiledDebugSession} = await import(pathToFileURL(join(root, 'src/compiled-debug-session.mjs')));
const work = await mkdtemp(join(tmpdir(), 'crispbasic-independent-basic-lines-'));
const checks = [];
let index = 0;
async function build(source, numericProfile = 'native-bbcsdl', compiler = compileSource) {
    const name = join(work, `probe-${++index}`);
    const result = compiler(source, {debug: true, numericProfile});
    await writeFile(name + '.c', result.c);
    execFileSync('gcc', ['-std=c99', '-O1', name + '.c', '-lm', '-o', name], {stdio: 'pipe'});
    return name;
}
async function withSession(executable, run) {
    const debug = createCompiledDebugSession(executable, {timeoutMs: 4000});
    try {return await run(debug);} finally {await debug.dispose();}
}
const stop = (line, basicLine, depth = 0, reason = 'breakpoint') =>
    ({event: 'stopped', reason, line, basicLine, depth});
async function finish(debug, stdout) {
    debug.continue();
    const done = await debug.waitForExit();
    assert.equal(done.exitCode, 0, done.stderr.toString());
    assert.equal(done.stdout.toString('latin1'), stdout);
}
async function raw(executable, command) {
    return await new Promise((resolve, reject) => {
        const child = spawn(executable, [], {
            env: {...process.env, CRISPBASIC_DBG_EVT_FD: '3', CRISPBASIC_DBG_CMD_FD: '4'},
            stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe']
        });
        const stdout = [], stderr = [];
        for (const stream of child.stdio.filter(Boolean)) stream.on('error', () => {});
        const timeout = setTimeout(() => {child.kill('SIGKILL'); reject(new Error('raw child timed out'));}, 4000);
        child.on('error', reject);
        child.stdout.on('data', chunk => stdout.push(chunk));
        child.stderr.on('data', chunk => stderr.push(chunk));
        child.stdio[3].once('data', () => child.stdio[4].end(command));
        child.once('close', (status, signal) => {
            clearTimeout(timeout);
            resolve({status, signal, stdout: Buffer.concat(stdout).toString('latin1'), stderr: Buffer.concat(stderr).toString()});
        });
    });
}

try {
    for (const profile of ['native-bbcsdl', 'binary64']) {
        const executable = await build('10 x%=FNinc(4)\n20 x%=FNinc(x%)\n30 PRINT ;x%\n40 END\n100 DEF FNinc(n%)=n%+1\n', profile);
        await withSession(executable, async debug => {
            assert.deepEqual(await debug.waitForStop(), stop(1, 10, 0, 'entry'));
            debug.setBreakpoints([100], {lineKind: 'basic'}); debug.continue();
            assert.deepEqual(await debug.waitForStop(), stop(5, 100, 1));
            assert.equal((await debug.inspect()).find(v => v.name === 'n%').value, '4');
            assert.deepEqual(await debug.stepOut(), stop(2, 20, 0, 'step'));
            debug.setBreakpoints([], {lineKind: 'basic'});
            assert.deepEqual(await debug.next(), stop(3, 30, 0, 'step'));
            assert.equal((await debug.inspect()).find(v => v.name === 'x%').value, '6');
            await finish(debug, '6\r\n');
        });
        checks.push({name: 'single-line FN BASIC breakpoint, stepOut and next', profile, result: 'pass'});
    }

    const inline = await build('10 DEF FNinc=9\n20 x%=FNinc\n30 PRINT ;x%\n40 END\n');
    await withSession(inline, async debug => {
        assert.deepEqual(await debug.waitForStop(), stop(2, 20, 0, 'entry'));
        debug.setBreakpoints([10], {lineKind: 'basic'}); debug.continue();
        assert.deepEqual(await debug.waitForStop(), stop(1, 10, 1));
        debug.setBreakpoints([]); await finish(debug, '9\r\n');
    });
    checks.push({name: 'leading single-line FN definition stops only when called', result: 'pass'});

    for (const profile of ['native-bbcsdl', 'binary64']) {
        const executable = await build('10 ON ERROR GOTO 80\n20 x%=FNvalue(\\\n\n70 \\2) DIV 0\n80 PRINT ;ERR;":";ERL\n90 END\n100 DEF FNvalue(n%)=n%\n', profile);
        await withSession(executable, async debug => {
            assert.deepEqual(await debug.waitForStop(), stop(1, 10, 0, 'entry'));
            debug.setBreakpoints([70, 80], {lineKind: 'basic'}); debug.continue();
            assert.deepEqual(await debug.waitForStop(), stop(5, 80));
            debug.setBreakpoints([]); await finish(debug, '18:70\r\n');
        });
        checks.push({name: 'caught continuation error preserves ERL while handler BASIC breakpoint uses statement hook', profile, result: 'pass'});
    }

    const nested = await build('10 ON ERROR PRINT "caught":END\n20 PROCfail\n30 END\n100 DEF PROCfail\n110 ERROR 100,"failure"\n120 ENDPROC\n');
    await withSession(nested, async debug => {
        await debug.waitForStop(); debug.setBreakpoints([10], {lineKind: 'basic'}); debug.continue();
        assert.deepEqual(await debug.waitForStop(), stop(1, 10));
        debug.setBreakpoints([]); await finish(debug, 'caught\r\n');
    });
    checks.push({name: 'global error handler breakpoint restores depth after PROC longjmp', result: 'pass'});

    const repeats = await build('10 x%=0\n20 x%+=1:x%+=2\n30 PRINT ;x%\n40 END\n');
    await withSession(repeats, async debug => {
        await debug.waitForStop(); debug.setBreakpoints([20], {lineKind: 'basic'}); debug.continue();
        assert.deepEqual(await debug.waitForStop(), stop(2, 20));
        assert.equal((await debug.inspect()).find(v => v.name === 'x%').value, '0');
        debug.continue(); assert.deepEqual(await debug.waitForStop(), stop(2, 20));
        assert.equal((await debug.inspect()).find(v => v.name === 'x%').value, '1');
        debug.setBreakpoints([]); await finish(debug, '3\r\n');
    });
    checks.push({name: 'same BASIC line stops separately for each statement', result: 'pass'});

    const large = await build('10 PRINT "before"\n' + '\n'.repeat(65535) + '20 END\n');
    for (const [line, options] of [[65537, undefined], [20, {lineKind: 'basic'}]]) {
        await withSession(large, async debug => {
            await debug.waitForStop(); debug.setBreakpoints([line], options); debug.continue();
            assert.deepEqual(await debug.waitForStop(), stop(65537, 20));
            await finish(debug, 'before\r\n');
        });
        checks.push({name: 'physical source line above 65535 is addressable', kind: options?.lineKind || 'physical', result: 'pass'});
    }

    const transport = await build('10 x%=0\n20 x%+=1\n30 END\n');
    for (const command of [
        '{"lines":[20],"cmd":"setBasicBreakpoints"}\n',
        '{"cmd":"setBasic\\u0042reakpoints","lines":[20]}\n',
        '{"cmd":"setBasicBreakpoints","lines":["20"]}\n',
        '{"cmd":"setBasicBreakpoints","lines":[020]}\n'
    ]) {
        const result = await raw(transport, command);
        assert.equal(result.status, 1); assert.match(result.stderr, /invalid command/); assert.equal(result.stdout, '');
        checks.push({name: 'raw noncanonical BASIC command fails closed', command: command.trim(), result: 'pass'});
    }
    const running = await raw(transport, '{"cmd":"continue"}\n{"cmd":"setBasicBreakpoints","lines":[20]}\n');
    assert.equal(running.status, 1); assert.match(running.stderr, /only terminate is permitted while running/);
    checks.push({name: 'BASIC command rejected while running; terminate-only rule preserved', result: 'pass'});
    const bounded = await raw(transport, JSON.stringify({cmd: 'setBasicBreakpoints', lines: Array.from({length: 64}, (_, i) => i + 1)}) + '\n{"cmd":"terminate"}\n');
    assert.equal(bounded.status, 0, bounded.stderr);
    checks.push({name: '64 BASIC slots accepted and original terminate command ID remains valid', result: 'pass'});

    if (process.argv[3]) {
        const {compileSource: originalCompiler} = await import(pathToFileURL(join(resolve(process.argv[3]), 'src/compiler/index.mjs')));
        const original = await build('10 x%=1\n20 PRINT ;x%\n30 END\n', 'native-bbcsdl', originalCompiler);
        await withSession(original, async debug => {
            await debug.waitForStop(); debug.setBreakpoints([2]); debug.continue();
            assert.deepEqual(await debug.waitForStop(), stop(2, 20));
            debug.setBreakpoints([]); await finish(debug, '1\r\n');
        });
        checks.push({name: 'new controller preserves physical breakpoints with original a148 debug executable', result: 'pass'});
        await withSession(original, async debug => {
            await debug.waitForStop(); debug.setBreakpoints([20], {lineKind: 'basic'});
            const result = await debug.waitForExit();
            assert.equal(result.exitCode, 1);
            assert.equal(result.stdout.toString('latin1'), '');
            assert.match(result.stderr.toString(), /invalid command/);
        });
        checks.push({name: 'old executable fails closed on new BASIC command without silent physical fallback', result: 'pass'});
    }
    console.log(JSON.stringify({status: 'passed', total: checks.length, checks}, null, 2));
} finally {
    await rm(work, {recursive: true, force: true});
}
