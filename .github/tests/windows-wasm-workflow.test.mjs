// SPDX-License-Identifier: BSD-3-Clause
// Execute the actual Windows WASM selection and concurrency expressions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const workflow = readFileSync(new URL('../workflows/windows-wasm.yml', import.meta.url), 'utf8');
const expression = workflow.match(/^    if: \$\{\{ (.+) \}\}$/m)?.[1];
assert.ok(expression, 'the Windows qualification has an explicit gate');
const rewritten = expression.replaceAll('github.event.pull_request.labels.*.name', 'labelNames');
assert.equal(rewritten.replace(
    /github\.(?:event_name|ref_type|event\.(?:action|label\.name|pull_request\.draft))\b|labelNames|contains|'[^']*'|[\s(),&|=!]/g, ''), '',
    'selection uses only the supported boolean subset');
const group = workflow.match(/^  group: (.+)$/m)?.[1];
assert.ok(group, 'qualification has a concurrency group');
function context({event = 'pull_request', action = 'synchronize', labels = [], label = '', draft = false} = {}) {
    return {github: {workflow: 'Windows WASM', ref: 'refs/pull/25/merge', event_name: event,
        event: {action, label: {name: label}, pull_request: {draft}}},
        labelNames: labels, contains: (values, value) => values.includes(value)};
}
function selected(options) {
    return Boolean(runInNewContext(rewritten, context(options), {timeout: 100}));
}
function concurrency(options) {
    const data = context(options);
    return group.replace(/\$\{\{ ([^{}]+) \}\}/g, (_, code) => {
        assert.equal(code.replace(
            /github\.(?:workflow|ref|event_name|event\.(?:action|label\.name))\b|'[^']*'|[\s()&|=!]/g, ''), '');
        return String(runInNewContext(code, data, {timeout: 100}));
    });
}

test('Windows WASM follows every selected commit and ready transition', () => {
    const events = workflow.match(/types: \[([^\]]+)\]/)?.[1].split(',').map(value => value.trim());
    for (const action of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'labeled'])
        assert.ok(events.includes(action), 'workflow receives ' + action);
    for (const label of ['ci:full', 'ci:compiler', 'ci:targets', 'ci:wasm']) {
        for (const action of ['opened', 'synchronize', 'reopened', 'ready_for_review'])
            assert.equal(selected({action, labels: [label]}), true, label + ': ' + action);
        assert.equal(selected({action: 'labeled', label, labels: [label]}), true);
    }
});

test('Windows WASM remains scoped for ordinary pushes, drafts and unrelated labels', () => {
    assert.equal(selected({}), false);
    assert.equal(selected({event: 'push', labels: ['ci:full']}), false);
    assert.equal(selected({labels: ['ci:full'], draft: true}), false);
    assert.equal(selected({action: 'labeled', label: 'documentation', labels: ['ci:full', 'documentation']}), false);
    assert.equal(selected({labels: ['ci:hardware']}), false);
    assert.equal(selected({event: 'workflow_dispatch', draft: true}), true);
});

test('Windows WASM cannot be cancelled by an unrelated label or a branch push', () => {
    const full = concurrency({action: 'labeled', label: 'ci:full'});
    assert.notEqual(full, concurrency({action: 'labeled', label: 'documentation'}));
    assert.notEqual(full, concurrency({action: 'labeled', label: 'ci:targets'}));
    assert.notEqual(concurrency({action: 'labeled', label: 'update'}), concurrency({action: 'synchronize'}));
    assert.notEqual(concurrency({event: 'workflow_dispatch', action: ''}), concurrency({event: 'push', action: ''}));
    assert.equal(concurrency({action: 'synchronize'}), concurrency({action: 'reopened'}),
        'new source revisions supersede earlier source-triggered qualification');
});

test('Windows SDL requires a fresh graphical build through the SDK in a path containing spaces', () => {
    const build = workflow.indexOf('      - name: Build the full SDL WebAssembly host through all three Windows Python entry points');
    const verify = workflow.indexOf('      - name: Verify the full SDL build, tool provenance, input freshness and retained notices');
    assert.ok(build >= 0 && verify > build, 'verify the fresh SDL artifact after its actual build');
    const block = workflow.slice(build, verify);
    assert.match(block, /CRISP_BASIC_SDL_WEB_OUTPUT: \$\{\{ github\.workspace \}\}\/\.build\/windows-sdl evidence & bytes/);
    assert.match(block, /run: node scripts\/build-sdl-web\.mjs/);
    assert.doesNotMatch(block, /continue-on-error|if:|shell:\s*(?:cmd|bash)/,
        'SDL compilation is mandatory and Node owns tool invocation');
    assert.match(workflow.slice(verify), /run: node \.github\/scripts\/verify-windows-sdl-web\.mjs/);
    for (const artifact of ['crispbasic-sdl.js', 'crispbasic-sdl.wasm', 'build.json', 'licenses'])
        assert.ok(workflow.includes('.build/windows-sdl evidence & bytes/' + artifact), 'retain ' + artifact);
    assert.match(workflow, /\.build\/windows-sdl-web-qualification\.json/);
});
