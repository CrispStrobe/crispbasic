// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname);
const get=name=>JSON.parse(readFileSync(join(root,name+'.json'),'utf8'));
const baseline=[...get('baseline').results,...get('baseline-extra').results];
const candidate=get('candidate-initial');
const oracles=get('final-oracles');
const original=get('invariants');
const byId=records=>new Map(records.map(record=>[record.id,record]));
const baseById=byId(baseline),oracleById=byId(oracles.results);
const known=new Set(['sqrt-argument-continuation','sqrt-closing-continuation','sqrt-complete-before-continuation','continued-dim-negative-bound','read-data-builtin-error','array-initializer-comma-before-continuation','array-initializer-comma-after-continuation','array-query-axis-later-record','array-query-closing-record']);
const line=stdout=>/^(\d+):(\d+)(:.*)?\r\n$/.exec(stdout);
const results=[];
for(const probe of candidate.results) {
  const refs=oracleById.get(probe.id).routes;
  const wasm=refs.find(r=>r.name==='wasm'),native=refs.find(r=>r.name==='native');
  assert.equal(wasm.status,'completed',probe.id);
  assert.equal(native.status,'completed',probe.id);
  assert.equal(native.stdout,wasm.stdout,probe.id+' reference output');
  assert.equal(native.error,null,probe.id);assert.equal(wasm.error,null,probe.id);
  const expected=line(native.stdout);
  for(const actual of probe.routes.filter(r=>r.name.startsWith('compiled-'))) {
    const old=baseById.get(probe.id).routes.find(r=>r.name===actual.name);
    assert.equal(actual.status,0,probe.id);assert.equal(actual.stderr,'',probe.id);assert.equal(actual.error,null,probe.id);
    const seen=line(actual.stdout),previous=line(old.stdout);
    const retainedIdentityMismatch=known.has(probe.id);
    let correctedLine=false;
    if(expected) {
      assert.ok(seen,probe.id);assert.equal(seen[2],expected[2],probe.id+' ERL');
      correctedLine=previous[2]!==expected[2];
    } else assert.equal(actual.stdout,native.stdout,probe.id);
    if(retainedIdentityMismatch) {
      assert.notEqual(actual.stdout,native.stdout,probe.id);
      assert.deepEqual([seen[1],seen[3]],[previous[1],previous[3]],probe.id+' preexisting code/message');
      assert.notDeepEqual([previous[1],previous[3]],[expected[1],expected[3]],probe.id+' original mismatch');
    } else assert.equal(actual.stdout,native.stdout,probe.id+' complete output');
    results.push({id:probe.id,route:actual.name,expected:native.stdout,baseline:old.stdout,actual:actual.stdout,errorLineMatches:expected?true:null,correctedLine,retainedIdentityMismatch,fullOutputMatches:!retainedIdentityMismatch});
  }
}
const localRepo=resolve(process.env.CRISPBASIC_REVIEW_CANDIDATE_ROOT||join(root,'../crispbasic-error-fix'));
const implementation=process.env.CRISPBASIC_REVIEW_IMPLEMENTATION||'b0833c8';
const compiler=execFileSync('git',['show',implementation+':src/compiler/index.mjs'],{cwd:localRepo});
const compilerSha256=createHash('sha256').update(compiler).digest('hex');
assert.equal(compilerSha256,candidate.compilerSha256,'exact implementation compiler identity');
assert.equal(compilerSha256,original.candidate.compilerSha256,'invariance run compiler identity');
const provenance=JSON.parse(execFileSync('git',['show','origin/evidence/debug-basic-lines-20261202:validation/debug-basic-lines-20261202/review/provisional-erl-expectation.json'],{cwd:localRepo,encoding:'utf8'}));
assert.equal(candidate.results[0].source,provenance.source,'original counterexample is unchanged');
const summary={
  implementationLocalCommit:execFileSync('git',['rev-parse',implementation],{cwd:localRepo,encoding:'utf8'}).trim(),
  compilerSha256,baselineCompilerSha256:get('baseline').compilerSha256,
  upstreamCommit:'6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f',
  nativeSha256:'e3215501bfe36c1817e0fbab8db6a3d1ae21f97d84c5bec618af33afb8285bcb',
  wasmArtifactId:15644084397,
  wasmSha256:'0a6a56cde38da0287d677aaa2f0beddc7c6cd938a5a56b34683b88f6e7e81031',
  probeCases:candidate.results.length,referenceExecutions:oracles.results.length*2,
  nativeWasmOutputMatches:oracles.results.length,compiledExecutions:results.length,
  errorLineComparisons:results.filter(r=>r.errorLineMatches).length,
  errorLineMismatches:0,correctedLineComparisons:results.filter(r=>r.correctedLine).length,
  fullOutputMatches:results.filter(r=>r.fullOutputMatches).length,
  retainedPreexistingIdentityMismatches:results.filter(r=>r.retainedIdentityMismatch).length,
  invariantChecks:original.results.length,
  originalSourceUnchanged:true,
  assessment:'No introduced mismatch observed. All tested error-line positions match both pinned interpreters. Nine probes retain five preexisting error-code/message discrepancy classes; they are not counted as complete language parity.',
  results
};
writeFileSync(join(root,'review-summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(summary).filter(([key])=>key!=='results')),null,2));
