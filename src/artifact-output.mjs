// SPDX-License-Identifier: BSD-3-Clause
import {link, mkdir, mkdtemp, rename, rm} from 'node:fs/promises';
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
