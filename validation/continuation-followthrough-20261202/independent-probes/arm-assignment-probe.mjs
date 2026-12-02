import {writeFileSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from '/workspace/scratch/85104f558d01/crispbasic/src/compiler/index.mjs';
import {errorLineCases} from '/workspace/scratch/85104f558d01/crispbasic/tests/compiler-error-line-cases.mjs';
const dir=import.meta.dirname,output=[];
const cases=errorLineCases.filter(p=>/assignment-overflow-after|read-data-overflow|initializer-(first|later)-value-overflow/.test(p.name));
for(const p of cases){const fields=p.name.includes('assignment-')?'x%':p.name.includes('read-data')?'n%':'a%(0);",";a%(1)';
 for(const [kind,source] of [['original',p.source],['sentinel',p.source.replace('100 END','100 PRINT ;'+fields+':END')]]){
 const record={name:p.name,kind,source,sourceSha256:createHash('sha256').update(source).digest('hex'),routes:[]};
 for(const [name,numericProfile,flags] of [['native-x64','native-bbcsdl',[]],['binary64','binary64',[]],['armv7-semantics-host-diagnostic','native-bbcsdl',['-DCB_NATIVE_ARMV7=1','-DCB_REAL_BINARY64=1']]]){
  const path=dir+'/arm-assignment-'+output.length+'-'+name,c=compileSource(source,{numericProfile});writeFileSync(path+'.c',c.c);
  const cc=spawnSync('gcc',['-O2','-std=c99',...flags,path+'.c','-lm','-o',path],{encoding:'utf8'});if(cc.status)throw Error(cc.stderr);
  const r=spawnSync(path,[],{timeout:1000,encoding:'utf8'});record.routes.push({name,numericProfile,flags,status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?String(r.error):null});
 }
 output.push(record);console.log(JSON.stringify(record));}}
writeFileSync(dir+'/arm-assignment-results.json',JSON.stringify({note:'ARMv7 route is a host diagnostic with existing production profile macros; actual ARM CPU execution is separately required.',results:output},null,2)+'\n');
