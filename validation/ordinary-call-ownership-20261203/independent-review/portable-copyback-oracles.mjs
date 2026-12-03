import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createNativeSession} from '../scalar-review/src/native-session.mjs';
import {createWasmSession} from '../scalar-review/src/wasm-session.mjs';
import {cases} from './copyback-cases.mjs';
const root=new URL('./',import.meta.url).pathname;
const runtimes='/workspace/scratch/dfe700cb645c/crispbasic/.build';
const states=JSON.parse(await readFile(root+'copyback-handler-state-oracles.json','utf8'));
const rows=[...cases,...states].filter(c=>c.source.includes('1E100')).map(c=>({
 name:c.name+'-portable',source:c.source.replaceAll('1E100','4294967296'),original:c.name,
 allocation:c.allocation||false,runs:[]
}));
for(const row of rows){
 await writeFile(root+row.name+'.bas',row.source);
 for(const backend of ['native','wasm']){
  const session=backend==='native'?createNativeSession({executable:runtimes+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtimes+'/wasm/crispbasic.mjs')});
  try {const run=await session.run(row.source,{filename:row.name+'.bas'});row.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1')});}
  finally {await session.dispose();}
 }
 if(row.runs.some(run=>run.status!=='completed')||row.runs[0].output!==row.runs[1].output)throw new Error(JSON.stringify(row));
 row.output=row.runs[0].output;
 console.log(row.name,JSON.stringify(row.runs));
}
await writeFile(root+'portable-copyback-oracles.json',JSON.stringify(rows,null,2)+'\n');
