import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWasmSession} from '../crispbasic/src/wasm-session.mjs';
import {createNativeSession} from '../crispbasic/src/native-session.mjs';
const root='/workspace/scratch/dfe700cb645c/intake-review';
const repo='/workspace/scratch/dfe700cb645c/crispbasic';
const mode=process.argv[2]||'oracle', tag=process.argv[3]||mode;
const hash=async p=>createHash('sha256').update(await readFile(repo+'/'+p)).digest('hex');
const hashes={};
for(const p of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes[p]=await hash(p);
const {compileSource}=await import('../crispbasic/src/compiler/index.mjs');
const original=JSON.parse(await readFile(root+'/preserved-review-originals.json','utf8')).results;
const cases=original.map(({id,source})=>({id:'preserved-'+id,source}));
function add(id,op,{pre='',tail='',name='a',data=true}={}){
 cases.push({id,source:'10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:GOTO 100\n'+
 (pre?'15 '+pre+'\n':'')+'20 '+op+'\n90 PRINT "no-error"\n'+
 '100 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n'+
 (data?'110 READ n%\n':'')+'190 END\n'+(data?'200 DATA '+name+'(1/0)\n':'')+
 '300 DEF FNside\n310 PRINT "SIDE"\n320 =1\n'+tail});
}
const forms=[
 ['dim-bare','n=DIM a()'],['dim-paren','n=DIM(a())'],['dim-two-paren','n=DIM((a()))'],
 ['dim-side','n=DIM(a(),FNside)'],['sum-bare','n=SUM a()'],['sum-paren','n=SUM(a())'],
 ['sum-two-paren','n=SUM((a()))'],['mod-bare','n=MOD a()'],['mod-paren','n=MOD(a())'],
 ['mod-two-paren','n=MOD((a()))'],['sumlen-bare','n=SUM LEN a$()', 'a$'],
 ['sumlen-paren','n=SUM LEN(a$())','a$'],['sum-string','s$=SUM(a$())','a$'],
 ['swap-first-effect','SWAP a(FNside),b'],['swap-second-effect','SWAP b,a(FNside)'],
 ['swap-both','SWAP a(FNside),c(FNside)'],
 ['copy-before','b()=(FNside)+a()'],['copy-after','b()=a()+(FNside)'],
 ['copy-staged','b()=b()+a()'],['dot-left','b()=a().b()'],['dot-right','b()=b().a()']
];
for(const [id,op,name='a'] of forms){
 const pre=/copy-|dot-/.test(id)?'DIM b(1)':'';
 add(id,op,{pre,name});
 for(const state of ['local','formal','private']){
  const tail='400 DEF PROCinit'+(state==='formal'?'('+name+'())':'')+'\n'+
   (state==='formal'?'':('410 '+state.toUpperCase()+' '+name+'()\n'))+'420 ENDPROC\n';
  const init=state==='formal'?'DIM q'+(name.endsWith('$')?'$':'')+'(1):PROCinit(q'+(name.endsWith('$')?'$':'')+'())':'PROCinit';
  add(id+'-'+state,op,{pre:init+(pre?':'+pre:''),name,tail});
 }
}
const continued=[
 ['swap-before-first','SWAP |a(FNside),b'],['swap-first-index','SWAP a(|FNside),b'],
 ['swap-first-comma','SWAP a(0)|,b'],['swap-before-second','SWAP b,|a(FNside)'],
 ['swap-second-index','SWAP b,a(|FNside)'],['swap-second-close','SWAP b,a(0|)'],
 ['dim-before-name','n=DIM(|a())'],['dim-inner-close','n=DIM(a(|))'],
 ['dim-outer-close','n=DIM(a()|)'],['dim-before-axis','n=DIM(a(),|FNside)'],
 ['sum-before-name','n=SUM(|a())'],['sum-inner-close','n=SUM(a(|))'],
 ['sum-outer-close','n=SUM(a()|)'],['sum-bare-after-name','n=SUM a(|)'],
 ['mod-outer-close','n=MOD(a()|)'],['copy-before-name','b()=|a()'],
 ['copy-inner-close','b()=a(|)'],['dot-left-close','b()=a(|).b()'],
 ['dot-before-right','b()=b().|a()'],['undefined-write-index','a(|FNside)=3'],
 ['undefined-write-close','a(1|)=3'],['undefined-write-right','a(1)=|FNside'],
 ['undefined-compound-index','a(|FNside)+=3']
];
for(const [id,op] of continued){
 const pre=/copy-|dot-/.test(id)?'DIM b(1)':'';
 add('continued-'+id,op.replace('|','\\\n70 \\'),{pre});
 add('continued-'+id+'-local',op.replace('|','\\\n70 \\'),{pre:'PROCinit'+(pre?':'+pre:''),tail:'400 DEF PROCinit\n410 LOCAL a()\n420 ENDPROC\n'});
}
await mkdir(root+'/generated-'+tag,{recursive:true});
const results=[];
for(const fixture of cases){
 const r={...fixture,routes:{}};
 for(const [name,createSession] of [['wasm',createWasmSession],...(existsSync(repo+'/.build/crispbasic-native')?[['native',createNativeSession]]:[])]){
  const session=createSession();
  try {const x=await session.run(fixture.source,{filename:fixture.id+'.bas',timeoutMs:1500});r.routes[name]={status:x.status,output:Buffer.from(x.output).toString('latin1'),error:x.error};}
  catch(e){r.routes[name]={error:String(e)}}finally{await session.dispose()}
 }
 if(mode==='compare')for(const numericProfile of ['native-bbcsdl','binary64']){
  try{
   const prefix=root+'/generated-'+tag+'/'+fixture.id+'-'+numericProfile;
   await writeFile(prefix+'.c',compileSource(fixture.source,{numericProfile}).c);
   const cc=spawnSync('gcc',['-std=c99','-O1',prefix+'.c','-lm','-o',prefix],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('compiler '+cc.stderr);
   const x=spawnSync(prefix,[],{encoding:'utf8',timeout:4000,maxBuffer:1<<20});
   r.routes[numericProfile]={status:x.status,output:x.stdout,error:x.stderr||String(x.error||'')};
  }catch(e){r.routes[numericProfile]={error:String(e)}}
 }
 results.push(r);
 console.log(JSON.stringify({id:r.id,routes:r.routes}));
}
const finalHashes={};for(const p of Object.keys(hashes))finalHashes[p]=await hash(p);
await writeFile(root+'/array-name-'+tag+'.json',JSON.stringify({hashes,finalHashes,results},null,2)+'\n');
