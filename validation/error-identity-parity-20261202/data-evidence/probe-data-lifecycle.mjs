import {createNativeSession} from '../crispbasic-data/src/native-session.mjs';
import {createWasmSession} from '../crispbasic-data/src/wasm-session.mjs';
import {compileSource} from '../crispbasic-data/src/compiler/index.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const header='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const cases=[
 ...[
 ['failed-dim','DIM a(1/0)'], ['negative-dim','DIM a(-1)'], ['read-target','READ a(0)'],
 ['input-target','INPUT a(0)'], ['swap-target','b=1:SWAP a(0),b'],
 ['whole-scalar-target','a()=1'], ['whole-array-target','DIM b(1):a()=b()'],
 ['sum-query','x=SUM(a())'], ['dim-query','x=DIM(a())'],
 ].map(([id,statement])=>[id,'10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 60\n20 '+statement+'\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n200 DATA a(1/0)\n']),
 ['unvisited-local',header+'20 IF 0 THEN PROCtest\n70 READ n%\n100 END\n150 DEF PROCtest\n160 LOCAL sqr()\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
 ['unvisited-dim',header+'20 IF 0 THEN DIM sqr(1)\n70 READ n%\n100 END\n200 DATA sqr(1/0)\n'],
 ['slice-target','10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 60\n20 MID$(sqr$(0),1)="x"\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n200 DATA sqr$(1/0)\n'],
 ['return-element-target','10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 60\n20 PROCtest(a(1/0))\n60 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n150 DEF PROCtest(RETURN z)\n180 ENDPROC\n200 DATA a(1/0)\n'],
 ['after-private',header+'20 PROCtest\n70 READ n%\n100 END\n150 DEF PROCtest\n160 PRIVATE sqr()\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
 ['after-formal',header+'20 DIM b(1):PROCtest(b())\n70 READ n%\n100 END\n150 DEF PROCtest(sqr())\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
]
const results=[];
for(const [id,source] of cases){const result={id,source};
 for(const backend of ['native','wasm']){const session=backend==='native'?createNativeSession():createWasmSession();try{const r=await session.run(source,{timeoutMs:1000});result[backend]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error}}catch(e){result[backend]={error:String(e)}}finally{await session.dispose()}}
 for(const profile of ['native-bbcsdl','binary64']){let dir;try{const c=compileSource(source,{numericProfile:profile}).c;dir=mkdtempSync(tmpdir()+'/data-probe-');writeFileSync(dir+'/p.c',c);execFileSync('gcc',['-std=c99','-O1',dir+'/p.c','-lm','-o',dir+'/p']);const r=spawnSync(dir+'/p',[],{timeout:1000,encoding:'utf8'});result[profile]={status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?.message};}catch(e){result[profile]={error:e.message}}finally{if(dir)rmSync(dir,{recursive:true,force:true})}}
 results.push(result);console.log(JSON.stringify(result));}
writeFileSync(new URL('./lifecycle-data.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
