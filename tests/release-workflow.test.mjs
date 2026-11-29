// Exercise the actual workflow conditions, including a dispatch against a
// valid version tag. No workflow or release is dispatched by these tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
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
