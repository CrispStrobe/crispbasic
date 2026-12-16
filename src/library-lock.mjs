// SPDX-License-Identifier: BSD-3-Clause
// Load the hash-locked BBCSDL libraries (ide/libraries.lock.json) as the
// compiler's `libraries` table for static INSTALL linkage. Reading, hashing
// and detokenizing belong here, outside the independent compiler.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync, constants, fstatSync, openSync, readFileSync, readSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {decodeInterpreterSource} from './detokenize.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function readLibraryLock(path = join(root, 'ide/libraries.lock.json')) {
    const lock = JSON.parse(readFileSync(path, 'utf8'));
    if (lock.schemaVersion !== 1 || !Array.isArray(lock.bbcSDL?.libraries))
        throw new Error('Unexpected library lock format: ' + path);
    const ide = JSON.parse(readFileSync(join(root, 'ide/upstream.lock.json'), 'utf8')).bbcSDL;
    if (lock.bbcSDL.commit !== ide.commit || lock.bbcSDL.repository !== ide.repository)
        throw new Error('The library lock must name the IDE lock\'s BBCSDL commit');
    return lock;
}

function readLockedLibrary(filename, entry) {
    const mismatch = () => new Error(`Library SHA-256/size mismatch: ${entry.path}`);
    const file = openSync(filename, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
        const info = fstatSync(file);
        if (!info.isFile() || info.size !== entry.bytes) throw mismatch();
        const bytes = Buffer.allocUnsafe(info.size);
        for (let offset = 0; offset < bytes.length;) {
            const count = readSync(file, bytes, offset, bytes.length - offset, offset);
            if (!count) throw mismatch();
            offset += count;
        }
        if (readSync(file, Buffer.alloc(1), 0, 1, bytes.length)) throw mismatch();
        return bytes;
    } finally { closeSync(file); }
}

/**
 * Libraries for compileSource({libraries}). Exactly one source:
 * - checkout: a BBCSDL Git checkout; the blobs are read at the locked commit;
 * - directory: a lib folder (for example the reference's @lib$) whose files
 *   must match the lock byte for byte.
 * Every file is checked against its locked size and SHA-256.
 */
export function loadLockedLibraries({checkout = null, directory = null, lock = readLibraryLock()} = {}) {
    if ((checkout === null) === (directory === null)) throw new TypeError('pass exactly one of checkout or directory');
    const libraries = {};
    for (const entry of lock.bbcSDL.libraries) {
        const bytes = checkout !== null
            ? execFileSync('git', ['-C', checkout, 'show', `${lock.bbcSDL.commit}:${entry.path}`],
                {maxBuffer: 16 << 20, stdio: ['ignore', 'pipe', 'pipe']})
            : readLockedLibrary(join(directory, entry.install), entry);
        if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256)
            throw new Error(`Library SHA-256/size mismatch: ${entry.path}`);
        libraries['@lib$/' + entry.install] = {filename: entry.path, sha256: entry.sha256,
            source: decodeInterpreterSource(new Uint8Array(bytes), {filename: entry.path})};
    }
    return libraries;
}
