import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createNativeSession} from '../scalar-review/src/native-session.mjs';
import {createWasmSession} from '../scalar-review/src/wasm-session.mjs';
const root=new URL('./',import.meta.url).pathname;
const runtimes='/workspace/scratch/dfe700cb645c/crispbasic/.build';
const rows=[];
for(const name of process.argv.slice(2)){
 const row={name,source:await readFile(root+name+'.bas','utf8'),runs:[]};
 for(const backend of ['native','wasm']){
  const session=backend==='native'?createNativeSession({executable:runtimes+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtimes+'/wasm/crispbasic.mjs')});
  try {const run=await session.run(row.source,{filename:name+'.bas'});row.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1')});}
  finally {await session.dispose();}
 }
 rows.push(row);console.log(name,JSON.stringify(row.runs));
}
await writeFile(root+'return-expression-oracles.json',JSON.stringify(rows,null,2)+'\n');
