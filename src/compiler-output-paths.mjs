// SPDX-License-Identifier: BSD-3-Clause
import {lstat, mkdir, mkdtemp, realpath, stat} from 'node:fs/promises';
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

/** Keep an explicit build directory reusable when its scratch names are free. */
export async function compilerWorkspace({buildDirectory, output, destinations, scratch, scratchTree, prefix}) {
    const parent = buildDirectory ? path.resolve(buildDirectory) : path.dirname(output);
    await mkdir(parent, {recursive: true});
    if (buildDirectory) {
        // A dangling scratch symlink can still redirect a compiler's first write.
        for (const filename of [...scratch, ...(scratchTree ? [scratchTree] : [])]) {
            try {
                const state = await lstat(path.join(parent, filename));
                if (state.isSymbolicLink() || (state.isFile() && state.nlink > 1))
                    return mkdtemp(path.join(parent, prefix));
            } catch (error) { if (error.code !== 'ENOENT') throw error; }
        }
        for (const destination of destinations) {
            if (scratchTree && await isWithinCompilerTree(destination, path.join(parent, scratchTree)))
                return mkdtemp(path.join(parent, prefix));
            for (const filename of scratch) {
                if (await sameFile(destination, path.join(parent, filename)))
                    return mkdtemp(path.join(parent, prefix));
            }
        }
        return parent;
    }
    return mkdtemp(path.join(parent, prefix));
}
