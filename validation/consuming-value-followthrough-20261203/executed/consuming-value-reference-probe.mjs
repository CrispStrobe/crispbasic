import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createNativeSession} from '/workspace/scratch/7ba0349dba63/cleanup-regressions/src/native-session.mjs';
import {createWasmSession} from '/workspace/scratch/7ba0349dba63/cleanup-regressions/src/wasm-session.mjs';
import {consumingValueCases} from '/workspace/scratch/7ba0349dba63/cleanup-regressions/tests/compiler-consuming-value-cases.mjs';
const referenceRoot='/workspace/scratch/5c4d9f5f7de0/crispbasic/.build';
const results=[];
for(const fixture of consumingValueCases){
  const row={name:fixture.name,sourceSha256:createHash('sha256').update(fixture.source).digest('hex'),expected:fixture.output,references:[]};
  for(const name of ['native','wasm']){
    const session=name==='native'?createNativeSession({executable:referenceRoot+'/crispbasic-native'}):createWasmSession({moduleURL:new URL('file://'+referenceRoot+'/wasm/crispbasic.mjs')});
    try {const run=await session.run(fixture.source,{filename:'consuming-value.bas',timeoutMs:5000}); row.references.push({name,status:run.status,exitCode:run.exitCode,output:Buffer.from(run.output).toString("latin1"),error:run.error});}
    catch(e){row.references.push({name,error:String(e)});}
    finally {await session.dispose();}
  }
  row.match=row.references.every(r=>r.status==='completed' && r.output===fixture.output);
  console.log(JSON.stringify(row));results.push(row);
  await writeFile('/tmp/consuming-value-references.json',JSON.stringify({results},null,2)+'\n');
}
