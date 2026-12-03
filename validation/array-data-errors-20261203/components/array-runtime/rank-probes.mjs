import {createWasmSession} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/src/wasm-session.mjs';
import {createNativeSession} from '/workspace/scratch/dfe700cb645c/crispbasic-array-runtime/src/native-session.mjs';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
const results=[];
for(const statement of ['x=a%(0,0)','a%(0,0)=1','x=a%(0,"bad")','a%(0,"bad")=1','x=a%(0,1/0)','a%(0,1/0)=1','x=b%(0)','b%(0)=1','x=b%(0,"bad",0)','b%(0,"bad",0)=1','x=b%(0,0,"bad")','b%(0,0,"bad")=1']){
 const source='10 DIM a%(1),b%(1,1)\n15 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 '+statement+'\n100 END\n';
 const r={statement,source,routes:{}};
 for(const [name,createSession] of [['wasm',createWasmSession],...(existsSync('/workspace/scratch/dfe700cb645c/crispbasic/.build/crispbasic-native')?[['native',createNativeSession]]:[])]){
  const s=createSession();try {const run=await s.run(source,{timeoutMs:1000});r.routes[name]={status:run.status,output:Buffer.from(run.output).toString('latin1'),error:run.error};}finally{await s.dispose();}
 }
 results.push(r);console.log(JSON.stringify(r));
}
await writeFile('/workspace/scratch/dfe700cb645c/crispbasic-evidence-20261203/array-runtime/rank-probes.json',JSON.stringify(results,null,2)+'\n');
