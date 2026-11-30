// Exercise the actual workflow conditions, including a dispatch against a
// valid version tag. No workflow or release is dispatched by these tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const workflow = readFileSync(new URL('../workflows/ci.yml', import.meta.url), 'utf8');
const releaseParts = workflow.split(/^  release:[ \t]*$/m);
assert.equal(releaseParts.length, 2, 'exactly one release job');
const release = releaseParts[1].split(/^  [\w-]+:[ \t]*$/m)[0];
const publishParts = release.split(/^      - name: Publish the release[ \t]*$/m);
assert.equal(publishParts.length, 2, 'exactly one publication step');
const publish = publishParts[1].split(/^      - /m)[0];

function condition(block, indent) {
    const match = block.match(new RegExp(`^ {${indent}}if: \\$\\{\\{ (.+) \\}\\}$`, 'm'));
    assert.ok(match, 'a single-line workflow condition is present');
    const expression = match[1];
    // These gates use only boolean operators, string comparisons and the
    // three context fields below, whose semantics agree in Actions and JS.
    // Refuse syntax outside that subset so this cannot silently become an
    // incomplete evaluator if the workflow changes to use Actions functions.
    const unsupported = expression.replace(/github\.(?:event_name|ref_type)|inputs\.release_dry_run|'[^']*'|[\s()&|=!]/g, '');
    assert.equal(unsupported, '', 'workflow condition stays in the tested boolean subset');
    return context => Boolean(runInNewContext(expression, context, {timeout: 100}));
}

const stage = condition(release, 4);
const publishRelease = condition(publish, 8);
const cases = [
    {name: 'branch push', event: 'push', ref: 'branch', staged: false, published: false},
    {name: 'release tag push', event: 'push', ref: 'tag', staged: true, published: true},
    {name: 'pull request', event: 'pull_request', ref: 'branch', staged: false, published: false},
    {name: 'other event on a tag', event: 'repository_dispatch', ref: 'tag', dry: true, staged: false, published: false},
    ...['branch', 'tag'].flatMap(ref => [
        {name: `dispatch on ${ref}, input omitted`, event: 'workflow_dispatch', ref, staged: false, published: false},
        {name: `dispatch on ${ref}, dry run false`, event: 'workflow_dispatch', ref, dry: false, staged: false, published: false},
        {name: `dispatch on ${ref}, dry run true`, event: 'workflow_dispatch', ref, dry: true, staged: true, published: false}
    ])
];

for (const item of cases) {
    test(`release event policy: ${item.name}`, () => {
        const context = {github: {event_name: item.event, ref_type: item.ref},
            inputs: item.dry === undefined ? {} : {release_dry_run: item.dry}};
        assert.equal(stage(context), item.staged, 'release job selection');
        assert.equal(publishRelease(context), item.published, 'publication step selection');
    });
}

// Follow the actual job gates and dependency, rather than a second selector.
// This is the fixed boolean/string subset used by these qualification gates;
// future syntax outside it must fail rather than silently change the model.
test('qualification labels select the required WASM prerequisite and requested jobs', () => {
    const jobNames = ['native', 'wasm', 'portable-cli', 'compiled-boards', 'macos-compiler'];
    const blocks = Object.fromEntries(jobNames.map(name => {
        const parts = workflow.split(new RegExp(`^  ${name}:[ \\t]*$`, 'm'));
        assert.equal(parts.length, 2, `exactly one ${name} job`);
        return [name, parts[1].split(/^  [\w-]+:[ \t]*$/m)[0]];
    }));
    const dependency = blocks['compiled-boards'].match(/^    needs: ([\w-]+)[ \t]*$/m);
    assert.equal(dependency?.[1], 'wasm', 'boards consume the actual WASM prerequisite');
    const gates = Object.fromEntries(jobNames.map(name => {
        const match = blocks[name].match(/^    if: \$\{\{ (.+) \}\}$/m);
        assert.ok(match, `${name} has one explicit selection condition`);
        const expression = match[1].replaceAll('github.event.pull_request.labels.*.name', 'labelNames');
        const unsupported = expression.replace(
            /github\.(?:event_name|ref_type|event\.(?:action|label\.name))\b|labelNames|contains|'[^']*'|[\s(),&|=!]/g, '');
        assert.equal(unsupported, '', `${name} condition stays in the tested subset`);
        return [name, context => Boolean(runInNewContext(expression, context, {timeout: 100}))];
    }));
    assert.match(blocks['macos-compiler'], /^    needs: wasm\s*$/m,
        'Darwin native builds use this revision\'s independent WASM reference');
    const none = [false, false, false, false, false];
    const hardware = [false, true, false, true, false];
    const compiler = [true, true, true, false, true];
    const all = [true, true, true, true, true];
    const selections = [
        {name: 'hardware-only synchronize', labels: ['ci:hardware'], action: 'synchronize', want: hardware},
        {name: 'new hardware label', labels: ['ci:hardware'], action: 'labeled', label: 'ci:hardware', want: hardware},
        {name: 'hardware label on a compiler-labelled PR', labels: ['ci:compiler', 'ci:hardware'],
            action: 'labeled', label: 'ci:hardware', want: hardware},
        {name: 'unlabelled PR', labels: [], action: 'opened', want: none},
        {name: 'ordinary branch push', event: 'push', labels: [], want: none},
        {name: 'unrelated new label', labels: ['ci:full', 'ci:hardware', 'documentation'],
            action: 'labeled', label: 'documentation', want: none},
        {name: 'compiler-only synchronize', labels: ['ci:compiler'], action: 'synchronize', want: compiler},
        {name: 'new compiler label', labels: ['ci:compiler'], action: 'labeled', label: 'ci:compiler', want: compiler},
        {name: 'full synchronize', labels: ['ci:full'], action: 'synchronize', want: all},
        {name: 'new full label', labels: ['ci:full'], action: 'labeled', label: 'ci:full', want: all},
        {name: 'release tag push', event: 'push', ref: 'tag', labels: [], want: all},
        {name: 'manual qualification', event: 'workflow_dispatch', labels: [], want: all}
    ];
    for (const item of selections) {
        const context = {
            github: {event_name: item.event || 'pull_request', ref_type: item.ref || 'branch',
                event: {action: item.action || '', label: {name: item.label || ''}}},
            labelNames: item.labels,
            contains: (values, value) => values.includes(value)
        };
        const selected = Object.fromEntries(jobNames.map(name => [name, gates[name](context)]));
        assert.deepEqual(jobNames.map(name => selected[name]), item.want, item.name);
        assert.equal(selected['compiled-boards'] && selected[dependency[1]], item.want[3],
            `${item.name}: selected boards can actually run after their dependency`);
        assert.equal(selected['macos-compiler'] && selected.wasm, item.want[4],
            `${item.name}: native Darwin builds can use their independent oracle`);
    }
});
