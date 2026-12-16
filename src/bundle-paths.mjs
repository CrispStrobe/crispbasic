// SPDX-License-Identifier: BSD-3-Clause
import path from 'node:path';

/** Compare already-canonical filesystem paths using their host path rules.
 * Runtime/archive resource names remain POSIX strings; filesystem realpaths
 * use platform separators, drive letters and UNC roots. Resolve symlinks
 * before this check. The directory itself is not an ordinary child file.
 */
export function isFileWithinDirectory(directory, filename, paths = path) {
    if (!paths.isAbsolute(directory) || !paths.isAbsolute(filename)) return false;
    const relative = paths.relative(directory, filename);
    return relative !== '' && relative !== '..' &&
        !relative.startsWith('..' + paths.sep) && !paths.isAbsolute(relative);
}

/** Register validated virtual paths after any target-specific normalization. */
export function createBundlePathIndex() {
    const files = new Set(), directories = new Set();
    return name => {
        if (files.has(name)) return 'duplicate';
        if (directories.has(name)) return 'conflict';
        const parents = [];
        for (let slash = name.lastIndexOf('/'); slash > 0; slash = name.lastIndexOf('/', slash - 1)) {
            const parent = name.slice(0, slash);
            if (files.has(parent)) return 'conflict';
            if (directories.has(parent)) break;
            parents.push(parent);
        }
        files.add(name);
        for (const parent of parents) directories.add(parent);
        return null;
    };
}
