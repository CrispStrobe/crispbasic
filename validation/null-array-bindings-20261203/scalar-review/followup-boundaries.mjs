import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from '../scalar-review/src/compiler/index.mjs';
import {compileSource as compileBaseline} from '../scalar-baseline/src/compiler/index.mjs';
import {createNativeSession} from '../scalar-review/src/native-session.mjs';
import {createWasmSession} from '../scalar-review/src/wasm-session.mjs';
const dir=new URL('./',import.meta.url).pathname,rows=[];
const duplicate=await readFile(dir+'duplicate-structure-formals-normal-return.bas','utf8');
const scalar=['FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END','DEF PROCattempt','ON ERROR LOCAL ENDPROC',
 'PROCtake(STRING$(128,"x"),1 DIV 0)','ENDPROC','DEF PROCtake(text$,n%)','ENDPROC'].join('\n')+'\n';
await writeFile(dir+'ordinary-scalar-argument-residual.bas',scalar);
const preamble=`#include <stdlib.h>\nstatic void *review_malloc(size_t); static void *review_realloc(void *,size_t); static void review_free(void *);\n#define malloc review_malloc\n#define realloc review_realloc\n#define free review_free\n#define main review_basic_main\n`;
const harness=`\n#undef malloc\n#undef realloc\n#undef free\n#undef main\nstatic size_t review_count;\nstatic void *review_malloc(size_t n) {void *p=malloc(n);if(p)++review_count;return p;}\nstatic void *review_realloc(void *old,size_t n) {int present=old!=NULL;void *p=realloc(old,n);if(p&&!present)++review_count;else if(!p&&!n&&present)--review_count;return p;}\nstatic void review_free(void *p){if(p)--review_count;free(p);}\nstatic void review_report(void){fprintf(stderr,"live=%zu\\n",review_count);}\nint main(void){atexit(review_report);return review_basic_main();}\n`;
for(const [name,source] of [['duplicate-formals-boundary',duplicate],['ordinary-scalar-argument-residual',scalar]]){
 const row={name,source,sourceSha256:createHash('sha256').update(source).digest('hex'),runs:[]};
 for(const backend of ['native','wasm']) {const session=backend==='native'?createNativeSession():createWasmSession();try {const r=await session.run(source);row.runs.push({backend,status:r.status,error:r.error,output:Buffer.from(r.output).toString('latin1')});}finally{await session.dispose();}}
 for(const [revision,compile] of [['baseline',compileBaseline],['candidate',compileSource]]) for(const numericProfile of ['native-bbcsdl','binary64']){
  if(name==='duplicate-formals-boundary'){try{compile(source,{numericProfile});throw new Error('unexpected acceptance');}catch(e){row.runs.push({revision,numericProfile,error:{name:e.name,code:e.code,message:e.message,line:e.line,column:e.column}});}continue;}
  for(const iteration of [1,25]){
   const file=dir+`${name}-${revision}-${numericProfile}-${iteration}`;
   await writeFile(file+'.c',preamble+compile(source.replace('TO 25','TO '+iteration),{numericProfile}).c+harness);
   const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(built.status!==0) throw new Error(JSON.stringify({file,...built}));
   const run=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
   row.runs.push({revision,numericProfile,iterations:iteration,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error});
  }
 }
 rows.push(row);await writeFile(dir+'followup-boundaries.json',JSON.stringify(rows,null,2)+'\n');console.log(name,JSON.stringify(row.runs));
}
const nontrapping='DIM s{text$}:s.text$="live"\nPROCtake(s{},3)\nPRINT s.text$\nEND\nDEF PROCtake(p{},n%)\np.text$+=STR$(n%)\nENDPROC\n';
const unchanged=[];
for(const numericProfile of ['native-bbcsdl','binary64']){
 const a=compileBaseline(nontrapping,{numericProfile}).c,b=compileSource(nontrapping,{numericProfile}).c;
 unchanged.push({numericProfile,same:a===b,sha256:createHash('sha256').update(b).digest('hex')});
}
await writeFile(dir+'nontrapping-identity.json',JSON.stringify({source:nontrapping,results:unchanged},null,2)+'\n');
