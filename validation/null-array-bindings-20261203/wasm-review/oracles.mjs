import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createNativeSession} from '../../src/native-session.mjs';
import {createWasmSession} from '../../src/wasm-session.mjs';
const baseline = JSON.parse(await readFile('.build/standalone-wasm-review/baseline.json', 'utf8'));
const sessions = [
 ['native',createNativeSession({executable:'/workspace/scratch/93b8752a7d59/crispbasic/.build/crispbasic-native'})],
 ['WASM',createWasmSession({moduleURL:pathToFileURL('/workspace/scratch/93b8752a7d59/crispbasic/.build/wasm/crispbasic.mjs').href})]
];
const records=[];
for(const [backend,session] of sessions){
 try {
  const result = await session.run(baseline.source);
  records.push({backend,status:result.status,exitCode:result.exitCode,text:result.text,output:[...result.output],diagnostics:result.diagnostics});
  assert.equal(result.status,'completed');
  assert.equal(result.text,baseline.expected);
  assert.equal(result.error,undefined);
 } finally {await session.dispose();}
}
await writeFile('.build/standalone-wasm-review/oracles.json',JSON.stringify({source:baseline.source,expected:baseline.expected,records},null,2)+'\n');
console.log(JSON.stringify(records));
