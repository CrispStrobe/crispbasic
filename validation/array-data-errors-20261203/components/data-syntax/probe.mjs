import {createWasmSession} from '../../crispbasic-data-syntax/src/wasm-session.mjs';
import {createNativeSession} from '../../crispbasic-data-syntax/src/native-session.mjs';
import {compileSource} from '../../crispbasic-data-syntax/src/compiler/index.mjs';
import {readFileSync,writeFileSync,mkdtempSync,existsSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
const dir=new URL('.',import.meta.url),h='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const prior=JSON.parse(readFileSync(new URL('prior-probes.json',dir))).results.filter(x=>['data-empty','data-invalid'].includes(x.id));
const cases=[...prior.map(({id,source})=>({id,source})),...['   ', ',',',7','7,','7,,9',')','+', '-', '.', ':', '1+', '1+)', '(1', '(1)', 'missing+', 'missing)', 'missing(0', 'missing()', 'missing(,)', 'missing(1/0', 'sqr(0)', '"123"', '1 trailing,2', '1;2', '1 2', '1E', '1E+', 'SQR(-1)', 'SQR(-1)+', '1/0+', '1/0)'].map((data,i)=>({id:'syntax-'+i,source:h+'20 READ a:PRINT ;a\n30 READ b:PRINT ;b\n40 END\n100 DATA '+data+'\n'})),
{id:'bad-separator-numeric',source:h+'20 x=3:READ a:PRINT ;a\n30 READ b\n40 END\n100 DATA x trailing,2\n'},
{id:'bad-separator-string',source:h+'20 READ s$:PRINT s$\n30 READ t$:PRINT t$\n40 END\n100 DATA "abc"junk,2\n'},
{id:'successful-read-then-error',source:h+'20 READ x:PRINT ;x\n30 x=1/0\n40 END\n100 DATA 7\n'},
{id:'string-then-invalid-number',source:h+'20 READ s$:PRINT "[";s$;"]"\n30 RESTORE:READ x\n40 END\n100 DATA )\n'},
{id:'repeated-invalid',source:'10 FOR i%=1 TO 3:PROCp:NEXT\n20 END\n100 DEF PROCp\n110 ON ERROR LOCAL PRINT ;ERR;":";ERL;":";REPORT$:ENDPROC\n120 READ x\n130 ENDPROC\n200 DATA )\n'}];
const records=[];const generated=mkdtempSync(tmpdir()+'/data-syntax-');
for(const f of cases){const r={...f,routes:{}};for(const [name,create] of [['wasm',createWasmSession],...(existsSync(new URL('../../crispbasic/.build/crispbasic-native',dir))?[['native',createNativeSession]]:[])]){const s=create();try{const x=await s.run(f.source,{timeoutMs:1000});r.routes[name]={status:x.status,output:Buffer.from(x.output).toString('latin1'),error:x.error};}catch(e){r.routes[name]={error:e.message};}finally{await s.dispose();}}
for(const p of ['native-bbcsdl','binary64']){try{writeFileSync(generated+'/p.c',compileSource(f.source,{numericProfile:p}).c);const c=spawnSync('gcc',['-std=c99','-O1',generated+'/p.c','-lm','-o',generated+'/p'],{timeout:30000,encoding:'utf8'});if(c.status!==0)throw new Error(c.stderr);const x=spawnSync(generated+'/p',[],{timeout:1000,encoding:'utf8'});r.routes[p]={status:x.status,output:x.stdout,error:x.stderr||x.error?.message};}catch(e){r.routes[p]={error:e.message};}}
records.push(r);console.log(JSON.stringify({id:f.id,source:f.source.split('\n').at(-2),routes:r.routes}));}
writeFileSync(new URL(process.argv[2]||'baseline.json',dir),JSON.stringify(records,null,2)+'\n');rmSync(generated,{recursive:true,force:true});
