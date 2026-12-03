import {createWasmSession} from '../../crispbasic-data-syntax/src/wasm-session.mjs';
import {writeFileSync} from 'node:fs';
const h='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 DIM a(1),s$(1):s$(0)="x"\n30 READ x:PRINT ;x\n40 END\n100 DATA ';
const cases=['a(0','a(2','a(1/0','a(0 1','a(0,0','a(0,1/0','a(','a(,','a()','s$(0','s$(1/0','("x"','"x"+)','"x"+missing','"x"+1/0','(missing','(1/0','(1+)', '(1+)extra'];
const result=[];
for(const data of cases){const s=createWasmSession();try{const source=h+data+'\n',r=await s.run(source,{timeoutMs:1000});const out={data,source,status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error};result.push(out);console.log(JSON.stringify(out));}finally{await s.dispose();}}
writeFileSync(new URL('order-oracle.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
