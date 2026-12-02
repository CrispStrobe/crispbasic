import {createNativeSession} from '../crispbasic-data/src/native-session.mjs';
import {createWasmSession} from '../crispbasic-data/src/wasm-session.mjs';
import {compileSource} from '../crispbasic-data/src/compiler/index.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const header='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const cases=[
 ['continued-unknown-index',header+'20 x%=missing%(\\\n70 \\1/0)\n100 END\n'],
 ['continued-unknown-open',header+'20 x%=missing%\\\n70 \\(1/0)\n100 END\n'],
 ['continued-write-index','10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 80\n20 missing%(\\\n70 \\1/0)=1\n80 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n90 x%=missing%(1/0)\n100 END\n'],
 ['continued-slice-index',header+'20 MID$(missing$(\\\n70 \\1/0),1)="x"\n100 END\n'],
]
const results=[];
for(const [id,source] of cases){const result={id,source};
 for(const backend of ['native','wasm']){const session=backend==='native'?createNativeSession():createWasmSession();try{const r=await session.run(source,{timeoutMs:1000});result[backend]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error}}catch(e){result[backend]={error:String(e)}}finally{await session.dispose()}}
 for(const profile of ['native-bbcsdl','binary64']){let dir;try{const c=compileSource(source,{numericProfile:profile}).c;dir=mkdtempSync(tmpdir()+'/data-probe-');writeFileSync(dir+'/p.c',c);execFileSync('gcc',['-std=c99','-O1',dir+'/p.c','-lm','-o',dir+'/p']);const r=spawnSync(dir+'/p',[],{timeout:1000,encoding:'utf8'});result[profile]={status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?.message};}catch(e){result[profile]={error:e.message}}finally{if(dir)rmSync(dir,{recursive:true,force:true})}}
 results.push(result);console.log(JSON.stringify(result));}
writeFileSync(new URL('./continued-data.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
