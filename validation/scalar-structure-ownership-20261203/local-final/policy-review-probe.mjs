import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {evaluateEvidence,checkoutShaFromLog} from '../crispbasic-merge-policy/.github/scripts/auto-merge.mjs';
import {evaluateEvidence as originalPolicy} from '../pr67-ci-evidence/validation/array-data-errors-20261203/hosted-final/policy.mjs';
const root='/workspace/scratch/93b8752a7d59/pr67-ci-evidence/validation/array-data-errors-20261203/hosted-final';
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
const pr=read('metadata/pr.json'),baseSha=read('metadata/main-ref.json').object.sha;
const merge=read('metadata/merge-commit.json');
assert.deepEqual(merge.parents.map(x=>x.sha),[baseSha,pr.head.sha]);
assert.equal(merge.sha,pr.merge_commit_sha);
const receipts=new Map(read('checkout-receipts.json').map(x=>[x.jobId,x]));
for(const r of receipts.values()){const data=readFileSync(join(root,r.excerptFile));assert.equal(data.length,r.excerptUtf8Bytes);assert.equal(digest(data),r.excerptSha256);assert.equal(checkoutShaFromLog(data.toString('utf8'),'CrispStrobe/crispbasic',67),pr.merge_commit_sha);}
const runs=read('metadata/runs.json').workflow_runs;
for(const run of runs){run.jobs=[];if(run.event!=='pull_request'||run.head_sha!==pr.head.sha)continue;for(let attempt=1;attempt<=run.run_attempt;attempt++)for(const j of read(`metadata/jobs-${run.id}-attempt-${attempt}.json`).jobs)run.jobs.push({...j,collectedAttempt:attempt,checkoutSha:receipts.get(j.id)?.checkoutSha});}
const base={repo:'CrispStrobe/crispbasic',pr,baseSha,runs,files:read('metadata/files.json'),checks:read('metadata/checks.json').check_runs,statuses:read('metadata/statuses.json'),reviews:read('metadata/reviews.json')};
const cancel=e=>e.runs.find(r=>r.id===47037977893).jobs.find(j=>j.id===144019019416);
const mutations=[
['actual unchanged evidence',e=>{},false],
['release actually failed',e=>{cancel(e).conclusion='failure';},true],
['runner assigned',e=>{cancel(e).runner_id=1;},true],
['a step ran',e=>{cancel(e).steps=[{name:'setup',status:'completed',conclusion:'success'}];},true],
['runner id missing',e=>{delete cancel(e).runner_id;},true],
['runner name missing',e=>{delete cancel(e).runner_name;},true],
['job identity wrong',e=>{cancel(e).head_sha='f'.repeat(40);},true],
['run identity wrong',e=>{cancel(e).run_id=1;},true],
['duration nonzero',e=>{cancel(e).completed_at='2026-12-03T04:49:06Z';},true],
['invalid calendar day',e=>{const j=cancel(e);j.started_at=j.completed_at='2026-02-31T04:49:05Z';},true],
['missing job ID',e=>{delete cancel(e).id;},true],
['string job ID',e=>{cancel(e).id='144019019416';},true],
['unsafe job ID',e=>{cancel(e).id=Number.MAX_SAFE_INTEGER+1;},true],
['zero job ID',e=>{cancel(e).id=0;},true],
['missing selected execution',e=>{for(const r of e.runs)for(const j of r.jobs)if(r.path==='.github/workflows/ci.yml'&&j.name==='Native x64')j.conclusion='skipped';},true],
['stale selected checkout',e=>{for(const r of e.runs)for(const j of r.jobs)if(r.path==='.github/workflows/ci.yml'&&j.name==='Native x64')j.checkoutSha='f'.repeat(40);},true],
['review veto',e=>{e.reviews.push({id:900000000,user:{id:12345,login:'reviewer'},submitted_at:'2026-12-03T05:55:00Z',state:'CHANGES_REQUESTED'});},true],
['independent release check fails',e=>{e.checks.push({id:900000000,name:'release',head_sha:e.pr.head.sha,app:{id:900,slug:'review-bot'},status:'completed',conclusion:'failure'});},true],
['commit status fails',e=>{e.statuses.push({id:900000000,creator:{id:12345},context:'release',state:'failure'});},true]
];
const result={source:{candidate:pr.head.sha,baseSha,merge:pr.merge_commit_sha,verifiedCheckouts:receipts.size},originalPolicyReasons:originalPolicy(base),mutations:[]};
assert.deepEqual(result.originalPolicyReasons,['Qualification cancelled: .github/workflows/ci.yml: release']);
for(const [name,mutate,expectBlocked]of mutations){const e=structuredClone(base);mutate(e);const reasons=evaluateEvidence(e);result.mutations.push({name,expectBlocked,blocked:reasons.length>0,passed:(reasons.length>0)===expectBlocked,reasons});}
result.passed=result.mutations.filter(x=>x.passed).length;result.failed=result.mutations.filter(x=>!x.passed).length;
writeFileSync('/workspace/scratch/93b8752a7d59/scalar-evidence/policy-review-mutations.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,failed:result.failed,failures:result.mutations.filter(x=>!x.passed)}));
