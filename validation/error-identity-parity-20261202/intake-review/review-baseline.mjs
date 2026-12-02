import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {compileSource} from '/workspace/scratch/85104f558d01/crispbasic/src/compiler/index.mjs';
const root='/workspace/scratch/c998ecfa2c93/intake-review';
const report=JSON.parse(await readFile(root+'/review-probes.json'));
for(const record of report.results){record.baseline={};for(const profile of ['native-bbcsdl','binary64']){
 const prefix=root+'/generated/baseline-'+record.id+'-'+profile;
 try{await writeFile(prefix+'.c',compileSource(record.source,{numericProfile:profile}).c);
 const cc=spawnSync('gcc',['-std=c99','-O2',prefix+'.c','-lm','-o',prefix],{encoding:'utf8',timeout:30000});
 if(cc.status!==0)throw new Error('build '+cc.stderr);
 const run=spawnSync(prefix,[],{encoding:'utf8',timeout:5000});record.baseline[profile]={status:run.status,output:run.stdout,error:run.stderr||String(run.error||'')};
 }catch(e){record.baseline[profile]={error:String(e)}}
}console.log(JSON.stringify({id:record.id,before:record.baseline['native-bbcsdl'],after:record.routes['native-bbcsdl'],reference:record.routes.native}));}
await writeFile(root+'/review-probes-with-baseline.json',JSON.stringify(report,null,2)+'\n');
