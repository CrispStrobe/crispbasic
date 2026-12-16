// SPDX-License-Identifier: BSD-3-Clause
import {lstat, mkdir, mkdtemp, open, realpath, rm, stat, unlink} from 'node:fs/promises';
import path from 'node:path';

// Resolve existing directory aliases even when the output file does not exist
// yet. Comparing path.resolve() alone misses e.g. output-dir -> source-dir.
export async function canonicalPath(filename) {
    try { return await realpath(filename); }
    catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const parent = path.dirname(filename);
        if (parent === filename) return filename;
        return path.join(await canonicalPath(parent), path.basename(filename));
    }
}

export async function sameFile(first, second) {
    if (await canonicalPath(first) === await canonicalPath(second)) return true;
    try {
        const [a, b] = await Promise.all([stat(first), stat(second)]);
        return a.dev === b.dev && a.ino === b.ino;
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return false;
    }
}

export async function assertDistinctArtifactPaths(inputs, destinations, inputMessage) {
    const seen = [];
    for (const destination of destinations) {
        for (const input of inputs) {
            if (await sameFile(input, destination)) throw new TypeError(inputMessage);
        }
        for (const other of seen) {
            if (await sameFile(other, destination)) throw new TypeError('Compiler artifact paths must be distinct');
        }
        seen.push(destination);
    }
}

export async function isWithinCompilerTree(filename, directory) {
    const relative = path.relative(await canonicalPath(directory), await canonicalPath(filename));
    return relative === '' ||
        (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

async function reserveWorkspace(lock) {
    let claim;
    try { claim = await open(lock, 'wx', 0o600); }
    catch (error) { if (error.code === 'EEXIST') return null; throw error; }
    let identity;
    try { identity = await claim.stat({bigint: true}); }
    catch (error) { await claim.close(); throw error; }
    return async () => {
        try {
            const current = await lstat(lock, {bigint: true});
            if (current.dev === identity.dev && current.ino === identity.ino) await unlink(lock);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        finally { await claim.close(); }
    };
}

async function overlapsScratch(parent, destinations, scratch, scratchTree) {
    // A dangling scratch symlink can still redirect a compiler's first write.
    for (const filename of [...scratch, ...(scratchTree ? [scratchTree] : [])]) {
        try {
            const state = await lstat(path.join(parent, filename));
            if (state.isSymbolicLink() || (state.isFile() && state.nlink > 1)) return true;
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    for (const destination of destinations) {
        if (scratchTree && await isWithinCompilerTree(destination, path.join(parent, scratchTree))) return true;
        for (const filename of scratch) {
            if (await sameFile(destination, path.join(parent, filename))) return true;
        }
    }
    return false;
}

/** Reserve reusable scratch files for one build and isolate concurrent builds. */
export async function compilerWorkspace({buildDirectory, output, destinations, scratch, scratchTree, prefix}) {
    const parent = buildDirectory ? path.resolve(buildDirectory) : path.dirname(output);
    await mkdir(parent, {recursive: true});
    if (buildDirectory) {
        const lock = path.join(await realpath(parent), '.crispbasic-workspace-lock');
        for (const destination of destinations) {
            if (await sameFile(destination, lock))
                throw new TypeError('Compiler output overlaps the retained workspace lock: ' + destination);
        }
        const release = await reserveWorkspace(lock);
        if (release) {
            try {
                if (!await overlapsScratch(parent, destinations, scratch, scratchTree))
                    return {work: parent, release};
            } catch (error) {
                await release();
                throw error;
            }
            await release();
        }
    }
    const work = await mkdtemp(path.join(parent, prefix));
    return {work, release: buildDirectory ? undefined : () => rm(work, {recursive: true, force: true})};
}
