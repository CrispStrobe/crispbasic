import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {scalarArgumentCases} from '../scalar-impl/tests/compiler-scalar-argument-cases.mjs';
import {createNativeSession} from '../scalar-impl/src/native-session.mjs';
import {createWasmSession} from '../scalar-impl/src/wasm-session.mjs';
const directory=new URL('./',import.meta.url).pathname;
assert.equal(scalarArgumentCases[0].source,await readFile(directory+'original.bas','utf8'));
const results=[];
for(const fixture of scalarArgumentCases) for(const [backend,create] of [['native',createNativeSession],['wasm',createWasmSession]]) {
  const session=create();
  try {
    const r=await session.run(fixture.source);
    const output=Buffer.from(r.output).toString('latin1');
    const row={name:fixture.name,backend,source:fixture.source,sourceSha256:createHash('sha256').update(fixture.source).digest('hex'),status:r.status,error:r.error,output,expected:fixture.output,passed:r.status==='completed'&&output===fixture.output};
    results.push(row); console.log(JSON.stringify(row));
  }finally{await session.dispose();}
}
await writeFile(directory+'oracle-results.json',JSON.stringify(results,null,2)+'\n');
assert.ok(results.every(row=>row.passed));
