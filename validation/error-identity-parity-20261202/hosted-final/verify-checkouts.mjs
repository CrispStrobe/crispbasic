import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=dirname(fileURLToPath(import.meta.url));
// Run from the saved evidence checkout, or pass an implementation checkout.
const sourceRoot=resolve(process.argv[2]||join(root,'../../..'));
const policyFile=join(sourceRoot,'.github/scripts/auto-merge.mjs');
const gate=JSON.parse(readFileSync(join(root,'expected-gate.json')));
if(createHash('sha256').update(readFileSync(policyFile)).digest('hex')!==gate.policySourceSha256)throw new Error('Merge policy source differs from the recorded qualification policy');
const {checkoutShaFromLog}=await import(pathToFileURL(policyFile));
const latest=readdirSync(root).filter(x=>/^snapshot-\d+\.json$/.test(x)).sort().at(-1);
const snapshot=JSON.parse(readFileSync(join(root,latest)));
const expected=gate.expected;
const paths={46988856003:'.github/workflows/ci.yml',46988855923:'.github/workflows/cpu-emulation.yml',46988855875:'.github/workflows/sdl-bundles.yml',46988855909:'.github/workflows/windows-wasm.yml'};
const jobs=snapshot.runs.flatMap(run=>run.jobs.map(job=>({...job,key:paths[run.runId]+': '+job.name,runId:run.runId})));
const selected=jobs.filter(j=>expected.includes(j.key));
const notCreated=expected.filter(key=>!jobs.some(j=>j.key===key));
const summary={observedAt:snapshot.observedAt,sourceSnapshot:latest,head:snapshot.head,base:snapshot.base,syntheticMerge:snapshot.syntheticMerge,expectedTree:snapshot.expectedTree,expectedCount:expected.length,queued:selected.filter(j=>j.status==='queued').length,running:selected.filter(j=>j.status==='in_progress').length,success:selected.filter(j=>j.status==='completed'&&j.conclusion==='success').length,failed:selected.filter(j=>j.status==='completed'&&j.conclusion!=='success').map(j=>({id:j.id,name:j.name,conclusion:j.conclusion})),notCreated,unselected:jobs.filter(j=>!expected.includes(j.key)).map(j=>({id:j.id,name:j.name,status:j.status,conclusion:j.conclusion})),verified:[],checkoutErrors:[]};
for(const job of selected.filter(j=>j.status==='completed'&&j.conclusion==='success')){
 const path=join(root,'checkout-'+job.id+'.log');
 if(!existsSync(path)){summary.checkoutErrors.push({id:job.id,name:job.name,error:'Successful job log not yet collected'});continue;}
 const log=readFileSync(path,'utf8');
 try{const checkout=checkoutShaFromLog(log,'CrispStrobe/crispbasic',66);if(checkout!==snapshot.syntheticMerge)throw new Error('Checkout is not expected current synthetic merge');summary.verified.push({id:job.id,name:job.name,runId:job.runId,checkout,excerptSha256:createHash('sha256').update(log).digest('hex')});}
 catch(e){summary.checkoutErrors.push({id:job.id,name:job.name,error:String(e)});}
}
summary.qualified=summary.success===expected.length&&summary.verified.length===expected.length&&summary.failed.length===0&&summary.checkoutErrors.length===0&&summary.notCreated.length===0;
writeFileSync(join(root,'summary.json'),JSON.stringify(summary,null,2)+'\n');
const lines=['# PR #66 hosted qualification snapshot','',`Observed: ${summary.observedAt}.`,'',`Candidate: \`${summary.head}\`. Base: \`${summary.base}\`. Executed test-merge expected: \`${summary.syntheticMerge}\`, tree \`${summary.expectedTree}\`.`,'',`The policy selects ${summary.expectedCount} jobs. ${summary.success} succeeded, ${summary.running} are running, ${summary.queued} are queued, and ${summary.notCreated.length} await creation. ${summary.failed.length} selected jobs have a nonsuccess conclusion. ${summary.verified.length} successful selected checkouts are independently verified.`, '',`Complete qualification established: **${summary.qualified?'yes':'no'}**.`, '', 'The PR remains held. This read-only review does not retry, remove holds, merge, or modify remote state. Unselected/skipped placeholders are not counted toward the gate. Synthetic merge metadata independently verifies ordered base/candidate parents and the expected source tree.', '', '| Selected job | ID | Run ID | Status | Conclusion |', '| --- | ---: | ---: | --- | --- |', ...selected.map(j=>`| ${j.name} | ${j.id} | ${j.runId} | ${j.status} | ${j.conclusion||''} |`), '', 'See summary.json for all missing jobs, unselected placeholders and checkout verification results. The snapshot JSON files retain original job/step metadata. Checkout log excerpts are inert text; the repository parser validates each initial pinned checkout and each excerpt has a SHA-256 digest.'];
writeFileSync(join(root,'README.md'),lines.join('\n')+'\n');
console.log(JSON.stringify({observedAt:summary.observedAt,success:summary.success,running:summary.running,queued:summary.queued,missing:summary.notCreated.length,verified:summary.verified.length,failed:summary.failed.length,qualified:summary.qualified},null,2));
