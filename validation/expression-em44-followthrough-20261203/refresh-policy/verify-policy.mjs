import {expectedJobs,ineligibleReason,evaluateEvidence as evaluateMain} from './main-auto-merge.mjs';
import {evaluateEvidence as evaluateCandidate} from './candidate-auto-merge.mjs';
const main='929b813348cb180917da95a5babfbf533310119c';
const repo='CrispStrobe/crispbasic',head='8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5',merge='38df4b291804860af465a43b643849a035d70713';
const labels=['ci:compiler','ci:compact','hold'];
// Synthetic policy inputs: this models possible cancellation bookkeeping.
// It is not a hosted run, checkout proof, or a recommendation to waive hold.
const pr={number:74,state:'open',merged:false,draft:false,labels:labels.map(name=>({name})),merge_commit_sha:merge,head:{sha:head,repo:{full_name:repo}},base:{sha:main,ref:'main',repo:{full_name:repo}}};
const runFor=(path,id,at)=>({id,path,event:'pull_request',status:'completed',conclusion:'success',head_sha:head,repository:{full_name:repo},head_repository:{full_name:repo},pull_requests:[{number:74,head:{sha:head},base:{sha:main,ref:'main'}}],run_started_at:at,created_at:at,check_suite_id:id+1000,jobs:[]});
const runs=new Map();let nextId=100;
for(const entry of expectedJobs(labels)){
 const split=entry.indexOf(': '),path=entry.slice(0,split),name=entry.slice(split+2);
 if(!runs.has(path))runs.set(path,runFor(path,nextId++,'2026-12-03T10:00:00Z'));
 const run=runs.get(path);
 run.jobs.push({id:nextId++,name,run_id:run.id,head_sha:head,status:'completed',conclusion:'success',checkoutSha:merge});
}
const old=runFor('.github/workflows/ci.yml',1,'2026-12-03T09:42:00Z');old.conclusion='cancelled';
old.jobs=[{id:2,name:'source',run_id:1,head_sha:head,status:'completed',conclusion:'cancelled'}];
const evidence={pr,repo,baseSha:main,files:[{filename:'src/compiler/index.mjs'}],runs:[old,...runs.values()],checks:[],statuses:[],reviews:[]};
const selectedOnly=evaluateMain(evidence);
old.jobs.push({id:3,name:'release',run_id:1,head_sha:head,status:'completed',conclusion:'cancelled',runner_id:null,runner_name:null,steps:[],started_at:'2026-12-03T09:59:59Z',completed_at:'2026-12-03T09:59:59Z'});
const newCi=runs.get('.github/workflows/ci.yml');newCi.jobs.push({id:300,name:'release',run_id:newCi.id,head_sha:head,status:'completed',conclusion:'skipped'});
console.log(JSON.stringify({scenario:'Synthetic policy comparison only, not hosted execution',expectedSelectedJobs:expectedJobs(labels).size,eligibilityBlock:ineligibleReason(pr,repo),ordinarySelectedCancellationAfterNewSuccess:selectedOnly,withOldCancelledUnexecutedReleaseOnMain:evaluateMain(evidence),sameEvidenceCandidatePolicy:evaluateCandidate(evidence)},null,2));
