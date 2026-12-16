// SPDX-License-Identifier: BSD-3-Clause
import {realpath, stat} from 'node:fs/promises';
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
