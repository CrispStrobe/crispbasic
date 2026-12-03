import {createWasmSession} from '../../crispbasic-data-syntax/src/wasm-session.mjs';
import {createNativeSession} from '../../crispbasic-data-syntax/src/native-session.mjs';
import {compileSource} from '../../crispbasic-data-syntax/src/compiler/index.mjs';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
const cases=[{id:'pending-data-inside-structure-argument',source:'10 DIM a{(0) text$}\n20 a{(0)}.text$="retained"\n30 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n40 PROCp(a{()},FNbad)\n50 END\n100 DEF PROCp(items{()},n%)\n110 PRINT "unexpected"\n120 ENDPROC\n200 DEF FNbad\n210 READ n%\n220 =n%\n300 DATA "x"+missing+\n'}, {id:'repeated-data-inside-structure-argument',source:'10 DIM a{(0) text$}:a{(0)}.text$="retained"\n20 FOR i%=1 TO 3:PROCouter:NEXT\n30 PRINT a{(0)}.text$;":done"\n40 END\n100 DEF PROCouter\n110 ON ERROR LOCAL PRINT ;ERR;":";ERL;":";REPORT$:ENDPROC\n120 PROCp(a{()},FNbad)\n130 ENDPROC\n200 DEF PROCp(items{()},n%)\n210 PRINT "unexpected"\n220 ENDPROC\n300 DEF FNbad\n310 READ n%\n320 =n%\n400 DATA "x"+missing+\n'}];
const records=[],directory=mkdtempSync(tmpdir()+'/data-combined-');
for(const f of cases){const r={...f,routes:{}};for(const [n,create] of [['native',createNativeSession],['wasm',createWasmSession]]){const s=create();try{const x=await s.run(f.source,{timeoutMs:1000});r.routes[n]={status:x.status,output:Buffer.from(x.output).toString('latin1'),error:x.error};}finally{await s.dispose();}}
for(const p of ['native-bbcsdl','binary64']){try{writeFileSync(directory+'/p.c',compileSource(f.source,{numericProfile:p}).c);const c=spawnSync('gcc',['-std=c99','-O1',directory+'/p.c','-lm','-o',directory+'/p'],{timeout:30000,encoding:'utf8'});if(c.status!==0)throw new Error(c.stderr);const x=spawnSync(directory+'/p',[],{timeout:1000,encoding:'utf8'});r.routes[p]={status:x.status,output:x.stdout,error:x.stderr||x.error?.message};}catch(e){r.routes[p]={error:e.message};}}records.push(r);console.log(JSON.stringify(r));}
writeFileSync(new URL('combined-candidate.json',import.meta.url),JSON.stringify(records,null,2)+'\n');rmSync(directory,{recursive:true,force:true});
