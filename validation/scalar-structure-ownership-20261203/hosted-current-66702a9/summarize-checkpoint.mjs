import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {expectedJobs, workflows} from './trusted-policy.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const identity = read('qualification-identity.json');
assert.equal(createHash('sha256').update(readFileSync(join(root, 'trusted-policy.mjs'))).digest('hex'), identity.trustedPolicySha256);
const pr = read('latest-pr.json').result.structuredContent;
assert.equal(pr.head_sha, identity.head);
assert.equal(pr.base_sha, identity.base);
assert.equal(pr.merge_commit_sha, identity.testMerge);
const issue = read('latest-issue.json').result.structuredContent.issue;
const labels = issue.labels.map(label => label.name).sort();
const required = expectedJobs(labels);
const observed = new Map();
const selectedRuns = [
    [47047060007, workflows.ci], [47047059969, workflows.sdl],
    [47047060038, workflows.cpu], [47047060040, workflows.windows]
];
for (const [runId, path] of selectedRuns) {
    const jobs = read(`latest-jobs-${runId}.json`).result.structuredContent.jobs;
    for (const job of jobs) {
        assert.equal(job.run_id, runId);
        const key = `${path}: ${job.name}`;
        if (required.has(key)) {
            assert(!observed.has(key));
            observed.set(key, job);
        }
    }
}
const jobs = [...observed.values()];
const result = {
    scope: 'Read-only pending checkpoint from authenticated connector snapshots; not a full integration-policy preflight',
    observedAt: read('latest-runs.json').observedAt,
    head: identity.head, base: identity.base, testMerge: identity.testMerge, tree: identity.tree,
    labels, state: pr.state, draft: pr.draft, requiredJobs: required.size,
    observedSelectedJobs: jobs.length,
    successful: jobs.filter(job => job.status === 'completed' && job.conclusion === 'success').length,
    queued: jobs.filter(job => job.status === 'queued').length,
    inProgress: jobs.filter(job => job.status === 'in_progress').length,
    completedUnsuccessful: jobs.filter(job => job.status === 'completed' && job.conclusion !== 'success').length,
    notYetCreated: [...required].filter(key => !observed.has(key)),
    verifiedSuccessfulCheckoutLogs: 0,
    qualified: false,
    integrationAction: 'Retain hold; no merge attempted from pending evidence'
};
writeFileSync(join(root, 'checkpoint-status.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
