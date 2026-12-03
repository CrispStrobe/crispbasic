import {writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from '../array-review/src/compiler/index.mjs';
import {compileSource as compileBaseline} from '../scalar-review/src/compiler/index.mjs';
import {createNativeSession} from '../array-review/src/native-session.mjs';
import {createWasmSession} from '../array-review/src/wasm-session.mjs';
const dir=new URL('./',import.meta.url).pathname;
const programs=[];
const source=(...lines)=>lines.join('\n')+'\n';
const twoNull=(a,b,stmt)=>source('10 ON ERROR GOTO 40',`20 DIM ${a}(-1)`,'30 END','40 ON ERROR GOTO 70',`50 DIM ${b}(-1)`,'60 END','70 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END',`80 ${stmt}`,'90 PRINT "ok"','100 END');
for(const [a,b] of [['a','b%'],['a%','b%%'],['a$','b&'],['a#','b'],['a%%','b%%'],['a$','b$']])
 programs.push({name:`two-null-types-${programs.length}`,source:twoNull(a,b,`SWAP ${a}(),${b}()`)});
programs.push({name:'self-null-string',source:source('10 ON ERROR GOTO 40','20 DIM a$(-1)','30 END','40 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','50 SWAP a$(),a$()','60 DIM a$(1):a$()="value":PRINT a$(0);":";a$(1)','70 END')});
programs.push({name:'swap-null-then-array-alias',source:source('10 ON ERROR GOTO 40','20 DIM a$(-1)','30 END','40 DIM b$(0):b$(0)="live"','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 PROCalias(b$())','70 PRINT a$(0)','80 ON ERROR PRINT ;ERR;":";REPORT$:END','90 PRINT DIM(b$())','100 END','110 DEF PROCalias(x$())','120 SWAP a$(),b$()','130 x$(0)+="!"','140 ENDPROC')});
programs.push({name:'post-dot-unknown-right-name',source:source('10 ON ERROR GOTO 40','20 DIM a(-1)','30 END','40 DIM c(0)','50 ON ERROR GOTO 80','60 c()=a().z()','70 END','80 PRINT ;ERR;":";ERL;":";REPORT$','90 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','100 PRINT DIM(z())','110 END')});
programs.push({name:'dot-null-preserves-values',source:source('10 ON ERROR GOTO 40','20 DIM a(-1)','30 END','40 DIM b(1,1),c(0):c(0)=9','50 ON ERROR PRINT ;ERR;":";ERL;":";c(0):END','60 c()=a().b()','70 END')});
programs.push({name:'dot-null-string-preserves-values',source:source('10 ON ERROR GOTO 40','20 DIM a$(-1)','30 END','40 DIM b$(1,1),c$(1):c$()="kept"','50 ON ERROR PRINT ;ERR;":";ERL;":";c$(0);":";c$(1):END','60 c$()=a$().b$()','70 END')});
programs.push({name:'dot-left-missing-right-null',source:source('10 ON ERROR GOTO 40','20 DIM b(-1)','30 END','40 DIM c(0)','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 c()=z().b()','70 END')});
programs.push({name:'swap-left-null-right-unknown',source:source('10 ON ERROR GOTO 40','20 DIM a(-1)','30 END','40 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','50 SWAP a(),z()','60 END')});
programs.push({name:'swap-left-unknown-right-null',source:source('10 ON ERROR GOTO 40','20 DIM a(-1)','30 END','40 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','50 SWAP z(),a()','60 END')});
programs.push({name:'failed-destination-null-to-live',source:source('10 ON ERROR GOTO 40','20 a%(1 DIV 0)=1','30 END','40 DIM b%(0):b%(0)=17','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 SWAP a%(),b%()','70 PRINT ;a%(0)','80 END')});
programs.push({name:'failed-bound-type-null-to-live',source:source('10 ON ERROR GOTO 40','20 DIM a$("invalid")','30 END','40 DIM b$(0):b$(0)="live"','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 SWAP a$(),b$()','70 PRINT a$(0)','80 END')});
programs.push({name:'continued-dot-unknown-name-still-early',source:source('10 ON ERROR GOTO 40','20 DIM b(-1)','30 END','40 DIM c(0)','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 c()=z(\\','65 \\).b()','70 END')});
programs.push({name:'continued-dot-null-before-following-statement',source:source('10 ON ERROR GOTO 40','20 DIM a(-1)','30 END','40 DIM b(0),c(0)','50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','60 c()=a().b(\\','65 \\):\\','70 \\PRINT "wrong"','80 END')});
const results=[];
for(const p of programs){
 await writeFile(dir+p.name+'.bas',p.source);
 const row={...p,sha256:createHash('sha256').update(p.source).digest('hex'),runs:[]};
 for(const backend of ['native','wasm']){const session=backend==='native'?createNativeSession():createWasmSession();try {const r=await session.run(p.source,{filename:p.name+'.bas'});row.runs.push({backend,status:r.status,error:r.error,exitCode:r.exitCode,signal:r.signal,stdout:Buffer.from(r.output).toString('latin1')});}finally{await session.dispose();}}
 for(const numericProfile of ['native-bbcsdl','binary64']){
  const file=dir+p.name+'-'+numericProfile;
  try {
   const {c}=compileSource(p.source,{numericProfile});
   await writeFile(file+'.c',c);
   const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(built.status!==0) throw new Error(JSON.stringify({file,...built}));
   const run=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
   row.runs.push({numericProfile,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error});
  }catch(e){row.runs.push({numericProfile,error:{name:e.name,code:e.code,message:e.message,line:e.line,column:e.column}});}
 }
 row.parity=row.runs.every(r=>r.stdout===row.runs[0].stdout&&(r.status==='completed'||r.status===0)&&!r.error&&!r.signal);
 results.push(row);await writeFile(dir+'array-binding-results.json',JSON.stringify(results,null,2)+'\n');console.log(p.name,row.parity?'PASS':'MISMATCH',JSON.stringify(row.runs));
}
