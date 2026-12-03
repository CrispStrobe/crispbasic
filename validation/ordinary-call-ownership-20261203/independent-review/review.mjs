import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root = new URL('./', import.meta.url).pathname;
const repository = process.argv[2] || '/workspace/scratch/feec7adc560f/scalar-review';
const label = process.argv[3] || 'baseline';
const {compileSource} = await import(pathToFileURL(repository+'/src/compiler/index.mjs'));
const {createNativeSession} = await import(pathToFileURL(repository+'/src/native-session.mjs'));
const {createWasmSession} = await import(pathToFileURL(repository+'/src/wasm-session.mjs'));
const runtimes='/workspace/scratch/dfe700cb645c/crispbasic/.build';
const lines=(...v)=>v.join('\n')+'\n';
const loop=(setup,call,defs)=>lines('FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END',
 'DEF PROCattempt',...setup,'ON ERROR LOCAL ENDPROC',call,'ENDPROC',...defs);
const cases=[
 {name:'ordinary-scalar-argument-residual', source:await readFile(root+'ordinary-scalar-argument-residual.bas','utf8'), allocation:true},
 {name:'early-string-type-rejection',allocation:true,source:loop([], 'PROCtake(STRING$(128,"x"),FNside)',
  ['DEF FNside','PRINT "wrong"','=1','DEF PROCtake(n%,v%)','ENDPROC'])},
 {name:'retained-string-array-later-failure',allocation:true,source:loop(['LOCAL a$()','DIM a$(0)','a$(0)=STRING$(128,"x")'],
  'PROCtake(a$(),1 DIV 0)',['DEF PROCtake(v$(),n%)','ENDPROC'])},
 {name:'retained-array-type-rejection',allocation:true,source:loop(['LOCAL a$()','DIM a$(0)','a$(0)=STRING$(128,"x")'],
  'PROCtake(a$(),FNside)',['DEF FNside','PRINT "wrong"','=1','DEF PROCtake(v(),n%)','ENDPROC'])},
 {name:'partial-binding-string-before-integer-failure',source:lines('n%=4:t$="old"',
  'ON ERROR PRINT ;ERR;":";n%;":";t$:END','PROCtake(4294967296,"new")','END','DEF PROCtake(n%,t$)','ENDPROC')},
 {name:'partial-binding-array-before-integer-failure',source:lines('DIM a$(0),v$(0)','a$(0)="new":v$(0)="old":n%=4',
  'ON ERROR PRINT ;ERR;":";n%;":";v$(0);":";a$(0):END','PROCtake(4294967296,a$())','END','DEF PROCtake(n%,v$())','ENDPROC')},
 {name:'side-effects-on-saved-formal',source:lines('s$="before":n%=0','ON ERROR PRINT s$;":";n%;":";ERR:END',
  'PROCtake(FNside$,1 DIV 0)','END','DEF FNside$','s$="after":n%=8','="argument"','DEF PROCtake(s$,n%)','ENDPROC')},
 {name:'zero-arg-nested-handler-preserves-outer',source:lines('t$="caller"','ON ERROR PRINT REPORT$:END',
  'PROCtake(STRING$(128,"x"),FNsafe)','PRINT t$','END','DEF FNsafe','ON ERROR LOCAL =7','ERROR 99,"caught"','=0',
  'DEF PROCtake(t$,n%)','PRINT ;LEN(t$);":";n%','ENDPROC')},
 {name:'parameterized-nested-handler-preserves-outer',source:lines('t$="caller"','ON ERROR PRINT REPORT$:END',
  'PROCtake(STRING$(128,"x"),FNsafe("nested"))','PRINT t$','END','DEF FNsafe(t$)','ON ERROR LOCAL =LEN(t$)',
  'ERROR 99,"caught"','=0','DEF PROCtake(t$,n%)','PRINT ;LEN(t$);":";n%','ENDPROC')},
 {name:'nested-rethrow-discards-two-pending-frames',allocation:true,source:loop([], 'PROCtake(STRING$(128,"x"),FNinner("nested"))',
  ['DEF FNinner(t$)','ON ERROR LOCAL RESTORE ERROR:ERROR 77,"rethrown"','PROCtake(STRING$(128,"y"),1 DIV 0)','=0',
   'DEF PROCtake(t$,n%)','ENDPROC'])},
 {name:'return-element-owner-before-index-failure',allocation:true,source:loop(['LOCAL a$()','DIM a$(0)','a$(0)=STRING$(128,"x")'],
  'PROCtake(a$(FNfail))',['DEF FNfail','ERROR 99,"index"','=0','DEF PROCtake(RETURN t$)','ENDPROC'])},
 {name:'return-element-owner-before-body-failure',allocation:true,source:loop(['LOCAL a$()','DIM a$(0)','a$(0)=STRING$(128,"x")'],
  'PROCtake(a$(0))',['DEF PROCtake(RETURN t$)','ERROR 99,"body"','ENDPROC'])},
 {name:'recursive-nested-handlers',source:lines('t$="caller"','PRINT ;FNwalk("live",3);":";t$','END',
  'DEF FNwalk(t$,n%)','ON ERROR LOCAL =LEN(t$)','IF n%=0 THEN ERROR 99,"leaf"','=FNwalk(t$,n%-1)+1')},
 {name:'crossed-return-success',source:lines('a$="first":b$="second"','ON ERROR PRINT REPORT$:END','PROCtake(a$,b$)',
  'PRINT a$;":";b$','END','DEF PROCtake(RETURN b$,RETURN a$)','b$+="!":a$+="?"','ENDPROC')},
 {name:'duplicate-formal-success',source:lines('s$="caller"','ON ERROR PRINT REPORT$:END','PROCtake("first","second")',
  'PRINT s$','END','DEF PROCtake(s$,s$)','PRINT s$','ENDPROC')},
 {name:'ordinary-array-return-null',source:lines('ON ERROR PRINT REPORT$:END','PROCtake(a$())','PRINT ;DIM(a$())','END',
  'DEF PROCtake(RETURN p$())','DIM p$(0)','p$(0)="x"','ENDPROC')},
 {name:'return-copyback-failure-residual',allocation:true,residual:true,source:loop(['LOCAL a$,n%','a$="caller":n%=1'],
  'PROCtake(a$,n%)',['DEF PROCtake(RETURN p$,RETURN q)','p$=STRING$(128,"result"):q=1E100','ENDPROC'])},
 {name:'inside-argument-expression-residual',allocation:true,residual:true,source:loop([], 'PROCtake(STRING$(128,"x")+FNfail$)',
  ['DEF FNfail$','ERROR 99,"inner"','=""','DEF PROCtake(t$)','ENDPROC'])}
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
static void *review_malloc(size_t n) {void *p=malloc(n);if(p)++review_count;return p;}
static void *review_realloc(void *old,size_t n) {int present=old!=NULL;void *p=realloc(old,n);if(p&&!present)++review_count;else if(!p&&!n&&present)--review_count;return p;}
static void review_free(void *p){if(p)--review_count;free(p);}
static void review_report(void){fprintf(stderr,"live=%zu\\n",review_count);}
int main(void){atexit(review_report);return review_basic_main();}
`;
const records=[];
await mkdir(root+label,{recursive:true});
for (const fixture of cases) {
 await writeFile(root+fixture.name+'.bas',fixture.source);
 const row={...fixture,sourceSha256:createHash('sha256').update(fixture.source).digest('hex'),runs:[]};
 if (label==='baseline') for(const backend of ['native','wasm']) {
  const session=backend==='native'?createNativeSession({executable:runtimes+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtimes+'/wasm/crispbasic.mjs')});
  try {const run=await session.run(fixture.source,{filename:fixture.name+'.bas'});
   row.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1')});}
  finally {await session.dispose();}
 }
 for(const numericProfile of ['native-bbcsdl','binary64']) for(const iterations of fixture.allocation?[1,25]:[null]) {
  const source=iterations===null?fixture.source:fixture.source.replace('TO 25','TO '+iterations);
  const file=root+label+'/'+fixture.name+'-'+numericProfile+'-'+iterations;
  let c;try {c=compileSource(source,{numericProfile}).c;}catch(error){row.runs.push({numericProfile,iterations,compileError:{message:error.message,code:error.code}});continue;}
  await writeFile(file+'.c',fixture.allocation?preamble+c+harness:c);
  const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
  if(built.status!==0) throw new Error(JSON.stringify({file,...built}));
  const run=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  row.runs.push({numericProfile,iterations,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error});
 }
 records.push(row);
 await writeFile(root+label+'-results.json',JSON.stringify(records,null,2)+'\n');
 console.log(fixture.name,JSON.stringify(row.runs));
}
