#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Execute the portable source suite from the exact package Brickwright takes.
// Keep this exclusion contract aligned with Brickwright's
// scripts/lib/crispbasic-vendor.mjs; do not add CI files to the consumer copy.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const {values} = parseArgs({options: {ref: {type: 'string', default: 'HEAD'}}, strict: true});
const git = (dir, args, encoding = 'utf8') => execFileSync('git', ['-C', dir, ...args],
    {encoding, maxBuffer: 256 << 20});
const tree = git(repo, ['rev-parse', '--verify', '--end-of-options', values.ref + '^{tree}']).trim();
const excluded = ['.github/', 'tools/'];
const files = new Map(git(repo, ['ls-tree', '-r', '-z', tree]).split('\0').filter(Boolean).flatMap(row => {
    const tab = row.indexOf('\t');
    const [mode, type, oid] = row.slice(0, tab).split(' ');
    const path = row.slice(tab + 1);
    assert.equal(type, 'blob', `${path} must be an ordinary Git file`);
    if (excluded.some(prefix => path.startsWith(prefix))) return [];
    assert.ok(['100644', '100755'].includes(mode), `${path} has an unsupported mode ${mode}`);
    return [[path, {mode, oid}]];
}));

const output = mkdtempSync(join(tmpdir(), 'crispbasic-vendor-export-'));
try {
    for (const [path, entry] of files) {
        const dest = join(output, path);
        mkdirSync(dirname(dest), {recursive: true});
        writeFileSync(dest, git(repo, ['cat-file', 'blob', entry.oid], 'buffer'));
        chmodSync(dest, entry.mode === '100755' ? 0o755 : 0o644);
    }
    // The corpus tests intentionally inspect tracked BASIC files. An index
    // models the consumer's tracked package without committing or publishing.
    git(output, ['init', '--quiet']);
    git(output, ['add', '--force', '--all']);
    const indexed = new Map(git(output, ['ls-files', '--stage', '-z']).split('\0').filter(Boolean).map(row => {
        const tab = row.indexOf('\t');
        return [row.slice(tab + 1), row.slice(0, tab)];
    }));
    assert.equal(indexed.size, files.size, 'the index contains exactly the export');
    for (const [path, {mode, oid}] of files) {
        assert.equal(indexed.get(path), `${mode} ${oid} 0`, `${path} preserves its Git blob and mode`);
    }
    const run = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test'],
        {cwd: output, env: process.env, encoding: 'utf8', maxBuffer: 32 << 20});
    process.stdout.write(run.stdout || '');
    process.stderr.write(run.stderr || '');
    if (run.error) throw run.error;
    const exitCode = run.status ?? 1;
    console.log('Vendor export receipt: ' + JSON.stringify({schemaVersion: 1, sourceTree: tree,
        excludedPrefixes: excluded, verifiedFiles: indexed.size, command: ['npm', 'test'], exitCode}));
    process.exitCode = exitCode;
} finally {
    rmSync(output, {recursive: true, force: true});
}
