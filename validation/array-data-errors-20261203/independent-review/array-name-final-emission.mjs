import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from './reviewed-6c9c5fc/src/compiler/index.mjs';
const root='/workspace/scratch/dfe700cb645c/intake-review';
const previous=JSON.parse(await readFile(root+'/array-name-candidate.json','utf8'));
await mkdir(root+'/generated-6c9c5fc',{recursive:true});
const rows=[];
for(const fixture of previous.results)for(const numericProfile of ['native-bbcsdl','binary64']){
 const row={id:fixture.id,numericProfile};
 try{
  const c=compileSource(fixture.source,{numericProfile}).c;
  const old=await readFile(root+'/generated-candidate/'+fixture.id+'-'+numericProfile+'.c','utf8');
  row.previousSha256=createHash('sha256').update(old).digest('hex');
  row.currentSha256=createHash('sha256').update(c).digest('hex');
  row.identical=c===old;
  if(!row.identical){
   const file=root+'/generated-6c9c5fc/'+fixture.id+'-'+numericProfile;
   await writeFile(file+'.c',c);
   const cc=spawnSync('gcc',['-std=c99','-O1',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('compiler '+cc.stderr);
   const run=spawnSync(file,[],{encoding:'utf8',timeout:4000,maxBuffer:1<<20});
   row.run={status:run.status,output:run.stdout,error:run.stderr||String(run.error||'')};
   const ref=fixture.routes[numericProfile==='binary64'?'wasm':'native'];
   row.referenceStatus=ref.status;
   row.matches=ref.status==='completed'&&ref.output===run.stdout;
   row.previousOutput=fixture.routes[numericProfile].output;
  }
 }catch(e){row.error=String(e);row.refusalUnchanged=row.error===fixture.routes[numericProfile].error;}
 rows.push(row);
 if(!row.identical)console.log(JSON.stringify(row));
}
const summary={programs:previous.results.length,profileChecks:rows.length,identicalEmissions:rows.filter(r=>r.identical).length,unchangedRefusals:rows.filter(r=>r.refusalUnchanged).length,changedEmissions:rows.filter(r=>r.run).length,newCompileErrors:rows.filter(r=>r.error&&!r.refusalUnchanged).length};
await writeFile(root+'/array-name-final-6c9c5fc.json',JSON.stringify({commit:'6c9c5fc',summary,rows},null,2)+'\n');
console.log(JSON.stringify(summary));
