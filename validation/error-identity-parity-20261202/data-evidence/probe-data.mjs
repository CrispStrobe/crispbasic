import {createNativeSession} from '../crispbasic-data/src/native-session.mjs';
import {createWasmSession} from '../crispbasic-data/src/wasm-session.mjs';
import {compileSource} from '../crispbasic-data/src/compiler/index.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const root='/workspace/scratch/85104f558d01/crispbasic';
const header='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const wrap=(body,data)=>header+body+'\n100 END\n200 DATA '+data+'\n';
const cases=[
['original',header+'20 dummy%=1+\\\n30 \\1\n70 READ n%\n100 END\n200 DATA SQR(-1)\n'],
['ordinary-missing',header+'70 n%=missing%(1/0)\n100 END\n'],
['missing-array',wrap('70 READ n%','missing%(1/0)')],
['builtin-array-before-index',wrap('70 READ n%','SQR(1/0)')],
['lowercase-undefined',wrap('70 READ n%','sqr(1/0)')],
['lowercase-defined',wrap('20 DIM sqr(2):sqr(1)=42\n70 READ n%:PRINT ;n%','sqr(1)')],
['uppercase-tokenized-array',wrap('20 DIM SQR(2):SQR(1)=42\n70 READ n%:PRINT ;n%','SQR(1)')],
['missing-text-index',wrap('70 READ n%','SQR("x")')],
['present-array-zero-divisor',wrap('20 DIM sqr(2)\n70 READ n%','sqr(1/0)')],
['present-array-bad-index',wrap('20 DIM sqr(2)\n70 READ n%','sqr(3)')],
['present-array-string-index',wrap('20 DIM sqr(2)\n70 READ n%','sqr("x")')],
['present-array-case',wrap('20 DIM sqr(2)\n70 READ n%','SQR(1)')],
['scalar-same-name',wrap('20 sqr=42\n70 READ n%','sqr(1)')],
['null-local','10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 PROCtest\n100 END\n150 DEF PROCtest\n160 LOCAL sqr()\n170 READ n%\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['unused-function',wrap('70 READ n%','FNbad(1/0)')],
['undefined-left','10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n70 READ n%\n100 END\n200 DATA missing+SQR(1/0)\n'],
['index-before-later-expression',wrap('20 DIM a(1,1)\n70 READ n%','a(2,1/0)')],
['null-parameter',header+'20 PROCtest(sqr())\n100 END\n150 DEF PROCtest(sqr())\n170 READ n%\n180 ENDPROC\n200 DATA sqr(1/0)\n'],
['missing-single-scalar',wrap('70 READ n%','SQR')]
];
const results=[];
for(const [id,source] of cases){
 const result={id,source};
 for(const backend of ['native','wasm']){
  const session=backend==='native'?createNativeSession({executable:root+'/.build/crispbasic-native'}):createWasmSession({moduleUrl:new URL('file://'+root+'/.build/wasm/crispbasic.mjs')});
  try {const r=await session.run(source,{timeoutMs:1000});result[backend]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error};} catch(e){result[backend]={error:String(e)}} finally{await session.dispose()}
 }
 for(const profile of ['native-bbcsdl','binary64']){
  let dir;
  try{const c=compileSource(source,{numericProfile:profile}).c;dir=mkdtempSync(tmpdir()+'/data-probe-');writeFileSync(dir+'/p.c',c);execFileSync('gcc',['-std=c99','-O1',dir+'/p.c','-lm','-o',dir+'/p']);const r=spawnSync(dir+'/p',[],{timeout:1000,encoding:'utf8'});result[profile]={status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?.message};}
  catch(e){result[profile]={error:e.message}}finally{if(dir)rmSync(dir,{recursive:true,force:true})}
 }
 results.push(result);console.log(JSON.stringify(result));
}
writeFileSync(new URL('./baseline-data.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
