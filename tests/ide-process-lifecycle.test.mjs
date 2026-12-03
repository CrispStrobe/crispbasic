import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {observeProcess, stopOwnedProcess, waitForProcessClose} from '../scripts/ide-process-lifecycle.mjs';

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function exitedLeaderWithDescendant({ignoreTerm = false, inheritOutput = true} = {}) {
    const descendantCode = `
        ${ignoreTerm ? "process.on('SIGTERM', () => {});" : ''}
        process.send('ready');
        setInterval(() => {}, 1000);
    `;
    const parentCode = `
        const {spawn} = require('node:child_process');
        const descendant = spawn(process.execPath, ['-e', ${JSON.stringify(descendantCode)}], {
            stdio: ['ignore', ${JSON.stringify(inheritOutput ? 'inherit' : 'ignore')}, ${JSON.stringify(inheritOutput ? 'inherit' : 'ignore')}, 'ipc']
        });
        descendant.once('message', () => {
            process.stdout.write(JSON.stringify({pid: descendant.pid}) + '\\n');
            descendant.disconnect();
            descendant.unref();
            process.exit(0);
        });
    `;
    const result = observeProcess(spawn(process.execPath, ['-e', parentCode], {detached: true}));
    let stdout = '';
    result.child.stdout.on('data', chunk => { stdout += chunk; });
    result.child.stderr.resume();
    const end = Date.now() + 5000;
    while (Date.now() < end && (result.child.exitCode === null || !stdout.includes('\n'))) await delay(10);
    try {
        assert.equal(result.child.exitCode, 0, 'Fixture leader exits after its descendant is ready');
        result.descendantPid = JSON.parse(stdout).pid;
        return result;
    } catch (error) { await stopOwnedProcess(result); throw error; }
}

async function assertStopped(pid) {
    const end = Date.now() + 1000;
    while (Date.now() < end) {
        try {
            // An orphan may remain as a zombie until the host's init reaps it;
            // it has exited and holds no live descriptors or executable code.
            if (/^State:\s+Z\b/m.test(await readFile('/proc/' + pid + '/status', 'utf8'))) return;
        } catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') return; throw error; }
        await delay(10);
    }
    assert.fail('Owned descendant still runs after cleanup');
}

test('exited leader with descendant-held pipes times out and its group is cleaned up', {skip: process.platform !== 'linux', timeout: 10000}, async () => {
    const result = await exitedLeaderWithDescendant();
    try {
        await assert.rejects(waitForProcessClose(result, 100, 'fixture output streams'), /Timed out waiting for fixture output streams/);
        assert.equal(result.child.exitCode, 0);
    } finally { await stopOwnedProcess(result, {grace: 100, closeTimeout: 1000}); }
    assert.deepEqual(await waitForProcessClose(result, 100), {code: 0, signal: null});
    await assertStopped(result.descendantPid);
});

test('cleanup kills a TERM-resistant descendant after leader and output streams close', {skip: process.platform !== 'linux', timeout: 10000}, async () => {
    const result = await exitedLeaderWithDescendant({ignoreTerm: true, inheritOutput: false});
    try {
        assert.deepEqual(await waitForProcessClose(result, 1000), {code: 0, signal: null});
    } finally { await stopOwnedProcess(result, {grace: 100, closeTimeout: 1000}); }
    await assertStopped(result.descendantPid);
});
