import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkoutShaFromLog} from './policy.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const raw = resolve(process.argv[2]);
const sha = value => createHash('sha256').update(value).digest('hex');
const receipts = [];
for (const name of readdirSync(raw).filter(name => /^\d+\.json$/.test(name)).sort()) {
    const saved = JSON.parse(readFileSync(join(raw, name), 'utf8'));
    const {job, log, observedAt} = saved;
    assert.equal(job.status, 'completed');
    assert.equal(job.conclusion, 'success');
    const checkoutSha = checkoutShaFromLog(log, 'CrispStrobe/crispbasic', 67);
    assert.equal(checkoutSha, '6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a');
    const lines = log.split(/\r?\n/);
    const run = line => line.replace(/^\uFEFF/, '').replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z /, '').startsWith('##[group]Run ');
    const first = lines.findIndex(run);
    const next = lines.findIndex((line, index) => index > first && run(line));
    assert(first >= 0 && next > first);
    const excerpt = lines.slice(0, next + 1).join('\n') + '\n';
    assert.equal(checkoutShaFromLog(excerpt, 'CrispStrobe/crispbasic', 67), checkoutSha);
    const file = `checkouts/${job.id}.log`;
    writeFileSync(join(root, file), excerpt);
    receipts.push({jobId: job.id, runId: job.run_id, name: job.name, status: job.status,
        conclusion: job.conclusion, observedAt, checkoutSha,
        source: `https://api.github.com/repos/CrispStrobe/crispbasic/actions/jobs/${job.id}/logs`,
        fullLogUtf8Bytes: Buffer.byteLength(log), fullLogSha256: sha(log),
        excerptFile: file, excerptUtf8Bytes: Buffer.byteLength(excerpt), excerptSha256: sha(excerpt)});
}
writeFileSync(join(root, 'checkout-receipts.json'), JSON.stringify(receipts, null, 2) + '\n');
console.log(`${receipts.length} successful job logs identify the exact expected PR67 test merge`);
