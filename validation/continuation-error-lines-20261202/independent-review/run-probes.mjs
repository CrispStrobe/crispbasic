// SPDX-License-Identifier: BSD-3-Clause
import {writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {probes} from './fixtures.mjs';
const directory=resolve(import.meta.dirname);
const referenceRoot=resolve(process.env.CRISPBASIC_REVIEW_REFERENCE_ROOT||join(directory,'../crispbasic'));
const candidateRoot=resolve(process.argv[2]||referenceRoot);
const tag=process.argv[3]||'baseline';
const oracleOnly=process.argv.includes('--oracle-only');
const start=Number(process.argv.find(arg=>arg.startsWith('--start='))?.split('=')[1]||0);
const {createWasmSession}=await import(pathToFileURL(join(referenceRoot,'src/wasm-session.mjs')));
const {createNativeSession}=await import(pathToFileURL(join(referenceRoot,'src/native-session.mjs')));
const {compileSource}=await import(pathToFileURL(join(candidateRoot,'src/compiler/index.mjs')));
const compilerSha256=createHash('sha256').update(readFileSync(join(candidateRoot,'src/compiler/index.mjs'))).digest('hex');
const output=join(directory,tag);mkdirSync(output,{recursive:true});
const results=[];
for(const probe of probes.slice(start)) {
  const record={...probe,routes:[]};
  for(const name of ['wasm','native']) {
    if(name==='native'&&!existsSync(join(referenceRoot,'.build/crispbasic-native'))) continue;
    const s=name==='wasm'?createWasmSession():createNativeSession();
    try {const r=await s.run(probe.source,{filename:probe.id+'.bas'});
      record.routes.push({name,status:r.status,stdout:Buffer.from(r.output||[]).toString('latin1'),error:r.error??null});
    }catch(error){record.routes.push({name,error:String(error)});}finally {s.dispose();}
  }
  if(!oracleOnly) for(const numericProfile of ['native-bbcsdl','binary64']) {
    const name='compiled-'+numericProfile;
    try {
      const generated=compileSource(probe.source,{numericProfile,filename:probe.id+'.bas'});
      const c=join(output,probe.id+'-'+numericProfile+'.c'),bin=c+'.bin';writeFileSync(c,generated.c);
      const cc=spawnSync('gcc',['-std=c99','-O2',c,'-lm','-o',bin],{timeout:30000,encoding:'utf8'});
      if(cc.status!==0) throw Error(cc.stderr||cc.error);
      const r=spawnSync(bin,[],{timeout:5000,encoding:'utf8',maxBuffer:1<<20});
      record.routes.push({name,status:r.status,signal:r.signal,stdout:r.stdout,stderr:r.stderr,error:r.error?String(r.error):null});
    }catch(error){record.routes.push({name,error:String(error)});}
  }
  results.push(record);
  writeFileSync(join(directory,tag+'.json'),JSON.stringify({tag,candidateRoot,compilerSha256,start,results},null,2)+'\n');
  console.log(probe.id,JSON.stringify(record.routes.map(x=>({route:x.name,out:x.stdout,error:x.error,status:x.status}))));
}
