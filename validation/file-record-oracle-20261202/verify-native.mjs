// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createNativeSession} from '../../src/native-session.mjs';
import {fileRecordCases} from '../../tests/compiler-file-record-corpus.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const executable = process.env.CRISP_BASIC_TEST_NATIVE_EXECUTABLE || join(root, '.build/crispbasic-native');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const receipt = JSON.parse(await readFile(join(dirname(executable), 'native-build.json'), 'utf8'));
const lock = JSON.parse(await readFile(join(root, 'upstream.lock.json'), 'utf8'));
const binarySha256 = sha256(await readFile(executable));
assert.equal(receipt.upstreamCommit, lock.bbcSDL.commit);
assert.equal(receipt.binarySha256, binarySha256);
const results = [];
for (const fixture of fileRecordCases) {
    const dir = await mkdtemp(join(tmpdir(), 'record-oracle-'));
    const path = join(dir, 'record.bin');
    const session = createNativeSession({executable, timeoutMs: 5000, maxOutputBytes: 1024 * 1024});
    try {
        if (fixture.seed !== undefined) await writeFile(path, fixture.seed);
        const reference = await session.run(fixture.source.replaceAll('@FILE@', path), {filename: 'records.bas'});
        const bytes = await readFile(path).catch(error => error.code === 'ENOENT' ? undefined : Promise.reject(error));
        assert.equal(reference.status, fixture.error ? 'error' : 'completed', JSON.stringify(reference));
        if (fixture.error) {
            assert.equal(reference.error.code, fixture.error);
            assert.equal(reference.error.line, fixture.errorLine);
        }
        assert.equal(reference.text, fixture.output);
        if (fixture.bytes !== undefined) assert.deepEqual(bytes, fixture.bytes);
        else if (fixture.seed !== undefined) assert.deepEqual(bytes, fixture.seed);
        results.push({
            name: fixture.name, status: 'passed', sourceSha256: sha256(fixture.source),
            output: reference.text, fileBytes: bytes?.length,
            fileSha256: bytes && sha256(bytes), error: reference.error
        });
    } finally {
        await session.dispose();
        await rm(dir, {recursive: true, force: true});
    }
}
const observation = {upstream: lock.bbcSDL.commit, binarySha256, results};
if (process.argv[2]) await writeFile(resolve(process.argv[2]), JSON.stringify(observation, null, 2) + '\n');
console.log(JSON.stringify({total: results.length, passed: results.length, binarySha256}));
