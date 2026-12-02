import {writeFile,readFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from '/workspace/scratch/c998ecfa2c93/crispbasic/src/compiler/index.mjs';
import {createNativeSession} from '/workspace/scratch/c998ecfa2c93/crispbasic/src/native-session.mjs';
import {createWasmSession} from '/workspace/scratch/c998ecfa2c93/crispbasic/src/wasm-session.mjs';
const root='/workspace/scratch/c998ecfa2c93/intake-review';
const cases=[
 ['swap-element-first','b=1:SWAP a(0),b'],
 ['swap-element-second','b=1:SWAP b,a(0)'],
 ['swap-array-first','DIM b(1):SWAP a(),b()'],
 ['swap-array-second','DIM b(1):SWAP b(),a()'],
 ['dim-query','n=DIM(a())'],
 ['dim-axis-query','n=DIM(a(),1)'],
 ['sum-query','n=SUM(a())'],
 ['mod-query','n=MOD(a())'],
 ['copy-rhs','DIM b(1):b()=a()'],
 ['dot-left','DIM b(1,1),c(1,1):c()=a().b()'],
 ['ordinary-parameter-actual','PROCtest(a())','150 DEF PROCtest(b())\n160 ENDPROC\n'],
 ['formal-before-failed-actual','PROCtest(missing())','150 DEF PROCtest(a())\n160 ENDPROC\n'],
 ['invalid-dimensional-declaration','DIM a(-1)'],
 ['input-target-unknown','INPUT a(0)'],
 ['compound-target-unknown','a(0)+=1'],
 ['array-compound-target-unknown','a()+=1'],
 ['for-target-unknown','FOR a(0)=1 TO 2:NEXT'],
 ['left-slice','LEFT$(a$(0),1)="x"',null,'a$(1/0)'],
 ['right-slice','RIGHT$(a$(0),1)="x"',null,'a$(1/0)']
].map(([id,statement,tail='',data='a(1/0)'])=>({id,source:'10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 60\n20 '+statement+'\n30 PRINT "no-error"\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n'+(tail||'')+'200 DATA '+data+'\n'}));
const results=[];
await mkdir(root+'/generated',{recursive:true});
for(const fixture of cases){
 const record={...fixture,routes:{}};
 for(const [name,createSession] of [['native',createNativeSession],['wasm',createWasmSession]]) {
  const session=createSession();
  try {const r=await session.run(fixture.source,{filename:fixture.id+'.bas',timeoutMs:1500});record.routes[name]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error};}
  catch(e){record.routes[name]={error:String(e)}}
  finally{await session.dispose();}
 }
 for(const profile of ['native-bbcsdl','binary64']){
  const prefix=root+'/generated/'+fixture.id+'-'+profile;
  try{
   await writeFile(prefix+'.c',compileSource(fixture.source,{numericProfile:profile}).c);
   const cc=spawnSync('gcc',['-std=c99','-O2',prefix+'.c','-lm','-o',prefix],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('build '+cc.stderr);
   const run=spawnSync(prefix,[],{encoding:'utf8',timeout:5000});
   record.routes[profile]={status:run.status,output:run.stdout,error:run.stderr||String(run.error||'')};
  }catch(e){record.routes[profile]={error:String(e)}}
 }
 record.match=record.routes.native.output===record.routes.wasm.output&&record.routes.native.output===record.routes['native-bbcsdl'].output&&record.routes.wasm.output===record.routes.binary64.output;
 results.push(record);
 console.log(JSON.stringify({id:record.id,match:record.match,routes:record.routes}));
}
const hashes={};for(const path of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes[path]=createHash('sha256').update(await readFile('/workspace/scratch/c998ecfa2c93/crispbasic/'+path)).digest('hex');
await writeFile(root+'/review-probes.json',JSON.stringify({hashes,results},null,2)+'\n');
