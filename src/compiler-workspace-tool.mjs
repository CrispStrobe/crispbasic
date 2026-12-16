// SPDX-License-Identifier: BSD-3-Clause
import {spawn} from 'node:child_process';

export function runWorkspaceTool(executable, args, {cwd, timeoutMs, signal}, commands, BuildError, cross = false) {
    if (typeof executable !== 'string' || !executable || executable.includes('\0'))
        throw new TypeError('Compiler executable must be a nonempty executable name or path');

    const command = {executable, args: [...args]};
    commands.push(command);
    return new Promise((resolve, reject) => {
        const processGroup = process.platform !== 'win32';
        let child, stdout = '', stderr = '', bytes = 0, failure;

        const errorFor = (code, message, details = {}) =>
            new BuildError(code, message, {command, stdout, stderr, ...details});
        const cancelled = () => errorFor('build-cancelled', `${executable}: The operation was aborted`);
        if (signal?.aborted) { reject(cancelled()); return; }
        try {
            child = spawn(executable, args, {cwd, shell: false, detached: processGroup, stdio: ['ignore', 'pipe', 'pipe']});
        } catch (error) {
            reject(errorFor('toolchain-unavailable', `${executable}: ${error.message}`));
            return;
        }

        // Settle only after close, so the caller still owns its workspace while
        // the driver and its inherited output streams are shutting down.
        const stop = error => {
            if (failure) return;
            failure = error;
            if (processGroup && child.pid) {
                try { process.kill(-child.pid, 'SIGKILL'); return; }
                catch (cause) { if (cause.code === 'ESRCH') return; }
            }
            child.kill('SIGKILL');
        };
        const abort = () => stop(cancelled());
        const timer = setTimeout(() => stop(
            errorFor('build-timeout', `${executable} exceeded ${timeoutMs} ms`)), timeoutMs);
        const collect = stream => chunk => {
            if (failure) return;
            bytes += chunk.length;
            if (bytes > 1024 * 1024) {
                const label = cross ? 'Cross compiler' : 'C toolchain';
                stop(new BuildError('build-output-limit', label + ' output exceeded 1 MiB', {command}));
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
            signal?.removeEventListener('abort', abort);
            if (cross) command.exitCode = code;
            if (failure) reject(failure);
            else if (cross && killedBy)
                reject(new BuildError('build-cancelled', `${executable} terminated by ${killedBy}`, {command}));
            else if (code !== 0)
                reject(errorFor('build-failed', `${executable} failed (${killedBy || code})${stderr ? `\n${stderr.trim()}` : ''}`, {exitCode: code}));
            else resolve({stdout, stderr});
        });
        signal?.addEventListener('abort', abort, {once: true});
        if (signal?.aborted) abort();
    });
}
