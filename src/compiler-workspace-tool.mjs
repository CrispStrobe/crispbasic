// SPDX-License-Identifier: BSD-3-Clause
import {spawn} from 'node:child_process';

const MiB = 1024 * 1024;

export function runWorkspaceTool(executable, args, {cwd, timeoutMs, signal, env}, commands, makeError, {
    cross = false, outputLimit = MiB, label = cross ? 'Cross compiler' : 'C toolchain', graceMs = 0
} = {}) {
    if (typeof executable !== 'string' || !executable || executable.includes('\0'))
        throw new TypeError('Compiler executable must be a nonempty executable name or path');

    const command = {executable, args: [...args]};
    commands.push(command);
    return new Promise((resolve, reject) => {
        const processGroup = process.platform !== 'win32';
        let child, stdout = '', stderr = '', bytes = 0, failure;

        const errorFor = (code, message, details = {}) =>
            makeError(code, message, {command, stdout, stderr, ...details});
        const cancelled = () => errorFor('build-cancelled', `${executable}: The operation was aborted`);
        if (signal?.aborted) { reject(cancelled()); return; }
        try {
            child = spawn(executable, args, {cwd, env, shell: false, detached: processGroup, stdio: ['ignore', 'pipe', 'pipe']});
        } catch (error) {
            reject(errorFor('toolchain-unavailable', `${executable}: ${error.message}`));
            return;
        }

        let escalation;
        const signalGroup = name => {
            if (!processGroup || !child.pid) return false;
            try { process.kill(-child.pid, name); return true; }
            catch (error) { return error.code === 'ESRCH'; }
        };
        const kill = () => { if (!signalGroup('SIGKILL')) child.kill('SIGKILL'); };
        // Settle after close so a retained workspace stays owned during teardown.
        const stop = error => {
            if (failure) return;
            failure = error;
            if (graceMs && signalGroup('SIGTERM')) escalation = setTimeout(kill, graceMs);
            else kill();
        };
        const abort = () => stop(cancelled());
        const timer = setTimeout(() => stop(
            errorFor('build-timeout', `${executable} exceeded ${timeoutMs} ms`)), timeoutMs);
        const collect = stream => chunk => {
            if (failure) return;
            bytes += chunk.length;
            if (bytes > outputLimit) {
                stop(makeError('build-output-limit', `${label} output exceeded ${outputLimit / MiB} MiB`, {command}));
            } else if (stream === 'stdout') stdout += chunk;
            else stderr += chunk;
        };
        child.stdout.on('data', collect('stdout'));
        child.stderr.on('data', collect('stderr'));
        child.on('error', error => {
            failure ??= errorFor('toolchain-unavailable', `${executable}: ${error.message}`);
        });
        child.once('close', (code, killedBy) => {
            clearTimeout(timer);
            clearTimeout(escalation);
            if (failure || code !== 0) signalGroup('SIGKILL');
            signal?.removeEventListener('abort', abort);
            if (cross) command.exitCode = code;
            if (failure) reject(failure);
            else if (cross && killedBy)
                reject(makeError('build-cancelled', `${executable} terminated by ${killedBy}`, {command}));
            else if (code !== 0)
                reject(errorFor('build-failed', `${executable} failed (${killedBy || code})${stderr ? `\n${stderr.trim()}` : ''}`, {exitCode: code, ...(killedBy ? {signal: killedBy} : {})}));
            else resolve({stdout, stderr});
        });
        signal?.addEventListener('abort', abort, {once: true});
        if (signal?.aborted) abort();
    });
}
