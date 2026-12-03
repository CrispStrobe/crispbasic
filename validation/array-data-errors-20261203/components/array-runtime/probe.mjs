import {arrayErrorCases} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/tests/compiler-array-error-cases.mjs';
import {createWasmSession} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/src/wasm-session.mjs';
import {createNativeSession} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/src/native-session.mjs';
import {compileSource} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/src/compiler/index.mjs';
import {writeFile,readFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const out='/workspace/scratch/dfe700cb645c/crispbasic-evidence-20261203/array-runtime';
const label=process.argv[2]||'baseline';
const results=[];
await mkdir(out+'/generated',{recursive:true});
for(const fixture of arrayErrorCases){
 const result={id:fixture.id,source:fixture.source,expected:fixture.output,routes:{}};
 for(const [name,createSession] of [['wasm',createWasmSession],...(existsSync('/workspace/scratch/dfe700cb645c/crispbasic/.build/crispbasic-native')?[['native',createNativeSession]]:[])]) {
  const session=createSession();
  try {const run=await session.run(fixture.source,{filename:fixture.id+'.bas',timeoutMs:1500});result.routes[name]={status:run.status,output:Buffer.from(run.output).toString('latin1'),error:run.error};}
  catch(e){result.routes[name]={error:String(e)}}
  finally{await session.dispose()}
 }
 for(const profile of ['native-bbcsdl','binary64']){
  const path=out+'/generated/'+label+'-'+fixture.id+'-'+profile;
  try{
   await writeFile(path+'.c',compileSource(fixture.source,{numericProfile:profile}).c);
   const cc=spawnSync('gcc',['-std=c99','-O1',path+'.c','-lm','-o',path],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('build '+cc.stderr);
   const r=spawnSync(path,[],{encoding:'utf8',timeout:5000});
   result.routes[profile]={status:r.status,output:r.stdout,error:r.stderr||String(r.error||'')};
  }catch(e){result.routes[profile]={error:String(e)}}
 }
 result.match=Object.values(result.routes).every(r=>r.output===fixture.output);
 results.push(result);
 console.log(JSON.stringify({id:result.id,match:result.match,routes:result.routes}));
}
const hashes={};for(const path of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes[path]=createHash('sha256').update(await readFile('/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/'+path)).digest('hex');
await writeFile(out+'/'+label+'.json',JSON.stringify({hashes,results},null,2)+'\n');
