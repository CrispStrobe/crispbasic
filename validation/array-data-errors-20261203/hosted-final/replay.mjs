import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {checkoutShaFromLog, expectedJobs, evaluateEvidence} from './policy.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const digest = content => createHash('sha256').update(content).digest('hex');
assert.equal(digest(readFileSync(join(root, 'policy.mjs'))), read('policy-identity.json').policySha256);
const candidate = 'd8b3d04fb40d4ac763aed95e39ee4ed907f29c55';
const baseSha = '327213a483cbf32cc7450bca300b26ceae20a1de';
const mergeSha = '6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a';
const treeSha = 'c170cb8072a886f93152a733885be9f0726b9fa3';
const pr = read('metadata/pr.json');
const merge = read('metadata/merge-commit.json');
assert.equal(pr.head.sha, candidate);
assert.equal(pr.base.sha, baseSha);
assert.equal(pr.merge_commit_sha, mergeSha);
assert.equal(read('metadata/main-ref.json').object.sha, baseSha);
assert.deepEqual(merge.parents.map(parent => parent.sha), [baseSha, candidate]);
assert.equal(merge.tree.sha, treeSha);
const receipts = new Map(read('checkout-receipts.json').map(receipt => [receipt.jobId, receipt]));
const finalJobs = [47038016127, 47038015925, 47038015988, 47038015766]
    .flatMap(run => read(`final-connector-jobs-${run}.json`).result.structuredContent.jobs)
    .filter(job => job.conclusion !== 'skipped');
assert.equal(finalJobs.length, 26);
for (const job of finalJobs) {
    assert.equal(job.status, 'completed');
    assert.equal(job.conclusion, 'success');
    assert(receipts.has(job.id));
}
const finalPr = read('final-connector-pr.json').result.structuredContent;
assert.equal(finalPr.head_sha, candidate);
assert.equal(finalPr.base_sha, baseSha);
for (const receipt of receipts.values()) {
    const bytes = readFileSync(join(root, receipt.excerptFile));
    assert.equal(bytes.length, receipt.excerptUtf8Bytes);
    assert.equal(digest(bytes), receipt.excerptSha256);
    assert.equal(checkoutShaFromLog(bytes.toString('utf8'), 'CrispStrobe/crispbasic', 67), mergeSha);
    assert.equal(receipt.checkoutSha, mergeSha);
}
const runs = read('metadata/runs.json').workflow_runs;
for (const run of runs) {
    run.jobs = [];
    if (run.event !== 'pull_request' || run.head_sha !== candidate) continue;
    for (let attempt = 1; attempt <= run.run_attempt; attempt++) {
        const jobs = read(`metadata/jobs-${run.id}-attempt-${attempt}.json`).jobs;
        for (const job of jobs) {
            const receipt = receipts.get(job.id);
            if (receipt) {
                assert.equal(receipt.runId, run.id);
                assert.equal(receipt.name, job.name);
                assert.equal(job.head_sha, candidate);
                assert.equal(job.status, 'completed');
                assert.equal(job.conclusion, 'success');
            }
            run.jobs.push({...job, collectedAttempt: attempt, checkoutSha: receipt?.checkoutSha});
        }
    }
}
const evidence = {repo:'CrispStrobe/crispbasic', pr, baseSha, runs,
    files: read('metadata/files.json'), checks: read('metadata/checks.json').check_runs,
    statuses: read('metadata/statuses.json'), reviews: read('metadata/reviews.json')};
assert.equal(evidence.files.length, pr.changed_files);
const reasons = evaluateEvidence(evidence);
const result = {candidate, baseSha, testMerge:mergeSha, tree:treeSha,
    requiredJobCount:expectedJobs(pr.labels.map(label => label.name)).size,
    verifiedCheckoutCount:receipts.size, qualified:reasons.length === 0, reasons};
writeFileSync(join(root, 'replay-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
if (reasons.length) process.exitCode = 1;
