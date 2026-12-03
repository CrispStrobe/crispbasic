import {writeFile,readFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource} from '../scalar-review/src/compiler/index.mjs';
import {compileSource as compileBaseline} from '../scalar-baseline/src/compiler/index.mjs';
import {createNativeSession} from '../scalar-review/src/native-session.mjs';
import {createWasmSession} from '../scalar-review/src/wasm-session.mjs';
import {structArgumentCases} from '../scalar-review/tests/compiler-struct-argument-cases.mjs';
const dir=new URL('./',import.meta.url).pathname;
const programs=[
 {name:'original-data-failure',source:structArgumentCases[0].source,allocation:true},
 {name:'structure-array-element-failed-later-argument',allocation:true,source:[
 'FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END',
 'DEF PROCattempt','LOCAL a{()},p{}','DIM a{(1) text$}','a{(1)}.text$=STRING$(128,"x")',
 'ON ERROR LOCAL ENDPROC','PROCtake(a{(1)},FNfail)','ENDPROC',
 'DEF FNfail','ERROR 99,"later"','=0','DEF PROCtake(p{},n%)','ENDPROC'].join('\n')+'\n'},
 {name:'aliased-formal-change-before-later-error',source:[
 'DIM s{text$},p{text$}','s.text$="source":p.text$="formal"',
 'ON ERROR PRINT p.text$;":";s.text$;":";ERR:END','PROCtake(s{},FNswap,1 DIV 0)','END',
 'DEF FNswap','SWAP p{},s{}','=1','DEF PROCtake(p{},n,m)','ENDPROC'].join('\n')+'\n'},
 {name:'nested-local-restored-handler-rethrow',source:[
 'PROCtry','PRINT "outside"','END','DEF PROCtry','LOCAL s{}','DIM s{text$}','s.text$="live"',
 'ON ERROR LOCAL PRINT ;ERR;":";s.text$:ENDPROC','PROCouter(s{},FNinner(s{}))','ENDPROC',
 'DEF FNinner(p{})','ON ERROR LOCAL RESTORE ERROR:ERROR 77,"rethrown"','ERROR 66,"first"','=0',
 'DEF PROCouter(q{},n)','ENDPROC'].join('\n')+'\n'},
 {name:'on-proc-selected-scalar-structure-error',allocation:true,source:[
 'FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END','DEF PROCattempt','LOCAL s{}',
 'DIM s{text$}','s.text$=STRING$(128,"x")','ON ERROR LOCAL ENDPROC',
 'ON 2 PROCnoop,PROCtake(s{},1 DIV 0)','ENDPROC','DEF PROCnoop','PRINT "wrong"','ENDPROC','DEF PROCtake(p{},n)','ENDPROC'].join('\n')+'\n'},
 {name:'duplicate-structure-formals-normal-return',source:[
 'DIM s{text$},t{text$},p{text$}','s.text$="first":t.text$="second":p.text$="caller"',
 'ON ERROR PRINT REPORT$:END','PROCtake(s{},t{},0)','PRINT s.text$;":";t.text$;":";p.text$','END',
 'DEF PROCtake(p{},p{},n%)','p.text$+="!":PRINT p.text$','ENDPROC'].join('\n')+'\n'}
];
const preamble=`#include <stdlib.h>
static void *review_malloc(size_t); static void *review_realloc(void *,size_t); static void review_free(void *);
#define malloc review_malloc
#define realloc review_realloc
#define free review_free
#define main review_basic_main
`;
const harness=`
#undef malloc
#undef realloc
#undef free
#undef main
static size_t review_count;
static void *review_malloc(size_t n) { void *p=malloc(n);if(p)++review_count;return p;}
static void *review_realloc(void *old,size_t n) { int present=old!=NULL;void *p=realloc(old,n);if(p&&!present)++review_count;else if(!p&&!n&&present)--review_count;return p;}
static void review_free(void *p) {if(p)--review_count;free(p);}
static void review_report(void){fprintf(stderr,"live=%zu\\n",review_count);}
int main(void){atexit(review_report);return review_basic_main();}
`;
const records=[];
for(const program of programs){
 await writeFile(dir+program.name+'.bas',program.source);
 const row={...program,sourceSha256:createHash('sha256').update(program.source).digest('hex'),runs:[]};
 for(const backend of ['native','wasm']){
  const session=backend==='native'?createNativeSession():createWasmSession();
  try {const r=await session.run(program.source,{filename:program.name+'.bas'});row.runs.push({backend,status:r.status,error:r.error,output:Buffer.from(r.output).toString('latin1')});}
  finally {await session.dispose();}
 }
 for(const [revision,compile] of [['baseline',compileBaseline],['candidate',compileSource]]) for(const numericProfile of ['native-bbcsdl','binary64']){
  const iterations=program.allocation?[1,25]:[null];
  for(const iteration of iterations){
   const src=iteration===null?program.source:program.source.replace('TO 25','TO '+iteration);
   const file=dir+`${program.name}-${revision}-${numericProfile}-${iteration}`;
   const c=compile(src,{numericProfile}).c;
   await writeFile(file+'.c',program.allocation?preamble+c+harness:c);
   const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(built.status!==0) throw new Error(JSON.stringify({file,...built}));
   const run=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
   row.runs.push({revision,numericProfile,iterations:iteration,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error});
  }
 }
 records.push(row);
 await writeFile(dir+'independent-results.json',JSON.stringify(records,null,2)+'\n');
 console.log(program.name,JSON.stringify(row.runs));
}
