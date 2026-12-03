import {compileSource} from '../../crispbasic-data-syntax/src/compiler/index.mjs';
import runtime from '../../crispbasic-data-syntax/src/compiler/runtime.mjs';
import {compileSource as baseCompile} from './baseline/src/compiler/index.mjs';
import baseRuntime from './baseline/src/compiler/runtime.mjs';
import {createNativeSession} from '../../crispbasic-data-syntax/src/native-session.mjs';
import {createWasmSession} from '../../crispbasic-data-syntax/src/wasm-session.mjs';
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const out=new URL('.',import.meta.url),results=[];
const h='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 DIM a(1),a$(0):s$="abc":a$(0)="def"\n30 READ x\n40 END\n100 DATA ';
const cases=['s$+(a$(0)+(missing+))','s$+(a$(0)+(1/0+))','s$+("x"+(a$(0)+1)+)','(s$+a$(0))+','s$+(-a$(0))+','s$+(a$(2)+)','s$+(missing$(0)+)','s$+(a$(0)+(1+(2+)))','s$+(a$(0)+(missing(1+)))','s$+(a$(0)+(a(1+)))','s$+(a$(0)+(a(2)+))'].map((data,i)=>({id:'nested-'+i,source:h+data+'\n'}));
cases.push({id:'recovery-after-nested-owned-error',source:'10 DIM a$(0):a$(0)="x":s$="abc"\n20 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 60\n30 READ n%\n40 END\n60 RESTORE 200\n70 READ n%\n80 PRINT ;n%\n90 END\n100 DATA s$+(a$(0)+missing+)\n200 DATA 9\n'});
cases.push({id:'structure-call-nested-data-error',source:'10 DIM s{text$}:s.text$="kept":s$="abc"\n20 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";s.text$:END\n30 PROCtake(s{},FNread)\n40 END\n100 DEF FNread\n110 READ n%\n120 =n%\n200 DEF PROCtake(t{},n%)\n210 PRINT "unexpected"\n220 ENDPROC\n300 DATA s$+("x"+missing+)\n'});
mkdirSync(new URL('generated/',out),{recursive:true});
for(const f of cases){
 const r={...f,routes:{}};
 for(const [name,create] of [['native',createNativeSession],['wasm',createWasmSession]]){
  const s=create();try{const x=await s.run(f.source,{filename:f.id+'.bas',timeoutMs:1000});r.routes[name]={status:x.status,output:Buffer.from(x.output).toString('latin1'),error:x.error};}catch(e){r.routes[name]={error:e.message};}finally{await s.dispose();}
 }
 for(const p of ['native-bbcsdl','binary64']){
  const stem=new URL('generated/'+f.id+'-'+p,out).pathname;
  try{writeFileSync(stem+'.c',compileSource(f.source,{numericProfile:p}).c);const c=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-fsanitize=address,undefined','-fno-sanitize-recover=all',stem+'.c','-lm','-o',stem],{timeout:30000,encoding:'utf8'});if(c.status!==0)throw new Error(c.stderr);const x=spawnSync(stem,[],{timeout:1500,encoding:'utf8',env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});r.routes[p]={status:x.status,output:x.stdout,error:x.stderr||x.error?.message};}catch(e){r.routes[p]={error:e.message};}
 }
 r.match=Object.values(r.routes).every(x=>x.output===r.routes.native.output&&x.status!=='error'&&(typeof x.status==='string'||x.status===0));
 results.push(r);console.log(JSON.stringify({id:f.id,match:r.match,routes:r.routes}));
}
const invariance=[];
const normals=['PRINT 1\nEND\n','DIM a%(1):a%(0)=3:PRINT a%(0)\nEND\n','ON ERROR PRINT ERR:END\nx=1/0\n','s$="g"\nPROCtest\nPRINT s$\nEND\nDEF PROCtest\nLOCAL s$\ns$="x"\nENDPROC\n','DIM s{x%}\nON ERROR PRINT ERR:END\nPROCtake(s{},1)\nEND\nDEF PROCtake(t{},n%)\nt.x%=n%\nENDPROC\n','DIM a%(1),b%(1):a%()=1,2:b%()=a%()+3\nPRINT SUM(b%())\nEND\n'];
for(let i=0;i<normals.length;i++)for(const p of ['native-bbcsdl','binary64'])for(const debug of [false,true]){
 const a=baseCompile(normals[i],{numericProfile:p,debug}),b=compileSource(normals[i],{numericProfile:p,debug});
 const oldRuntime=baseRuntime.replace(/\blong double\b/g,'cb_real'),newRuntime=runtime.replace(/\blong double\b/g,'cb_real');
 if(!a.c.includes(oldRuntime)||!b.c.includes(newRuntime))throw new Error('runtime normalization missing');
 const same=a.c.replace(oldRuntime,'<runtime>')===b.c.replace(newRuntime,'<runtime>');
 invariance.push({id:i,profile:p,debug,same,sourceMapSame:JSON.stringify(a.sourceMap)===JSON.stringify(b.sourceMap)});
 if(!same)throw new Error('unexpected non-DATA emitter change '+JSON.stringify(invariance.at(-1)));
}
const hashes={};for(const p of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes[p]=createHash('sha256').update(readFileSync(new URL('../../crispbasic-data-syntax/'+p,import.meta.url))).digest('hex');
writeFileSync(new URL('review.json',out),JSON.stringify({hashes,results,invariance},null,2)+'\n');
