import {writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createNativeSession} from '/workspace/scratch/de65083529fd/crispbasic/src/native-session.mjs';
import {createWasmSession} from '/workspace/scratch/de65083529fd/crispbasic/src/wasm-session.mjs';
import {compileSource} from '/workspace/scratch/85104f558d01/crispbasic/src/compiler/index.mjs';
import {probes as originals} from './original-fixtures.mjs';
const dir=import.meta.dirname;
const join=(...lines)=>lines.join('\n')+'\n';
const wrap=(body,...after)=>join('10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','20 '+body,'30 PRINT "OK"','40 END',...after);
const cases=originals.filter(p=>/sqrt|dim-negative|initializer-comma|array-query|data-builtin/.test(p.id));
for(const [id,body,after=[]] of [
 ['sqrt-simple','x=SQR(-1)'],['sqrt-negative-zero','x=SQR(-0.0):PRINT ;x'],['sqrt-negative-tiny','x=SQR(-1E-100)'],['sqrt-string','x=SQR("x")'],
 ['dim-negative-first','DIM a%(-1,FNside)', ['100 DEF FNside:PRINT "SIDE":=0']],
 ['dim-negative-later','DIM a%(FNside,-1)', ['100 DEF FNside:PRINT "SIDE":=0']],
 ['dim-negative-fraction','DIM a%(-0.5):PRINT ;DIM(a%(),1)'],['dim-string','DIM a%("x")'],
 ['dim-redim','DIM a%(0):DIM a%(1)'],['dim-negative-array-string','DIM a$(-1)'],
 ['initializer-extra-side','DIM a%(0):a%()=1,FNside',['100 DEF FNside:PRINT "SIDE":=0']],
 ['initializer-in-capacity-overflow','DIM a%(0):a%()=1E100,FNside',['100 DEF FNside:PRINT "SIDE":=0']],
 ['initializer-in-capacity-type','DIM a%(0):a%()="x",FNside',['100 DEF FNside:PRINT "SIDE":=0']],
 ['initializer-string-extra','DIM a$(0):a$()="first","extra"'],
 ['axis-zero','DIM a%(1):x=DIM(a%(),0)'],['axis-negative','DIM a%(1):x=DIM(a%(),-1)'],
 ['axis-string','DIM a%(1):x=DIM(a%(),"x")'],['axis-huge','DIM a%(1):x=DIM(a%(),1E100)'],
 ['axis-wrap','DIM a%(1):x=DIM(a%(),4294967297):PRINT ;x'],
 ['unknown-array-read','x=missing(0)'],['unknown-array-write','missing(0)=1'],
 ['local-array-read','PROCfoo',['100 DEF PROCfoo:LOCAL a():PRINT a(0):ENDPROC']],
 ['passed-null-array-read','PROCfoo(missing())',['100 DEF PROCfoo(a()):PRINT a(0):ENDPROC']],
 ['data-unknown-array','READ x',['100 DATA missing(0)']],
 ['data-unknown-sin','READ x',['100 DATA SIN(0)']],
 ['data-unknown-fn','READ x',['100 DATA FNvalue(0)','200 DEF FNvalue(n)=n']],
 ['data-known-array','DIM arr(0):arr(0)=23:READ x:PRINT ;x',['100 DATA arr(0)']],
 ['data-known-array-negative','DIM arr(0):READ x',['100 DATA arr(-1)']],
 ['data-unknown-array-bad-index','READ x',['100 DATA missing(1/0)']],
 ['data-unknown-array-string-index','READ x',['100 DATA missing("x")']],
 ['data-local-array','PROCfoo',['100 DATA a(0)','200 DEF PROCfoo:LOCAL a():READ x:ENDPROC']],
 ['data-empty','READ x',['100 DATA']],['data-invalid','READ x',['100 DATA )']],
])cases.push({id,source:wrap(body,...after)});
// Handler snapshots after a failed list preserve successful prefix writes.
cases.push({id:'initializer-partial-numeric',source:join('10 DIM a%(0):a%(0)=9','20 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";a%(0):END','30 a%()=1,2','40 END')});
cases.push({id:'initializer-partial-string',source:join('10 DIM a$(0):a$(0)="old"','20 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";a$(0):END','30 a$()="new","extra"','40 END')});
const results=[];
for(const p of cases){const r={...p,sha256:createHash('sha256').update(p.source).digest('hex'),routes:[]};
 for(const name of ['native','wasm']){const session=name==='native'?createNativeSession({timeoutMs:1000}):createWasmSession({timeoutMs:1000});try{const out=await session.run(p.source,{filename:p.id+'.bas'});r.routes.push({name,status:out.status,output:Buffer.from(out.output||[]).toString('latin1'),error:out.error??null});}catch(e){r.routes.push({name,error:String(e)});}finally{session.dispose();}}
 if(process.argv.includes('--compile'))for(const numericProfile of ['native-bbcsdl','binary64']){try{const c=compileSource(p.source,{numericProfile});const path=dir+'/'+p.id+'-'+numericProfile;writeFileSync(path+'.c',c.c);const cc=spawnSync('gcc',['-O2','-std=c99',path+'.c','-lm','-o',path],{encoding:'utf8',timeout:30000});if(cc.status)throw Error(cc.stderr);const out=spawnSync(path,[],{encoding:'utf8',timeout:1000});r.routes.push({name:numericProfile,status:out.status,output:out.stdout,error:out.error?String(out.error):out.stderr});}catch(e){r.routes.push({name:numericProfile,error:String(e)});}}
 results.push(r);writeFileSync(dir+'/results.json',JSON.stringify({results},null,2)+'\n');console.log(p.id,JSON.stringify(r.routes));}
