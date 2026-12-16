// SPDX-License-Identifier: BSD-3-Clause
import {link, lstat, mkdir, mkdtemp, rename, rm, rmdir} from 'node:fs/promises';
import {dirname, join} from 'node:path';

/** Stage beside the destination so publication stays on the same filesystem. */
export async function publishArtifact(destination, {overwrite, checkOutput}, writeArtifact) {
    const parent = dirname(destination);
    await mkdir(parent, {recursive: true});
    const staging = await mkdtemp(join(parent, '.crispbasic-output-'));
    const artifact = join(staging, 'artifact');
    try {
        const result = await writeArtifact(artifact);
        await checkOutput();
        if (overwrite) await rename(artifact, destination);
        else {
            try { await link(artifact, destination); }
            catch (error) {
                if (error.code !== 'EEXIST') throw error;
                const exists = new Error(`Output already exists: ${destination}; use --force to replace it.`, {cause: error});
                exists.code = error.code;
                throw exists;
            }
        }
        return result;
    } finally { await rm(staging, {recursive: true, force: true}); }
}

async function entryState(filename) {
    try { return await lstat(filename, {bigint: true}); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function sameEntry(left, right) {
    if (!left || !right) return left === right;
    return left.dev === right.dev && left.ino === right.ino && left.mode === right.mode &&
        left.size === right.size && left.mtimeNs === right.mtimeNs;
}

/** Stage the complete set and publish the primary artifact last.
 * Backups support rollback when a replacement fails during this operation.
 */
export async function publishArtifactSet(products, {checkOutput, signal}) {
    const parent = dirname(products[0].destination);
    if (products.some(({destination}) => dirname(destination) !== parent))
        throw new TypeError('Artifact set outputs must share a directory');
    const check = async () => {
        if (signal?.aborted) throw Object.assign(new Error('Build cancelled before output publication completed'),
            {code: 'build-cancelled'});
        await checkOutput();
    };
    await check();
    const staging = await mkdtemp(join(parent, '.crispbasic-output-'));
    const records = products.map((product, index) => ({...product,
        artifact: join(staging, `artifact-${index}.tmp`), backup: join(staging, `original-${index}.bak`)}));
    const changes = [];
    try {
        for (const record of records) {
            record.original = await entryState(record.destination);
            if (record.original && !record.original.isFile() && !record.original.isSymbolicLink())
                throw new Error('Artifact destination must be a regular file or symlink: ' + record.destination);
        }
        for (const record of records) {
            record.result = await record.writeArtifact(record.artifact, record.original);
            record.staged = await entryState(record.artifact);
        }
        for (const record of [...records.slice(1), records[0]]) {
            await check();
            if (!sameEntry(await entryState(record.destination), record.original))
                throw Object.assign(new Error('Artifact output changed before publication: ' + record.destination),
                    {code: 'output-changed'});
            if (record.original) await rename(record.destination, record.backup);
            changes.push(record);
            await rename(record.artifact, record.destination);
        }
        await check();
    } catch (error) {
        const diagnostics = [];
        for (const record of changes.reverse()) {
            try {
                const state = await entryState(record.destination);
                if (state && !sameEntry(state, record.staged)) {
                    if (record.original) throw new Error('Another writer replaced this output during publication');
                    continue;
                }
                if (record.original) await rename(record.backup, record.destination);
                else if (state) await rm(record.destination);
            } catch (cause) {
                diagnostics.push({path: record.destination, backup: record.original ? record.backup : null, message: cause.message});
            }
        }
        if (diagnostics.length) {
            throw Object.assign(new Error('Artifact publication could not restore every output. Recovery files are in ' + staging,
                {cause: error}), {code: 'output-rollback-failed', diagnostics, rollbackErrors: diagnostics});
        }
        throw error;
    } finally {
        for (const record of records) await rm(record.artifact, {force: true}).catch(() => {});
        // An unsuccessful rollback may leave originals in the staging directory.
        await rmdir(staging).catch(() => {});
    }
    const retainedBackups = [];
    for (const record of records) {
        if (!record.original) continue;
        try { await rm(record.backup); }
        catch { retainedBackups.push(record.backup); }
    }
    await rmdir(staging).catch(() => {});
    return {artifacts: records.map(record => record.result), retainedBackups};
}
