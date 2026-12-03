import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {compileSource} from './baseline/src/compiler/index.mjs';
const root='/workspace/scratch/dfe700cb645c/intake-review';
const candidate=JSON.parse(await readFile(root+'/array-name-candidate.json','utf8'));
const selected=candidate.results.filter(r=>r.id.startsWith('preserved-')||r.routes.native.status!=='completed'||r.routes.wasm.output!==r.routes.binary64.output);
await mkdir(root+'/baseline-classification',{recursive:true});
const results=[];
for(const fixture of selected){
 const r={...fixture,baseline:{}};
 for(const numericProfile of ['native-bbcsdl','binary64']){
  const file=root+'/baseline-classification/'+fixture.id+'-'+numericProfile;
  try{
   await writeFile(file+'.c',compileSource(fixture.source,{numericProfile}).c);
   const cc=spawnSync('gcc',['-std=c99','-O1',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('compiler '+cc.stderr);
   const x=spawnSync(file,[],{encoding:'utf8',timeout:4000,maxBuffer:1<<20});
   r.baseline[numericProfile]={status:x.status,output:x.stdout,error:x.stderr||String(x.error||'')};
  }catch(e){r.baseline[numericProfile]={error:String(e)}}
 }
 const n=r.routes.native,w=r.routes.wasm,c=r.routes.binary64,b=r.baseline.binary64;
 r.classification=n.status!=='completed'?'reference-native-host-error':c.error&&b.error===c.error?'preserved-refusal':c.output===w.output?(b.output===w.output?'unchanged-match':'corrected'):c.output===b.output?'preserved-mismatch':b.output===w.output?'REGRESSION':'changed-mismatch';
 results.push(r);console.log(JSON.stringify({id:r.id,classification:r.classification,baseline:r.baseline,candidate:r.routes.binary64,reference:w}));
}
const summary={};for(const r of results)summary[r.classification]=(summary[r.classification]||0)+1;
await writeFile(root+'/array-name-candidate-classified.json',JSON.stringify({candidateHashes:candidate.hashes,baseline:'327213a483cbf32cc7450bca300b26ceae20a1de',summary,results},null,2)+'\n');
