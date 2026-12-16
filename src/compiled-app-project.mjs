// SPDX-License-Identifier: BSD-3-Clause
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat, mkdir, open, realpath, rm, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {isFileWithinDirectory} from './bundle-paths.mjs';
import {CompiledAppError, prepareCompiledApp, validateCompiledAppDescriptor} from './compiled-app.mjs';

export const COMPILED_APP_PROJECT_LIMITS = Object.freeze({
    descriptorBytes: 256 * 1024,
    sourceBytes: 4 * 1024 * 1024,
    resourceBytes: 16 * 1024 * 1024,
    totalResourceBytes: 64 * 1024 * 1024
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const failure = (code, message, field) => new CompiledAppError(code, message, {stage: 'inputs', field});

// Read the size observed on the opened regular file. Resource verification
// needs only the length and digest, so it reuses a single chunk buffer.
async function boundedFile(filename, limit, field, hashOnly = false) {
    let handle;
    try {
        const info = await lstat(filename);
        if (!info.isFile() || info.isSymbolicLink())
            throw failure('invalid-app-input', `${field} must be a regular file, not a symlink`, field);
        handle = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
        const opened = await handle.stat();
        if (!opened.isFile()) throw failure('invalid-app-input', `${field} must be a regular file`, field);
        if (opened.size > limit) throw failure('app-input-limit', `${field} exceeds ${limit} bytes`, field);
        const size = opened.size;
        const buffer = Buffer.allocUnsafe(hashOnly ? Math.min(size, 64 * 1024) : size);
        const hash = hashOnly ? createHash('sha256') : null;
        const changedSize = () => failure('app-input-changed', `${field} changed size during read`, field);
        for (let position = 0; position < size;) {
            const offset = hashOnly ? 0 : position;
            const length = Math.min(buffer.length - offset, size - position);
            const {bytesRead} = await handle.read(buffer, offset, length, position);
            if (!bytesRead) throw changedSize();
            hash?.update(buffer.subarray(0, bytesRead));
            position += bytesRead;
        }
        const {bytesRead} = await handle.read(Buffer.alloc(1), 0, 1, size);
        if (bytesRead) {
            if (size === limit) throw failure('app-input-limit', `${field} exceeds ${limit} bytes`, field);
            throw changedSize();
        }
        return hashOnly ? {bytes: size, sha256: hash.digest('hex')} : buffer;
    } catch (error) {
        if (error instanceof CompiledAppError) throw error;
        throw failure('app-input-unavailable', `Cannot read ${field}: ${error.code || error.message}`, field);
    } finally { await handle?.close(); }
}

async function projectFile(root, relative, limit, field, hashOnly) {
    let current = root;
    // Descriptor validation has already rejected absolute paths and . / ..
    // components. Refuse symlink components even when they point into root.
    for (const component of relative.split('/')) {
        current = join(current, component);
        let info;
        try { info = await lstat(current); }
        catch (error) { throw failure('app-input-unavailable', `Cannot read ${field}: ${error.code || error.message}`, field); }
        if (info.isSymbolicLink()) throw failure('invalid-app-input', `${field} contains a symlink`, field);
    }
    let canonical;
    try { canonical = await realpath(current); }
    catch (error) { throw failure('app-input-unavailable', `Cannot resolve ${field}: ${error.code || error.message}`, field); }
    if (!isFileWithinDirectory(root, canonical))
        throw failure('invalid-app-input', `${field} escapes the project directory`, field);
    return boundedFile(canonical, limit, field, hashOnly);
}

function utf8(bytes, field) {
    try { return new TextDecoder('utf-8', {fatal: true, ignoreBOM: false}).decode(bytes); }
    catch { throw failure('invalid-app-encoding', `${field} must contain valid UTF-8 text`, field); }
}

/** Read the descriptor and its exact declared inputs relative to its folder.
 * Digests cover the original file bytes, before UTF-8/Latin-1 preparation. */
export async function prepareCompiledAppProject(descriptorPath, options = {}) {
    if (typeof descriptorPath !== 'string' || !descriptorPath || descriptorPath.includes('\0'))
        throw failure('invalid-app-input', 'Expected a descriptor filename', 'descriptor');
    const filename = resolve(descriptorPath);
    const raw = await boundedFile(filename, COMPILED_APP_PROJECT_LIMITS.descriptorBytes, 'descriptor');
    let input;
    try { input = JSON.parse(utf8(raw, 'descriptor')); }
    catch (error) {
        if (error instanceof CompiledAppError) throw error;
        throw new CompiledAppError('invalid-app-descriptor', 'Application descriptor is not valid JSON',
            {stage: 'descriptor', field: 'descriptor'});
    }
    const descriptor = validateCompiledAppDescriptor(input);
    // Normalization sorts resources, while diagnostics must refer to the
    // array order in the user's original descriptor.
    const resourceIndices = new Map((input.resources ?? []).map((resource, index) => [resource.path, index]));
    const root = await realpath(dirname(filename));
    const sourceBytes = await projectFile(root, descriptor.entry,
        COMPILED_APP_PROJECT_LIMITS.sourceBytes, 'entry');
    const source = utf8(sourceBytes, 'entry');
    const plan = prepareCompiledApp({descriptor, source, host: options.host});
    const resources = [];
    let total = 0;
    for (const resource of descriptor.resources) {
        const index = resourceIndices.get(resource.path);
        const {bytes, sha256} = await projectFile(root, resource.source,
            Math.min(COMPILED_APP_PROJECT_LIMITS.resourceBytes,
                COMPILED_APP_PROJECT_LIMITS.totalResourceBytes - total), `resources[${index}].source`, true);
        if (sha256 !== resource.sha256)
            throw failure('app-resource-integrity', `SHA-256 mismatch for resource ${resource.path}`, `resources[${index}].sha256`);
        total += bytes;
        resources.push({...resource, bytes});
    }
    return {
        ...plan,
        inputs: {
            descriptor: {sha256: digest(raw), bytes: raw.length},
            source: {path: descriptor.entry, sha256: digest(sourceBytes), bytes: sourceBytes.length,
                fileEncoding: 'utf-8', basicEncoding: descriptor.encoding},
            resources
        },
        readiness: {...plan.readiness, resourcesVerified: true}
    };
}

/** Receipt without the large C string. It records emission and input identity;
 * it is not an executable, link receipt or dependency/license inventory. */
export function compiledAppReceipt(plan) {
    const {c, hostHeader, ...receipt} = plan;
    return {...receipt, artifacts: [
        {path: 'program.c', bytes: Buffer.byteLength(c), sha256: digest(c)},
        ...(hostHeader === undefined ? [] : [{path: 'crispbasic-app-host.h',
            bytes: Buffer.byteLength(hostHeader), sha256: digest(hostHeader)}])
    ]};
}

/** Emit to a new directory only. A refusal never replaces existing output or
 * leaves an apparently runnable native package. Resource bytes are not copied. */
export async function emitCompiledAppProject(descriptorPath, outputDirectory, options = {}) {
    if (typeof outputDirectory !== 'string' || !outputDirectory || outputDirectory.includes('\0'))
        throw new CompiledAppError('invalid-app-output', 'Expected a new output directory', {stage: 'output'});
    // Validate every source and resource before creating output.
    const plan = await prepareCompiledAppProject(descriptorPath, options);
    const output = resolve(outputDirectory);
    try { await mkdir(output); }
    catch (error) {
        throw new CompiledAppError('app-output-unavailable',
            `Cannot create a new output directory: ${error.code || error.message}`, {stage: 'output'});
    }
    const receipt = compiledAppReceipt(plan);
    try {
        await writeFile(join(output, 'program.c'), plan.c, {flag: 'wx'});
        if (plan.hostHeader !== undefined)
            await writeFile(join(output, 'crispbasic-app-host.h'), plan.hostHeader, {flag: 'wx'});
        await writeFile(join(output, 'app-plan.json'), JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
    } catch (error) {
        await rm(output, {recursive: true, force: true});
        throw new CompiledAppError('app-output-unavailable', `Cannot emit application C: ${error.code || error.message}`, {stage: 'output'});
    }
    return {...receipt, status: 'c-emitted', outputDirectory: output};
}
