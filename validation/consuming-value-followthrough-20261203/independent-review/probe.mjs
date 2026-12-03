import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource as candidate} from '/workspace/scratch/7ba0349dba63/runtime-cleanup/src/compiler/index.mjs';
import {compileSource as baseline} from '/workspace/scratch/5c4d9f5f7de0/crispbasic/src/compiler/index.mjs';
import {createNativeSession} from '/workspace/scratch/5c4d9f5f7de0/crispbasic/src/native-session.mjs';
import {createWasmSession} from '/workspace/scratch/5c4d9f5f7de0/crispbasic/src/wasm-session.mjs';
const directory=new URL('.',import.meta.url).pathname;
const lines=(...s)=>s.join('\n')+'\n';
const repeat=(body,helpers=[],setup=[])=>lines(...setup,'FOR i%=1 TO @COUNT@','PROCattempt','NEXT','PRINT "done"','END','DEF PROCattempt','ON ERROR LOCAL ENDPROC',...body,'ENDPROC',...helpers);
const cases=[
 {id:'report-result-rejected-by-store',source:repeat(['n%=FNreport$'],['DEF FNreport$','ON ERROR LOCAL =REPORT$','ERROR 77,"private error"','="unreached"'])},
 {id:'report-result-rejected-by-sqr',source:repeat(['n%=SQR(FNreport$)'],['DEF FNreport$','ON ERROR LOCAL =REPORT$','ERROR 77,"private error"','="unreached"'])},
 {id:'outer-owner-and-nested-report',source:repeat(['s$=STRING$(8,"a")+FNlocal$','IF s$<>STRING$(8,"a")+"Type mismatch" THEN ERROR 99,"wrong"'],['DEF FNlocal$','ON ERROR LOCAL =REPORT$','n%=ABS(STRING$(12,"b"))','="unreached"'])},
 {id:'self-compound-string-and-single-builtin',source:repeat(['LOCAL s$,r$','s$="ab":s$+=s$:s$+=RIGHT$(s$)','r$=LEFT$(s$)','IF s$<>"ababb" OR r$<>"abab" THEN ERROR 99,"wrong"'])},
 {id:'shared-input-nested-sqr-and-abs',source:repeat(['n%=ABS(SQR(FNvalue$))'],['DEF FNvalue$','=s$'],['s$=STRING$(32,"x")'])},
 {id:'local-recovery-retains-outer-single-builtin',source:repeat(['n%=LEN(FNlocal$)','IF n%<>32 THEN ERROR 99,"wrong"'],['DEF FNlocal$','ON ERROR LOCAL =s$','n%=SQR(s$)','="unreached"'],['s$=STRING$(32,"x")'])},
 {id:'compound-value-failure-keeps-live-alias',source:repeat(['s$+=FNnumber'],['DEF FNnumber','=7'],['s$="live"'])},
 {id:'deferred-data-unary',source:repeat(['RESTORE','READ n%'],[],['DATA -"bad"'])},
 {id:'deferred-data-abs',source:repeat(['RESTORE','READ n%'],[],['DATA ABS("bad")'])},
 {id:'compound-late-failure-retains-copyback',source:lines('s$="live":side%=0','ON ERROR PRINT ;ERR;":";REPORT$;":";s$;":";side%:END','s$+=FNnum(s$)','END','DEF FNnum(RETURN a$)','a$="updated":side%+=1','=7')},
];
const preamble='static void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const harness=`
#undef malloc
#undef realloc
#undef free
#undef main
static size_t live_allocations;
static void *tracked_malloc(size_t n) { void *p=malloc(n); if(p)++live_allocations; return p; }
static void *tracked_realloc(void *old,size_t n) { int had_old=old!=NULL; void *p=realloc(old,n); if(p&&!had_old)++live_allocations; else if(!p&&!n&&had_old)--live_allocations; return p; }
static void tracked_free(void *p) { if(p)--live_allocations; free(p); }
static void report_allocations(void) { fprintf(stderr,"allocations=%zu pending=%d\\n",live_allocations,
#ifdef CB_STAGED_STRUCT_CALLS
cb_pending_top!=NULL
#else
0
#endif
); }
int main(void) { atexit(report_allocations); return cb_example_main(); }
`;
const results=[];
for(const fixture of cases) {
 const row={id:fixture.id,source:fixture.source,executions:[]}; results.push(row);
 await writeFile(directory+fixture.id+'.bas',fixture.source);
 for(const [profile,factory] of [['native-bbcsdl',createNativeSession],['binary64',createWasmSession]]) {
  const session=factory({timeoutMs:3000});
  try {
   const source=fixture.source.replaceAll('@COUNT@','25');
   const ref=await session.run(source,{filename:'review.bas'});
   row.executions.push({kind:'reference',profile,status:ref.status,output:Buffer.from(ref.output).toString('latin1'),error:ref.error});
  } finally {await session.dispose();}
  for(const [kind,compile] of [['baseline',baseline],['candidate',candidate]]) for(const count of fixture.source.includes('@COUNT@')?[1,25]:[1]) {
   const source=fixture.source.replaceAll('@COUNT@',String(count));
   const item={kind,profile,count}; row.executions.push(item);
   try {
    let c=compile(source,{numericProfile:profile,filename:'review.bas'}).c;
    c=c.replace('static unsigned long cb_line;',preamble+'static unsigned long cb_line;')+harness;
    const file=directory+`${fixture.id}-${kind}-${profile}-${count}`;
    await writeFile(file+'.c',c);
    const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
    if(built.status!==0) throw new Error('build: '+built.stderr);
    const run=spawnSync(file,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
    Object.assign(item,{status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error?.message,cSha256:createHash('sha256').update(c).digest('hex')});
   }catch(error){item.error=error.message;}
  }
 }
 await writeFile(directory+'results.json',JSON.stringify({candidate:'eb821300a02fff8135645b8f44ff349bfa05e030',baseline:'589d3ceac6b5caa6605291a89ba2f05aac608029',results},null,2)+'\n');
 console.log(JSON.stringify({id:row.id,executions:row.executions.map(x=>({kind:x.kind,profile:x.profile,count:x.count,status:x.status,signal:x.signal,output:x.output??x.stdout,stderr:x.stderr,error:x.error}))}));
}
