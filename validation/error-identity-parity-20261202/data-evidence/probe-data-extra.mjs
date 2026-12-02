import {createNativeSession} from '../crispbasic-data/src/native-session.mjs';
import {createWasmSession} from '../crispbasic-data/src/wasm-session.mjs';
import {compileSource} from '../crispbasic-data/src/compiler/index.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const header='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const cases=[
['undefined-write',header+'70 missing%(1/0)=1\n100 END\n'],
['undefined-read-before-fn',header+'70 n%=missing%(FNside)\n100 END\n200 DEF FNside\n210 PRINT "unexpected"\n220 =1\n'],
['undefined-write-before-fn',header+'70 missing%(FNside)=1\n100 END\n200 DEF FNside\n210 PRINT "unexpected"\n220 =1\n'],
['string-read-then-numeric',header+'70 READ s$:PRINT s$\n80 RESTORE:READ n%\n100 END\n200 DATA SQR(1/0)\n'],
['restore-and-read-cursor',header+'20 DIM sqr(1,1):sqr(1,0)=42\n70 READ n%,m%:PRINT ;n%;",";m%\n80 RESTORE:READ n%:PRINT ;n%:x%=1 DIV 0\n100 END\n200 DATA sqr(1,0),7\n'],
['after-local',header+'20 PROCtest\n70 READ n%\n100 END\n150 DEF PROCtest\n160 LOCAL sqr()\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['after-local-dimensioned',header+'20 PROCtest\n70 READ n%\n100 END\n150 DEF PROCtest\n160 LOCAL sqr():DIM sqr(1)\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['private-null',header+'20 PROCtest\n100 END\n150 DEF PROCtest\n160 PRIVATE sqr()\n170 READ n%\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['after-write-fail','10 ON ERROR GOTO 60\n20 sqr(1/0)=1\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n200 DATA sqr(1/0)\n'],
['repeated-read','10 FOR i%=1 TO 3:PROCtest:NEXT\n100 END\n150 DEF PROCtest\n160 ON ERROR LOCAL PRINT ;ERR;":";ERL;":";REPORT$:ENDPROC\n170 READ n%\n180 ENDPROC\n200 DATA SQR(1/0)\n'],
['return-null','10 PROCtest(sqr())\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n150 DEF PROCtest(RETURN a())\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['indexed-string-success',header+'20 DIM sqr$(1):sqr$(1)="7"\n70 READ s$:PRINT s$\n80 RESTORE:READ n%\n100 END\n200 DATA sqr$(1)\n'],
];
const results=[];
for(const [id,source] of cases){const result={id,source};
 for(const backend of ['native','wasm']){const session=backend==='native'?createNativeSession():createWasmSession();try{const r=await session.run(source,{timeoutMs:1000});result[backend]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error}}catch(e){result[backend]={error:String(e)}}finally{await session.dispose()}}
 for(const profile of ['native-bbcsdl','binary64']){let dir;try{const c=compileSource(source,{numericProfile:profile}).c;dir=mkdtempSync(tmpdir()+'/data-probe-');writeFileSync(dir+'/p.c',c);execFileSync('gcc',['-std=c99','-O1',dir+'/p.c','-lm','-o',dir+'/p']);const r=spawnSync(dir+'/p',[],{timeout:1000,encoding:'utf8'});result[profile]={status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?.message};}catch(e){result[profile]={error:e.message}}finally{if(dir)rmSync(dir,{recursive:true,force:true})}}
 results.push(result);console.log(JSON.stringify(result));}
writeFileSync(new URL('./extra-data.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
