import {createWasmSession} from '../../crispbasic-data-syntax/src/wasm-session.mjs';
import {createNativeSession} from '../../crispbasic-data-syntax/src/native-session.mjs';
import {compileSource} from '../../crispbasic-data-syntax/src/compiler/index.mjs';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
const h='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 DIM a(1):s$="abc"\n30 READ x\n40 END\n100 DATA ';
const cases=[['owned-left-before-syntax','s$+"x"+)'],['nested-owned-before-syntax','s$+("x"+)'],['owned-group-before-close','(s$'],['arithmetic-before-close','(1/0'],['unknown-before-close','(missing'],['unknown-array-before-syntax','SQR(-1)+'],['known-array-index-syntax','a(1+)'],['known-array-index-arithmetic','a(1/0+)'],['unknown-index-syntax','missing(1+)'],['grouped-syntax','(1+)'],['two-owned-before-unknown','s$+("x"+missing+)'],['binary-type-before-syntax','(s$+1)+'],['unary-type-before-syntax','(-s$)+'],['comparison-type-before-syntax','(s$=1)+'],['reverse-type-before-syntax','(1+s$)+'],['nested-type-before-syntax','s$+(s$+1)+']];
const records=[],directory=mkdtempSync(tmpdir()+'/data-extra-');
for(const [id,data] of cases){const source=h+data+'\n',r={id,source,routes:{}};for(const [n,create] of [['native',createNativeSession],['wasm',createWasmSession]]){const s=create();try{const x=await s.run(source,{timeoutMs:1000});r.routes[n]={status:x.status,output:Buffer.from(x.output).toString('latin1'),error:x.error};}finally{await s.dispose();}}
for(const p of ['native-bbcsdl','binary64']){try{writeFileSync(directory+'/p.c',compileSource(source,{numericProfile:p}).c);const c=spawnSync('gcc',['-std=c99','-O1',directory+'/p.c','-lm','-o',directory+'/p'],{timeout:30000,encoding:'utf8'});if(c.status!==0)throw new Error(c.stderr);const x=spawnSync(directory+'/p',[],{timeout:1000,encoding:'utf8'});r.routes[p]={status:x.status,output:x.stdout,error:x.stderr||x.error?.message};}catch(e){r.routes[p]={error:e.message};}}records.push(r);console.log(JSON.stringify(r));}
writeFileSync(new URL('extra-ownership-candidate.json',import.meta.url),JSON.stringify(records,null,2)+'\n');rmSync(directory,{recursive:true,force:true});
