import {createWasmSession} from '../crispbasic-error-fix/src/wasm-session.mjs';
import {continuationErrors} from '../crispbasic-error-fix/tests/compiler-continuation-cases.mjs';
const results=[];
for(const f of continuationErrors){
 const lines=f.source.trimEnd().split('\n').map((line,i)=>(i+2)*10+' '+line.replace(/^\d+\s+/,''));
 const source='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n'+lines.join('\n')+'\n';
 const session=createWasmSession();
 const r=await session.run(source); await session.dispose();
 results.push({name:f.name,source,status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error});
}
console.log(JSON.stringify(results,null,2));
