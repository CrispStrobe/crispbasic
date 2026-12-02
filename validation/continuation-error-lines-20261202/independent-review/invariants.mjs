// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {probes} from './fixtures.mjs';
const root=resolve(import.meta.dirname);
const baseline=resolve(process.argv[2]||join(root,'../crispbasic'));
const candidate=resolve(process.argv[3]||join(root,'../crispbasic-error-fix'));
const old=await import(pathToFileURL(join(baseline,'src/compiler/index.mjs')));
const next=await import(pathToFileURL(join(candidate,'src/compiler/index.mjs')));
const fixtures=await import(pathToFileURL(join(baseline,'tests/compiler-continuation-cases.mjs')));
const hash=s=>createHash('sha256').update(s).digest('hex');
const results=[];
for(const fixture of [...fixtures.continuationFixtures,...fixtures.continuationErrors]) for(const numericProfile of ['native-bbcsdl','binary64']) {
  const options={filename:'unchanged.bas',numericProfile};
  const a=old.compileSource(fixture.source,options),b=next.compileSource(fixture.source,options);
  assert.equal(b.c,a.c,fixture.name+' '+numericProfile);
  assert.deepEqual(b.sourceMap,a.sourceMap,fixture.name+' sourceMap');
  results.push({kind:'nontrapping-C-and-source-map',fixture:fixture.name,numericProfile,sha256:hash(a.c),equal:true});
}
for(const fixture of probes) for(const numericProfile of ['native-bbcsdl','binary64']) {
  const options={filename:'unchanged.bas',numericProfile,debug:true};
  const a=old.compileSource(fixture.source,options),b=next.compileSource(fixture.source,options);
  const hooks=c=>c.split('\n').filter(line=>/cb_debug_hook\(/.test(line));
  assert.deepEqual(hooks(b.c),hooks(a.c),fixture.id+' hook sites');
  assert.deepEqual(b.sourceMap,a.sourceMap,fixture.id+' sourceMap');
  results.push({kind:'debug-hook-sites-and-source-map',fixture:fixture.id,numericProfile,sha256:hash(hooks(a.c).join('\n')),equal:true});
}
for(const path of ['src/source.mjs','src/compiler/runtime.mjs','src/compiler/compact.mjs','src/debug-protocol.mjs','src/compiled-debug-session.mjs']) {
  const a=readFileSync(join(baseline,path)),b=readFileSync(join(candidate,path));assert.deepEqual(a,b,path);
  results.push({kind:'unchanged-source-input',path,sha256:hash(a),equal:true});
}
const identity=directory=>({path:directory,head:execFileSync('git',['rev-parse','HEAD'],{cwd:directory,encoding:'utf8'}).trim(),compilerSha256:hash(readFileSync(join(directory,'src/compiler/index.mjs')))});
writeFileSync(join(root,'invariants.json'),JSON.stringify({baseline:identity(baseline),candidate:identity(candidate),results},null,2)+'\n');
console.log(JSON.stringify({checks:results.length,nontrappingPrograms:fixtures.continuationFixtures.length+fixtures.continuationErrors.length,debugProbePrograms:probes.length,passed:results.every(r=>r.equal)}));
