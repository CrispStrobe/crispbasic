import {createNativeSession,createWasmSession} from '../index.mjs';
import {compileSource} from '../src/compiler/index.mjs';
import {compileSource as baseCompile} from '../../review-pr67-base/src/compiler/index.mjs';
import {writeFile,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const b='/workspace/scratch/dfe700cb645c/crispbasic/.build';
const manifest=JSON.parse(await readFile(b+'/wasm/build.json'));
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
for(const x of manifest.localSourceInputs) if(await hash(x.path)!==x.sha256)throw Error(x.path);
for(const [f,k] of [['crispbasic.mjs','moduleSha256'],['crispbasic.wasm','wasmSha256']]) if(await hash(b+'/wasm/'+f)!==manifest[k])throw Error(f);
const n=JSON.parse(await readFile(b+'/native-build.json'));
if(await hash(b+'/crispbasic-native')!==n.binarySha256)throw Error('native');
if(n.upstreamCommit!==JSON.parse(await readFile('upstream.lock.json')).bbcSDL.commit)throw Error('native upstream');
const fixtures=[];
const datas=['(s$+1','(1+s$','-(s$+1','s$+(1/0+)','(1/0)+','a(0,)+','a(0,1+)+','a(0,1,1+)+','a(0,1/0)+','a("x",1+)+','a(1/0,1+)+','a(0,0)+','a(0,0)+(missing+)','s$+(a(0,0)+)','(s$+s$)+(a(0,0)+)','1<(s$+)','s$+(-1/0+)','s$*(1+)','s$+1*','1+2*','a(,0)','a(0,,0)','a(0,0,)','a((,0))','missing(,0)','((1+))','((s$+1)+','(1)+2)','(s$+"x")+3+','"x"+("y"+(missing+))'];
for(const data of datas) fixtures.push({id:'data-'+data,source:'10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 DIM a(1,1):s$="abc"\n30 READ n%:PRINT ;n%\n40 END\n100 DATA '+data+'\n'});
const arrays=['a(0)=1','a(0,0)=1','a(0,0,1)=1','x=a(0)','x=a(0,0)','x=a(0,0,1)','x=a(0,"x")','DIM a(1,1)','DIM a(1,"x")','DIM a(1,1,1)','DIM a(1)','x=DIM(a(),"x")','SWAP a(0),b','SWAP b,a(0)','x=SUM(a())','x=SUM a()','x=MOD(a())','x=MOD a()'];
for(const statement of arrays)fixtures.push({id:'array-'+statement,source:'10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n20 DIM a(1,1):b=2\n30 '+statement+'\n40 PRINT "done"\n50 END\n'});
async function compiled(source,compiler,profile){try{const r=compiler(source,{numericProfile:profile});await writeFile('review-output/program.c',r.c);const c=spawnSync('gcc',['-O0','-std=c99','review-output/program.c','-lm','-o','review-output/program'],{encoding:'utf8'});if(c.status!==0)return {buildError:c.stderr};const x=spawnSync('./review-output/program',[],{encoding:'latin1',timeout:3000});return {status:x.status,signal:x.signal,output:x.stdout,stderr:x.stderr};}catch(e){return{compileError:e.message};}}
const out=[];
for(const f of fixtures){const row={...f};for(const profile of ['native-bbcsdl','binary64']){const session=profile==='native-bbcsdl'?createNativeSession({executable:b+'/crispbasic-native'}):createWasmSession({moduleURL:new URL('file://'+b+'/wasm/crispbasic.mjs')});try{const r=await session.run(f.source);row[profile]={ref:{status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error},candidate:await compiled(f.source,compileSource,profile)};if(row[profile].candidate.output!==row[profile].ref.output)row[profile].baseline=await compiled(f.source,baseCompile,profile);}finally{await session.dispose();}}out.push(row); if(Object.values(row).some(x=>x?.baseline))console.log(JSON.stringify(row));}
await writeFile('review-output/probes.json',JSON.stringify(out,null,2));
console.log(JSON.stringify({total:out.length,routes:out.length*2,mismatches:out.filter(row=>row['native-bbcsdl'].baseline||row.binary64.baseline).length}));
