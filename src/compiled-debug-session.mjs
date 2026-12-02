// SPDX-License-Identifier: BSD-3-Clause
// Host controller for compiled CrispBASIC native debug sessions (protocol v1).
import {spawn} from 'node:child_process';
import {encodeDebugCommand, parseDebugEvent, validateBreakpoints} from './debug-protocol.mjs';

export function createCompiledDebugSession(
    executable,
    {args = [], cwd, env = {}, input = '', timeoutMs = 15000} = {}
) {
    const child = spawn(executable, args, {
        cwd,
        shell: false,
        env: {
            ...process.env,
            ...env,
            CRISPBASIC_DBG_EVT_FD: '3',
            CRISPBASIC_DBG_CMD_FD: '4'
        },
        stdio: ['pipe', 'pipe', 'pipe', 'pipe', 'pipe']
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    const eventQueue = [];
    const waiters = [];
    let eventBuffer = '';
    let exited = false;
    let exitInfo = null;
    let exitResolve, exitReject;
    const exitPromise = new Promise((resolve, reject) => {
        exitResolve = resolve;
        exitReject = reject;
    });

    const timer = setTimeout(() => {
        if (!exited) {
            try { child.kill('SIGKILL'); } catch {}
            const err = new Error(`Compiled debug session timed out after ${timeoutMs} ms`);
            while (waiters.length) waiters.shift().reject(err);
            exitReject(err);
        }
    }, timeoutMs);

    const pushEvent = evt => {
        for (let i = 0; i < waiters.length; i++) {
            if (waiters[i].predicate(evt)) {
                const waiter = waiters.splice(i, 1)[0];
                waiter.resolve(evt);
                return;
            }
        }
        eventQueue.push(evt);
    };

    child.stdout.on('data', chunk => stdoutChunks.push(chunk));
    child.stderr.on('data', chunk => stderrChunks.push(chunk));
    child.stdio[3].on('data', chunk => {
        eventBuffer += chunk.toString('utf8');
        let idx;
        while ((idx = eventBuffer.indexOf('\n')) !== -1) {
            const line = eventBuffer.slice(0, idx).trim();
            eventBuffer = eventBuffer.slice(idx + 1);
            if (!line) continue;
            pushEvent(parseDebugEvent(line));
        }
    });

    child.stdin.on('error', () => {});
    child.stdin.end(Buffer.from(input, 'latin1'));

    child.on('error', err => {
        clearTimeout(timer);
        while (waiters.length) waiters.shift().reject(err);
        exitReject(err);
    });

    child.once('close', (exitCode, signal) => {
        clearTimeout(timer);
        exited = true;
        exitInfo = {
            exitCode,
            signal,
            stdout: Buffer.concat(stdoutChunks),
            stderr: Buffer.concat(stderrChunks)
        };
        const err = new Error(`Debug session exited (code=${exitCode}, signal=${signal})`);
        while (waiters.length) waiters.shift().reject(err);
        exitResolve(exitInfo);
    });

    function nextEvent(predicate = () => true) {
        for (let i = 0; i < eventQueue.length; i++) {
            if (predicate(eventQueue[i])) return Promise.resolve(eventQueue.splice(i, 1)[0]);
        }
        if (exited) return Promise.reject(new Error('Debug session already exited'));
        return new Promise((resolve, reject) => waiters.push({predicate, resolve, reject}));
    }

    function send(cmd, payload) {
        if (exited) throw new Error('Debug session already exited');
        child.stdio[4].write(encodeDebugCommand(cmd, payload));
    }

    return {
        waitForStop() {
            return nextEvent(e => e.event === 'stopped');
        },
        setBreakpoints(lines) {
            send('setBreakpoints', {lines: validateBreakpoints(lines)});
        },
        async step() {
            send('step');
            return nextEvent(e => e.event === 'stopped');
        },
        async next() {
            send('next');
            return nextEvent(e => e.event === 'stopped');
        },
        async stepOut() {
            send('stepOut');
            return nextEvent(e => e.event === 'stopped');
        },
        continue() {
            send('continue');
        },
        async inspect() {
            send('inspect');
            const evt = await nextEvent(e => e.event === 'variables');
            return evt.variables;
        },
        async terminate() {
            if (!exited) {
                try { send('terminate'); } catch {}
            }
            return exitPromise;
        },
        waitForExit() {
            return exitPromise;
        },
        async dispose() {
            clearTimeout(timer);
            if (!exited) {
                try { child.kill('SIGKILL'); } catch {}
                try { await exitPromise; } catch {}
            }
        }
    };
}
