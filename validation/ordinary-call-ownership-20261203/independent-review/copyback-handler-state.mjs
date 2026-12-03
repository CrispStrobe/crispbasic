import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createNativeSession} from '../scalar-review/src/native-session.mjs';
import {createWasmSession} from '../scalar-review/src/wasm-session.mjs';
const root=new URL('./',import.meta.url).pathname;
const runtimes='/workspace/scratch/dfe700cb645c/crispbasic/.build';
const lines=(...v)=>v.join('\n')+'\n';
const print='PRINT ;ERR;":";a$;":";n%;":";p$;":";q;":";l$:END';
const rows=[
 {name:'handler-state-no-copyback',source:lines('a$="actual":n%=1:p$="formal":q=3:l$="outer"','ON ERROR '+print,
  'PROCtake(a$,n%)','END','DEF PROCtake(RETURN p$,RETURN q)','p$="result":q=1E100','ENDPROC')},
 {name:'handler-state-body-local-and-handler',source:lines('a$="actual":n%=1:p$="formal":q=3:l$="outer"','ON ERROR '+print,
  'PROCtake(a$,n%)','END','DEF PROCtake(RETURN p$,RETURN q)','LOCAL l$','l$="inside"',
  'ON ERROR LOCAL PRINT "wrong-local":ENDPROC','p$="result":q=1E100','ENDPROC')},
 {name:'handler-state-partial-copyback',source:lines('a$="actual":n%=1:p$="formal":q=3:l$="outer"','ON ERROR '+print,
  'PROCtake(n%,a$)','END','DEF PROCtake(RETURN q,RETURN p$)','LOCAL l$','l$="inside"',
  'ON ERROR LOCAL PRINT "wrong-local":ENDPROC','p$="result":q=1E100','ENDPROC')},
 {name:'handler-state-function-result',source:lines('a$="actual":n%=1:p$="formal":q=3:l$="outer"','ON ERROR '+print,
  's$=FNtake$(a$,n%)','END','DEF FNtake$(RETURN p$,RETURN q)','LOCAL l$','l$="inside"',
  'ON ERROR LOCAL PRINT "wrong-local":="wrong"','p$="result":q=1E100','="abandoned"')}
];
for(const row of rows){
 row.runs=[];
 await writeFile(root+row.name+'.bas',row.source);
 for(const backend of ['native','wasm']){
  const session=backend==='native'?createNativeSession({executable:runtimes+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtimes+'/wasm/crispbasic.mjs')});
  try {const run=await session.run(row.source,{filename:row.name+'.bas'});row.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1')});}
  finally {await session.dispose();}
 }
 console.log(row.name,JSON.stringify(row.runs));
}
await writeFile(root+'copyback-handler-state-oracles.json',JSON.stringify(rows,null,2)+'\n');
