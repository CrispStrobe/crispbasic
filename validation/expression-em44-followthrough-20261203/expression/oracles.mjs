import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createNativeSession} from '../expression-ownership/src/native-session.mjs';
import {createWasmSession} from '../expression-ownership/src/wasm-session.mjs';
import {expressionTemporaryCases} from '../expression-ownership/tests/compiler-expression-temporary-cases.mjs';
const runtime='/workspace/scratch/feec7adc560f/crispbasic/.build';
const records=[];
for(const fixture of expressionTemporaryCases) {
 const row={...fixture,sourceSha256:createHash('sha256').update(fixture.source).digest('hex'),runs:[]};
 for(const backend of ['native','wasm']) {
  const session=backend==='native'?createNativeSession({executable:runtime+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtime+'/wasm/crispbasic.mjs')});
  try {const run=await session.run(fixture.source,{filename:'expression-temporary.bas',timeoutMs:5000,maxOutputBytes:1048576});
   row.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1'),matches:Buffer.from(run.output).toString('latin1')===fixture.output});}
  finally {await session.dispose();}
 }
 records.push(row);
 console.log(JSON.stringify({name:fixture.name,runs:row.runs}));
 await writeFile(new URL('oracles.json',import.meta.url),JSON.stringify(records,null,2)+'\n');
}
