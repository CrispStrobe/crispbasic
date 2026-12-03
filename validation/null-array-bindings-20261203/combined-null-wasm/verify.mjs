import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {arrayLookupCases} from '../array-bindings/tests/compiler-array-lookup-cases.mjs';
import {compileSource} from '../array-bindings/src/compiler/index.mjs';
import {buildCompiledC} from '../array-bindings/src/compiler-targets.mjs';
import {runCompiledWasm} from '../array-bindings/src/compiled-wasm.mjs';
import {createCompiledWasmSession} from '../array-bindings/src/compiled-wasm-session.mjs';
const out = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(out, '../array-bindings');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const ids = ['swap-null-roundtrip-strings', 'dot-cursor-right-name-close'];
const fixtures = ids.map(id => {
 const item = arrayLookupCases.find(fixture => fixture.id === id);
 assert.ok(item, 'Requested fixed fixture exists: ' + id);
 return item;
});
const inputs = ['src/compiler/index.mjs','src/compiler/runtime.mjs','src/compiler-extended-targets.mjs','tests/compiler-array-lookup-cases.mjs'];
const fingerprints = async () => Promise.all(inputs.map(async name => ({path:name,sha256:sha256(await readFile(path.join(root,name)))})));
const before = await fingerprints();
const revision = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const tree = execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim();
assert.equal(tree, '1d199b5e3debb8d30513c80ffd6c553915d1d06e');
const session = createCompiledWasmSession({timeoutMs:10000});
const records=[];
try {
 for (const fixture of fixtures) {
  await writeFile(path.join(out,fixture.id+'.bas'),fixture.source);
  for (const target of ['wasm32-wasi','wasm32-brickwright']) {
   const id=target+'-'+fixture.id;
   const sourcePath=path.join(out,id+'.c');
   const output=path.join(out,id+'.wasm');
   const generated=compileSource(fixture.source,{filename:fixture.id+'.bas',target,numericProfile:'binary64'}).c;
   await writeFile(sourcePath,generated);
   const build=await buildCompiledC({target,sourcePath,output});
   assert.ok(build.commands[0].args.includes('-fwasm-exceptions'));
   assert.ok(build.commands[0].args.includes('-sSUPPORT_LONGJMP=wasm'));
   await writeFile(path.join(out,id+'.build.json'),JSON.stringify(build,null,2)+'\n');
   const application=await readFile(output);
   const executions=[];
   for(const [route,result] of [['direct',await runCompiledWasm(application)],['worker',await session.run(application)]]){
    assert.equal(result.exitCode,0,id+' '+route+' exit');
    assert.deepEqual(Buffer.from(result.stdout),Buffer.from(fixture.output,'latin1'),id+' '+route+' exact stdout');
    assert.deepEqual([...result.stderr],[],id+' '+route+' stderr');
    assert.equal(result.memoryBytes,16*1024*1024);
    executions.push({route,exitCode:result.exitCode,stdoutBase64:Buffer.from(result.stdout).toString('base64'),text:result.text,stderrBase64:Buffer.from(result.stderr).toString('base64'),memoryBytes:result.memoryBytes});
   }
   assert.equal(session.state,'idle');
   records.push({id,target,fixtureId:fixture.id,sourceSha256:sha256(fixture.source),cSha256:sha256(generated),wasmSha256:sha256(application),wasmBytes:application.length,expected:fixture.output,executions});
   console.log(id+': passed direct and worker exact-output checks');
  }
 }
} finally {await session.dispose();}
assert.deepEqual(await fingerprints(),before,'Composition source files stayed unchanged');
const receipt={status:'passed',compilerRevision:revision,compilerTree:tree,toolchain:execFileSync(process.env.EMCC,['--version'],{encoding:'utf8'}).split('\n')[0],host:{platform:process.platform,architecture:process.arch,node:process.version},sourceInputs:before,fixtures:fixtures.length,builds:records.length,executions:records.reduce((sum,entry)=>sum+entry.executions.length,0),records,scope:'Focused composed null-array runtime plus standalone error-transfer execution; local Emscripten4.0.23 only. Hosted pinned3.1.64/browser gates remain separate.'};
await writeFile(path.join(out,'results.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({status:receipt.status,fixtures:receipt.fixtures,builds:receipt.builds,executions:receipt.executions,compilerRevision:revision,compilerTree:tree}));
