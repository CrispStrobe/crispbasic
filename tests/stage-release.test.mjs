// The release staging authenticates every asset before writing and produces
// a fixed layout with SHA256SUMS. A synthetic build stands in for Emscripten
// output here; CI's release dry run stages the real one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {releaseFiles, stageRelease} from '../scripts/stage-release.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(repo, 'upstream.lock.json'), 'utf8')).bbcSDL;
const toolchain = JSON.parse(readFileSync(join(repo, 'wasm/toolchain.lock.json'), 'utf8')).emscripten;

function fakeBuild(t) {
    const dir = mkdtempSync(join(tmpdir(), 'crispbasic-release-'));
    t.after(() => rmSync(dir, {recursive: true, force: true}));
    const from = join(dir, 'wasm');
    mkdirSync(join(from, 'licenses'), {recursive: true});
    const module = Buffer.from('export default 1;\n');
    const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
    writeFileSync(join(from, 'crispbasic.mjs'), module);
    writeFileSync(join(from, 'crispbasic.wasm'), wasm);
    writeFileSync(join(from, 'build.json'), JSON.stringify({upstreamCommit: lock.commit,
        moduleSha256: sha256(module), wasmSha256: sha256(wasm)}));
    copyFileSync(join(repo, 'native/BBCSDL-LICENSE.txt'), join(from, 'BBCSDL-LICENSE.txt'));
    for (const n of toolchain.notices) copyFileSync(join(repo, n.path), join(from, 'licenses', basename(n.path)));
    return {from, out: join(dir, 'assets')};
}

test('a valid build stages the fixed layout with matching SHA256SUMS', t => {
    const {from, out} = fakeBuild(t);
    const {files, sums} = stageRelease({from, out, tag: 'v' + pkg.version});
    assert.deepEqual([...files].sort(), [...releaseFiles()].sort());
    assert.deepEqual(readdirSync(out).sort(), [...releaseFiles()].sort());
    const lines = sums.trim().split('\n');
    assert.equal(lines.length, files.length - 1, 'every asset but SHA256SUMS itself is summed');
    for (const line of lines) {
        const [digest, name] = line.split('  ');
        assert.equal(sha256(readFileSync(join(out, name))), digest, name);
    }
});

test('a tampered binary, a wrong licence or a mismatched tag is refused before writing', t => {
    const {from, out} = fakeBuild(t);
    writeFileSync(join(from, 'crispbasic.wasm'), Buffer.from([0, 97, 115, 109, 1, 0, 0, 1]));
    assert.throws(() => stageRelease({from, out}), /crispbasic\.wasm SHA-256/);
    const second = fakeBuild(t);
    writeFileSync(join(second.from, 'BBCSDL-LICENSE.txt'), 'not the upstream notice\n');
    assert.throws(() => stageRelease(second), /BBCSDL licence/);
    const third = fakeBuild(t);
    assert.throws(() => stageRelease({...third, tag: 'v9.9.9'}), /does not match package.json version/);
    for (const d of [out, second.out, third.out]) assert.throws(() => readdirSync(d), /ENOENT/);
});
