// SPDX-License-Identifier: BSD-3-Clause
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {SDK_BOARDS} from './compiler/sdk-platform.mjs';
import {runWorkspaceTool} from './compiler-workspace-tool.mjs';

export {SDK_COMPILER_TARGETS} from './compiler-target-catalog.mjs';

export async function buildSdkC({sourcePath, target, output, timeoutMs = 600000, signal,
    platformio = process.env.PLATFORMIO, python = process.env.PYTHON || 'python3', emitProject = false, additionalInputs = []}) {
    if (!SDK_BOARDS[target]) throw new TypeError(`Unknown SDK compiler target ${target}`);
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000)
        throw new TypeError('SDK build timeout must be in 1..3600000 milliseconds');
    const script = fileURLToPath(new URL('../scripts/build-sdk-target.py', import.meta.url));
    const args = [script, path.resolve(sourcePath), '--target', target, '-o', path.resolve(output),
        '--timeout-ms', String(timeoutMs), ...(platformio ? ['--platformio', platformio] : []),
        ...(emitProject ? ['--emit-project'] : []),
        ...(process.platform !== 'win32' ? ['--launcher-owns-process-group'] : []),
        ...additionalInputs.flatMap(input => ['--protect-input', path.resolve(input)])];
    const makeError = (code, message, details) => Object.assign(new Error(message), {code, ...details});
    let stdout, stderr, failed = false;
    try {
        ({stdout, stderr} = await runWorkspaceTool(python, args, {signal, timeoutMs: timeoutMs + 10000}, [],
            makeError, {label: 'SDK builder', graceMs: 3000}));
    } catch (error) {
        if (error.code !== 'build-failed') throw error;
        ({stdout, stderr} = error);
        failed = true;
    }
    let result;
    try { result = JSON.parse(stdout); } catch { /* surfaced with process failure */ }
    if (failed || !result || result.status === 'error') {
        const error = makeError(result?.error?.code || 'build-failed',
            result?.error?.message || stderr || 'SDK builder failed without a valid receipt');
        if (result?.error?.diagnostics) error.diagnostics = result.error.diagnostics;
        throw error;
    }
    return result;
}
