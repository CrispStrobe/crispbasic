#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Deterministic release-hygiene gate for CrispBASIC package cuts (Priority 11).
import {execFileSync} from 'node:child_process';
import {access, mkdtemp, readFile, rm, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const DEFAULT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const REQUIRED_DOCS = ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'README.md', 'COMPILER.md', 'PLATFORM-SUPPORT.md'];
const REQUIRED_TARBALL_ENTRIES = [
    'package.json',
    'LICENSE',
    'THIRD-PARTY-NOTICES.md',
    'README.md',
    'index.mjs',
    'browser.mjs',
    'bin/crispbasic.mjs',
    'src/compiler/index.mjs'
];
const FORBIDDEN_TARBALL_PREFIXES = ['.build/', '.git/', 'node_modules/', '.env'];

async function fileExists(p) {
    try {
        const info = await stat(p);
        return info.isFile() && info.size > 0;
    } catch {
        return false;
    }
}

function collectExportTargets(value, out = []) {
    if (typeof value === 'string') {
        out.push(value);
    } else if (value && typeof value === 'object') {
        for (const v of Object.values(value)) collectExportTargets(v, out);
    }
    return out;
}

export async function verifyRelease({
    root = DEFAULT_ROOT,
    expectedVersion = null,
    requireCleanGit = false,
    requireChangelog = false
} = {}) {
    const errors = [];
    const pkgPath = path.join(root, 'package.json');
    const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));

    if (!pkg.name || typeof pkg.name !== 'string') errors.push('package.json missing valid name');
    if (!pkg.version || !SEMVER_RE.test(pkg.version)) errors.push(`package.json invalid semver version: ${pkg.version}`);
    if (expectedVersion && pkg.version !== expectedVersion)
        errors.push(`package.json version ${pkg.version} does not match expected ${expectedVersion}`);
    if (pkg.license !== 'BSD-3-Clause') errors.push(`expected license BSD-3-Clause, got ${pkg.license}`);

    const referencedPaths = new Set();
    if (typeof pkg.main === 'string') referencedPaths.add(pkg.main);
    if (typeof pkg.bin === 'string') referencedPaths.add(pkg.bin);
    else if (pkg.bin && typeof pkg.bin === 'object') {
        for (const v of Object.values(pkg.bin)) referencedPaths.add(v);
    }
    for (const target of collectExportTargets(pkg.exports)) referencedPaths.add(target);

    for (const rel of referencedPaths) {
        const clean = rel.replace(/^\.\//, '');
        if (!(await fileExists(path.join(root, clean))))
            errors.push(`package.json referenced file missing or empty: ${rel}`);
    }

    for (const doc of REQUIRED_DOCS) {
        if (!(await fileExists(path.join(root, doc))))
            errors.push(`required release document missing or empty: ${doc}`);
    }

    let changelogPresent = false;
    const changelogPath = path.join(root, 'CHANGELOG.md');
    try {
        await access(changelogPath);
        changelogPresent = true;
        const changelog = await readFile(changelogPath, 'utf8');
        if (!changelog.trim()) errors.push('CHANGELOG.md is empty');
        if (expectedVersion && !changelog.includes(`## [${expectedVersion}]`) && !changelog.includes('## [Unreleased]'))
            errors.push(`CHANGELOG.md missing section for [${expectedVersion}] or [Unreleased]`);
    } catch {
        if (requireChangelog) errors.push('CHANGELOG.md is required for release cuts');
    }

    let gitClean = null;
    if (requireCleanGit) {
        const status = execFileSync('git', ['-C', root, 'status', '--porcelain=v1'], {encoding: 'utf8'}).trim();
        gitClean = status.length === 0;
        if (!gitClean) errors.push(`git working tree is dirty:\n${status}`);
    }

    const cacheDir = await mkdtemp(path.join(tmpdir(), 'crispbasic-npm-cache-'));
    let packInfo = null;
    try {
        const raw = execFileSync('npm', ['pack', '--dry-run', '--json', '--cache', cacheDir], {
            cwd: root,
            encoding: 'utf8',
            timeout: 60000
        });
        const parsed = JSON.parse(raw);
        const entry = Array.isArray(parsed) ? parsed[0] : parsed;
        const files = (entry?.files || []).map(f => f.path);
        const fileSet = new Set(files);
        for (const req of REQUIRED_TARBALL_ENTRIES) {
            if (!fileSet.has(req)) errors.push(`npm pack tarball missing required entry: ${req}`);
        }
        for (const f of files) {
            for (const bad of FORBIDDEN_TARBALL_PREFIXES) {
                if (f === bad || f.startsWith(bad))
                    errors.push(`npm pack tarball includes forbidden path: ${f}`);
            }
        }
        packInfo = {
            filename: entry?.filename ?? null,
            entryCount: files.length,
            size: entry?.size ?? null,
            unpackedSize: entry?.unpackedSize ?? null
        };
    } catch (err) {
        errors.push(`npm pack --dry-run failed: ${err.message}`);
    } finally {
        await rm(cacheDir, {recursive: true, force: true});
    }

    return {
        schemaVersion: 1,
        status: errors.length === 0 ? 'passed' : 'failed',
        name: pkg.name,
        version: pkg.version,
        license: pkg.license,
        changelogPresent,
        gitClean,
        pack: packInfo,
        errors
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2);
    const json = args.includes('--json');
    const requireCleanGit = args.includes('--require-clean-git');
    const requireChangelog = args.includes('--require-changelog');
    const verIdx = args.indexOf('--version');
    const expectedVersion = verIdx !== -1 ? args[verIdx + 1] : null;
    const report = await verifyRelease({expectedVersion, requireCleanGit, requireChangelog});
    if (json) {
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    } else if (report.status === 'passed') {
        process.stdout.write(`Release gate PASSED: ${report.name}@${report.version} (${report.pack?.entryCount ?? 0} files)\n`);
    } else {
        process.stderr.write(`Release gate FAILED:\n- ${report.errors.join('\n- ')}\n`);
    }
    if (report.status !== 'passed') process.exitCode = 1;
}
