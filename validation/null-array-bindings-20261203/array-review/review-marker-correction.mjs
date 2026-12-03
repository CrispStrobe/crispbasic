import {writeFile,readFile} from 'node:fs/promises';import {spawnSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {compileSource as compileCorrected} from '../array-bindings/src/compiler/index.mjs';import {compileSource as compileBaseline} from '../scalar-review/src/compiler/index.mjs';
const dir=new URL('./',import.meta.url).pathname,rows=[];
const programs=[];
for(const name of ['local-left-null-dot','private-left-null-dot','parameter-local-left-null-dot','return-created-left-null-dot'])programs.push([name,await readFile(dir+name+'.bas','utf8')]);
programs.push(['continued-local-left-null-dot',['10 PROCtest','20 END','100 DEF PROCtest','110 LOCAL a()','120 DIM b(0),c(0)',
 '130 ON ERROR LOCAL PRINT ;ERR;":";ERL;":";REPORT$:ENDPROC','140 c()=a(\\','150 \\).\\','160 \\b()','170 ENDPROC'].join('\n')+'\n']);
const hashes=[];for(const name of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes.push({path:name,sha256:createHash('sha256').update(await readFile('../array-bindings/'+name)).digest('hex')});
for(const [name,source] of programs){await writeFile(dir+name+'.bas',source);const row={name,source,runs:[]};
 for(const [revision,compile] of [['baseline',compileBaseline],['corrected',compileCorrected]]) for(const numericProfile of ['native-bbcsdl','binary64']){
  const file=dir+name+'-'+revision+'-correctedcheck-'+numericProfile;
  try{await writeFile(file+'.c',compile(source,{numericProfile}).c);const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});if(built.status!==0)throw Error(built.stderr);const r=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});row.runs.push({revision,numericProfile,status:r.status,signal:r.signal,stdout:r.stdout,stderr:r.stderr});}
  catch(e){row.runs.push({revision,numericProfile,error:{name:e.name,code:e.code,message:e.message,line:e.line,column:e.column}});}
 }
 rows.push(row);await writeFile(dir+'corrected-marker-results.json',JSON.stringify({inputHashes:hashes,programs:rows},null,2)+'\n');console.log(name,JSON.stringify(row.runs));
}
const boundaries=[];
for(const name of ['two-null-types-1','two-null-types-4']){const source=await readFile(dir+name+'.bas','utf8');const observations=[];for(const [revision,compile] of [['baseline',compileBaseline],['corrected',compileCorrected]])try{compile(source,{numericProfile:'binary64'});observations.push({revision,unexpectedAcceptance:true});}catch(e){observations.push({revision,error:{name:e.name,code:e.code,message:e.message,line:e.line,column:e.column}});}boundaries.push({name,source,observations});}
await writeFile(dir+'int64-boundary-preserved.json',JSON.stringify(boundaries,null,2)+'\n');
