// SPDX-License-Identifier: BSD-3-Clause
import {execFileSync} from 'node:child_process';
import {appendFileSync, readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const boardInputs = new Set(['pins.json', 'scripts/sync-board-targets.mjs', 'src/board-target-catalog.mjs',
    'package.json', '.github/workflows/ci.yml', '.github/scripts/ci-scope.mjs']);

// Select the union for mixed changes. Missing comparisons and release/manual
// requests retain all of the package, supplier and compiler checks.
export function scopeFor(paths) {
    const all = !paths?.length;
    const checks = {source: all, workflows: all, board: all, compiler: all, font: false, desktop: false};
    for (const path of paths ?? []) {
        if (/\.md$/i.test(path)) continue;
        if (boardInputs.has(path)) checks.board = true;
        if (path.startsWith('experiments/basic-type/')) {
            const file = path.slice('experiments/basic-type/'.length);
            if (!['desktop_sample.py', 'test_desktop.py', 'Apply-CrispBASIC-Font.command'].includes(file))
                checks.font = true;
            if (['build.py', 'target.json', 'wide.py', 'letters.py', 'string_bank.py', 'screen.py', 'automaton.py',
                'membership.py', 'switches.py', 'exchange.py', 'test_font.py', 'index.html',
                'requirements.txt', 'layout.py', 'desktop_sample.py', 'test_desktop.py',
                'Apply-CrispBASIC-Font.command'].includes(file)) checks.desktop = true;
        } else if (path.startsWith('.github/')) {
            checks.workflows = true;
            if (path === '.github/scripts/check-vendor-export.mjs') checks.source = true;
            if (boardInputs.has(path)) checks.source = checks.compiler = true;
        } else {
            checks.source = true;
            // Keep replays for shared compiler inputs and unknown paths.
            if (!/^(tests|validation|docs|ide|sdl|examples|qualification)\//.test(path) && !boardInputs.has(path))
                checks.compiler = true;
            if (path === 'package.json') checks.compiler = true;
        }
    }
    checks.node = checks.source || checks.workflows || checks.board || checks.font;
    return checks;
}

export function changedPaths(event, payload, refType, git = args =>
    execFileSync('git', args, {encoding: 'utf8', maxBuffer: 64 << 20})) {
    if (refType === 'tag' || !['push', 'pull_request'].includes(event)) return;
    const pr = event === 'pull_request';
    const from = pr ? payload.pull_request?.base?.sha : payload.before;
    const to = pr ? payload.pull_request?.head?.sha : payload.after;
    if (![from, to].every(sha => /^[0-9a-f]{40}$/.test(sha) && !/^0+$/.test(sha))) return;
    // Do not cap the file list at the Actions paths-filter limit. Disabling
    // rename detection includes both the removed and the added path.
    const range = from + (pr ? '...' : '..') + to;
    try {
        const paths = git(['diff', '--name-only', '--no-renames', '-z', range, '--']).split('\0').filter(Boolean);
        if (paths.length) return {range, paths};
    } catch {
        console.warn('Comparison unavailable, retaining full baseline checks');
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const {GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_REF_TYPE, GITHUB_OUTPUT} = process.env;
    const change = changedPaths(GITHUB_EVENT_NAME, JSON.parse(readFileSync(GITHUB_EVENT_PATH)), GITHUB_REF_TYPE);
    const checks = scopeFor(change?.paths);
    console.log('Selected checks', checks);
    for (const [check, selected] of Object.entries(checks)) appendFileSync(GITHUB_OUTPUT, check + '=' + selected + '\n');
    if (change) execFileSync('git', ['diff', '--check', change.range, '--', '*.md'], {stdio: 'inherit'});
}
