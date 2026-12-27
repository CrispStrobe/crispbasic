// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {changedPaths, scopeFor} from '../scripts/ci-scope.mjs';

const active = paths => Object.entries(scopeFor(paths)).filter(([, run]) => run).map(([name]) => name);
const font = 'experiments/basic-type/';
const full = ['source', 'workflows', 'board', 'compiler', 'node'];
const before = 'a'.repeat(40), after = 'b'.repeat(40);
const push = {before, after};
const pr = {pull_request: {base: {sha: before}, head: {sha: after}}};

test('a change selects only its baseline checks and mixed changes accumulate', () => {
    assert.deepEqual(active(['README.md', 'docs/ci.md', font + 'README.md']), []);
    assert.deepEqual(active([font + 'desktop_sample.py']), ['desktop']);
    assert.deepEqual(active([font + 'layout.py']), ['font', 'desktop', 'node']);
    assert.deepEqual(active([font + 'runner.mjs', 'README.md']), ['font', 'node']);
    assert.deepEqual(active([font + 'build.py']), ['font', 'desktop', 'node']);
    assert.deepEqual(active([font + 'letters.py']), ['font', 'desktop', 'node']);
    assert.deepEqual(active(['.github/tests/auto-merge.test.mjs']), ['workflows', 'node']);
    assert.deepEqual(active(['tests/assembler.test.mjs']), ['source', 'node']);
    for (const file of ['pins.json', 'scripts/sync-board-targets.mjs', 'src/board-target-catalog.mjs'])
        assert.deepEqual(active([file]), ['source', 'board', 'node']);
    for (const file of ['src/compiler/index.mjs', 'new/shared.input'])
        assert.deepEqual(active([file]), ['source', 'compiler', 'node']);
    assert.deepEqual(active(['.github/workflows/ci.yml']), full);
    assert.deepEqual(active([font + 'editor.mjs', 'pins.json', 'src/compiler/index.mjs']),
        ['source', 'board', 'compiler', 'font', 'node']);
});

test('PRs compare the whole branch, pushes compare the entire update, and deletions still count', () => {
    for (const [event, payload, dots] of [['pull_request', pr, '...'], ['push', push, '..']]) {
        const paths = Array.from({length: 310}, (_, i) => 'docs/' + i + '.md');
        paths.push('a\nb.md', 'src/compiler/index.mjs', 'docs/rename.md');
        const change = changedPaths(event, payload, 'branch', args => {
            assert.deepEqual(args, ['diff', '--name-only', '--no-renames', '-z', before + dots + after, '--']);
            return paths.join('\0') + '\0';
        });
        assert.deepEqual(change.paths, paths);
        assert.equal(scopeFor(change.paths).compiler, true);
    }
});

test('manual runs, releases and unavailable comparisons preserve the full baseline', () => {
    const noDiff = () => assert.fail('unexpected diff');
    for (const [event, payload, type] of [
        ['workflow_dispatch', {}, 'branch'], ['push', push, 'tag'],
        ['push', {...push, before: '0'.repeat(40)}, 'branch'], ['pull_request', {}, 'branch']
    ]) assert.deepEqual(active(changedPaths(event, payload, type, noDiff)?.paths), full);
    for (const git of [() => '', () => { throw Error('missing object'); }])
        assert.deepEqual(active(changedPaths('push', push, 'branch', git)?.paths), full);
});

test('all provider checkouts and replays use the same gate, including both board steps', () => {
    const text = readFileSync(new URL('../workflows/ci.yml', import.meta.url), 'utf8');
    const source = text.split('\n  native:')[0].split('\n  source:')[1];
    const steps = source.split(/^      - /m);
    const provider = steps.filter(s => /CrispStrobe\/CrispLib|python3 checkouts\//.test(s));
    assert.ok(provider.length >= 18);
    for (const step of provider) assert.match(step, /if: steps.scope.outputs.compiler == 'true'/);
    const board = steps.filter(s => /bw-board/.test(s));
    assert.equal(board.length, 2);
    for (const step of board) assert.match(step, /if: steps.scope.outputs.board == 'true'/);
});
