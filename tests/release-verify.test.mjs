// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {verifyRelease} from '../scripts/verify-release.mjs';

const requiredFiles = ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'README.md', 'COMPILER.md',
    'PLATFORM-SUPPORT.md', 'index.mjs', 'browser.mjs', 'bin/crispbasic.mjs', 'src/compiler/index.mjs'];

async function fixture(t, changes = {}) {
    const root = await mkdtemp(path.join(tmpdir(), 'crispbasic release-verify-'));
    t.after(() => rm(root, {recursive: true, force: true}));
    const pkg = {name: 'release-fixture', version: '0.2.0', license: 'BSD-3-Clause', type: 'module',
        main: './index.mjs', bin: {crispbasic: './bin/crispbasic.mjs'},
        exports: {'.': './index.mjs', './host': './src/host.mjs'}, ...changes};
    for (const file of [...requiredFiles, 'src/host.mjs']) {
        await mkdir(path.dirname(path.join(root, file)), {recursive: true});
        await writeFile(path.join(root, file), 'fixture\n');
    }
    await writeFile(path.join(root, 'package.json'), JSON.stringify(pkg));
    return {root, pkg};
}

function initializeGit(root) {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], {encoding: 'utf8', stdio: 'pipe'});
    git('init');
    git('add', '.');
    git('-c', 'user.name=Release Verification Tests', '-c', 'user.email=tests@example.invalid',
        '-c', 'commit.gpgsign=false', 'commit', '-m', 'Fixture baseline');
}

test('verifyRelease validates package metadata, legal docs, and npm pack tarball cleanliness', async () => {
    const report = await verifyRelease();
    assert.equal(report.status, 'passed', JSON.stringify(report.errors));
    assert.equal(report.license, 'BSD-3-Clause');
    assert.ok(report.pack && report.pack.entryCount > 20);
    assert.equal(report.errors.length, 0);
    assert.equal(report.scope, 'source-package-inventory');
    assert.equal(report.lifecycleScripts, 'disabled');
});

test('verifyRelease catches mismatched expectedVersion cleanly', async () => {
    const report = await verifyRelease({expectedVersion: '99.99.99'});
    assert.equal(report.status, 'failed');
    assert.ok(report.errors.some(e => e.includes('99.99.99')));
});

test('npm exclusions cannot hide advertised exports or required release documents', async t => {
    const {root} = await fixture(t);
    const excluded = ['src/host.mjs', 'COMPILER.md', 'PLATFORM-SUPPORT.md', 'CHANGELOG.md'];
    await writeFile(path.join(root, 'CHANGELOG.md'), '# Changelog\n');
    await writeFile(path.join(root, '.npmignore'), excluded.join('\n') + '\n');
    const report = await verifyRelease({root});
    assert.equal(report.status, 'failed');
    for (const file of excluded) assert.ok(report.errors.includes(`npm pack tarball missing required entry: ${file}`),
        JSON.stringify(report.errors));
});

test('conditional export arrays and blocked null exports preserve their package file requirements', async t => {
    const {root} = await fixture(t, {exports: {'.': {import: './index.mjs', default: './browser.mjs'},
        './host': [null, './src/host.mjs'], './blocked': null}});
    assert.equal((await verifyRelease({root})).status, 'passed');
});

test('invalid package references fail as diagnostics instead of escaping the root or throwing', async t => {
    const {root} = await fixture(t, {main: '../outside.mjs', bin: {bad: 42},
        exports: {'.': './index.mjs', './outside': './src/../../outside.mjs', './invalid': true}});
    const report = await verifyRelease({root});
    assert.equal(report.status, 'failed');
    for (const value of ['../outside.mjs', '42', './src/../../outside.mjs', 'true'])
        assert.ok(report.errors.some(error => error.includes('package-relative file') && error.includes(value)),
            JSON.stringify(report.errors));
});

test('main and bin files must exist and contain bytes before packaging', async t => {
    const {root} = await fixture(t);
    await rm(path.join(root, 'index.mjs'));
    await writeFile(path.join(root, 'bin/crispbasic.mjs'), '');
    const report = await verifyRelease({root});
    assert.equal(report.status, 'failed');
    assert.ok(report.errors.includes('package.json referenced file missing or empty: ./index.mjs'));
    assert.ok(report.errors.includes('package.json referenced file missing or empty: ./bin/crispbasic.mjs'));
    assert.ok(report.errors.includes('npm pack tarball required entry is empty: bin/crispbasic.mjs'));
});

test('nested environment files cannot enter an otherwise valid npm package', async t => {
    const {root} = await fixture(t);
    await writeFile(path.join(root, 'src/.env.local'), 'DUMMY=fixture\n');
    const report = await verifyRelease({root});
    assert.equal(report.status, 'failed');
    assert.ok(report.errors.includes('npm pack tarball includes forbidden path: src/.env.local'));
});

test('verification does not execute package hooks, mutate metadata, or leave an archive in the checkout', async t => {
    const {root} = await fixture(t, {scripts: {prepack: 'node mutate.cjs', prepare: 'node mutate.cjs', postpack: 'node mutate.cjs'}});
    await writeFile(path.join(root, 'mutate.cjs'),
        "require('node:fs').writeFileSync('HOOK_RAN', 'unexpected mutation');\n");
    const before = await readFile(path.join(root, 'package.json'));
    const report = await verifyRelease({root});
    assert.equal(report.status, 'passed', JSON.stringify(report.errors));
    assert.equal(report.lifecycleScripts, 'disabled');
    assert.deepEqual(await readFile(path.join(root, 'package.json')), before);
    assert.ok(!(await readdir(root)).includes('HOOK_RAN'));
    assert.ok(!(await readdir(root)).some(file => file.endsWith('.tgz')));
});

test('requested git cleanliness accepts a clean checkout and rejects untracked source changes', async t => {
    const {root} = await fixture(t);
    initializeGit(root);
    const clean = await verifyRelease({root, requireCleanGit: true});
    assert.equal(clean.status, 'passed', JSON.stringify(clean.errors));
    assert.equal(clean.gitClean, true);
    await writeFile(path.join(root, 'untracked.txt'), 'uncommitted source\n');
    const dirty = await verifyRelease({root, requireCleanGit: true});
    assert.equal(dirty.status, 'failed');
    assert.equal(dirty.gitClean, false);
    assert.ok(dirty.errors.some(error => error.includes('git working tree is dirty:') && error.includes('untracked.txt')));
});

test('requested git cleanliness fails closed outside a repository', async t => {
    const {root} = await fixture(t);
    const report = await verifyRelease({root, requireCleanGit: true});
    assert.equal(report.status, 'failed');
    assert.equal(report.gitClean, false);
    assert.ok(report.errors.some(error => error.includes('cannot verify clean git working tree')));
});
