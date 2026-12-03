import {writeFile} from 'node:fs/promises';import {spawnSync} from 'node:child_process';
import {compileSource} from '../array-review/src/compiler/index.mjs';import {compileSource as compileBaseline} from '../scalar-review/src/compiler/index.mjs';
import {createNativeSession} from '../array-review/src/native-session.mjs';import {createWasmSession} from '../array-review/src/wasm-session.mjs';
const dir=new URL('./',import.meta.url).pathname,rows=[];
const programs=[
 ['local-left-null-dot','PROCtest\nEND\nDEF PROCtest\nLOCAL a()\nDIM b(0),c(0)\nON ERROR LOCAL PRINT ;ERR;":";REPORT$:ENDPROC\nc()=a().b()\nENDPROC\n'],
 ['private-left-null-dot','PROCtest\nEND\nDEF PROCtest\nPRIVATE a()\nDIM b(0),c(0)\nON ERROR LOCAL PRINT ;ERR;":";REPORT$:ENDPROC\nc()=a().b()\nENDPROC\n'],
 ['parameter-local-left-null-dot','PROCtest\nEND\nDEF PROCtest\nLOCAL a()\nDIM b(0),c(0)\nON ERROR LOCAL PRINT ;ERR;":";REPORT$:ENDPROC\nPROCinner(a())\nENDPROC\nDEF PROCinner(x())\nc()=x().b()\nENDPROC\n'],
 ['return-created-left-null-dot','PROCtest(a())\nDIM b(0),c(0)\nON ERROR PRINT ;ERR;":";REPORT$:END\nc()=a().b()\nEND\nDEF PROCtest(RETURN x())\nENDPROC\n']
];
for(const [name,source] of programs){await writeFile(dir+name+'.bas',source);const row={name,source,runs:[]};
 for(const backend of ['native','wasm']){const session=backend==='native'?createNativeSession():createWasmSession();try{const r=await session.run(source);row.runs.push({backend,status:r.status,error:r.error,exitCode:r.exitCode,signal:r.signal,stdout:Buffer.from(r.output).toString('latin1')});}finally{await session.dispose();}}
 for(const [revision,compile] of [['baseline',compileBaseline],['candidate',compileSource]]) for(const numericProfile of ['native-bbcsdl','binary64']){
  const file=dir+name+'-'+revision+'-'+numericProfile;
  try{await writeFile(file+'.c',compile(source,{numericProfile}).c);const built=spawnSync('gcc',['-std=c99','-O1',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});if(built.status!==0)throw Error(built.stderr);const r=spawnSync(file,[],{encoding:'latin1',timeout:5000});row.runs.push({revision,numericProfile,status:r.status,signal:r.signal,stdout:r.stdout,stderr:r.stderr});}
  catch(e){row.runs.push({revision,numericProfile,error:{name:e.name,code:e.code,message:e.message,line:e.line,column:e.column}});}
 }
 rows.push(row);await writeFile(dir+'null-kinds-results.json',JSON.stringify(rows,null,2)+'\n');console.log(name,JSON.stringify(row.runs));
}
