import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileSource as before} from './baseline/src/compiler/index.mjs';
import {compileSource as after} from './candidate/src/compiler/index.mjs';
import {createNativeSession,createWasmSession} from '../crispbasic/src/index.mjs';

const root=new URL('./',import.meta.url).pathname;
const repeated=(name,body,helpers=[],residual=false)=>({name,residual,source:[
 'FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END','DEF PROCattempt',
 'LOCAL s$,r$,n%', 'ON ERROR LOCAL PROCrecord:ENDPROC',...body,'ENDPROC',
 'DEF PROCrecord','IF i%=1 THEN PRINT ;ERR;":";REPORT$','ENDPROC',...helpers].join('\n')+'\n'});
const fail=['DEF FNfail','ERROR 99,"fail"','=0'];
const failString=['DEF FNfail$','ERROR 99,"fail"','=""'];
const fixtures=[
 repeated('outer-alias-survives-global-replacement-and-local-recovery',[
  's$=STRING$(8,"a")','r$=s$+FNmut$','IF i%=1 THEN PRINT r$;":";s$'],[
  'DEF FNmut$','s$="changed"','ON ERROR LOCAL =s$','ERROR 98,"local"','=""']),
 repeated('comparison-keeps-old-allocation-after-alias-rebinding',[
  's$=STRING$(8,"a")','n%=s$=FNmut$','IF i%=1 THEN PRINT ;n%;":";s$'],[
  'DEF FNmut$','s$="changed"','ON ERROR LOCAL ="aaaaaaaa"','ERROR 98,"local"','=""']),
 repeated('builtin-keeps-two-values-through-later-local-handler',[
  's$="abcabc"','n%=INSTR(s$,FNreplace$,FNsafe)','IF i%=1 THEN PRINT ;n%;":";s$'],[
  'DEF FNreplace$','s$="new"','="bc"','DEF FNsafe','ON ERROR LOCAL =3','ERROR 98,"local"','=0']),
 repeated('handler-expression-rethrows-with-report-alias',[
  'r$=STRING$(8,"a")+FNinner$'],[
  'DEF FNinner$','ON ERROR LOCAL RESTORE ERROR:=REPORT$+FNfail$',
  'ERROR 98,"first"','=""',...failString]),
 repeated('completed-numeric-subexpression-pops-nested-string-guard',[
  's$=STRING$(8,"a")','n%=LEN(s$+FNsafe$)+FNfail'],[
  'DEF FNsafe$','ON ERROR LOCAL ="tail"','ERROR 98,"local"','=""',...fail]),
 repeated('three-deep-local-recovery-preserves-caller-operands',[
  'r$="prefix"+FNouter$','IF i%=1 THEN PRINT r$'],[
  'DEF FNouter$','ON ERROR LOCAL =LEFT$("abcdef",FNlength)',
  'ERROR 97,"outer"','=""','DEF FNlength','ON ERROR LOCAL =LEN("x"+FNinner$)',
  'ERROR 98,"length"','=0','DEF FNinner$','ON ERROR LOCAL ="yz"','ERROR 99,"inner"','=""']),
 repeated('consumed-concatenation-aliases-then-later-failure',[
  's$=STRING$(8,"a")','r$=(s$+s$)+FNfail$'],failString),
 repeated('single-argument-consuming-sqr-inside-guard-fails',[
  'r$=STRING$(8,"a")+STR$(SQR(STRING$(8,"b")))']),
 repeated('residual-owned-unary-operand-inside-guard',[
  'n%=LEN(STRING$(8,"a")+STR$(-STRING$(8,"b")))'],[],true),
 repeated('residual-single-chr-rejection',[
  'r$=CHR$(STRING$(8,"b"))'],[],true),
 repeated('residual-owned-string-result-assignment',[
  'n%=FNtext$'],['DEF FNtext$','=STRING$(8,"b")'],true)
];

const preamble='static void *review_malloc(size_t); static void *review_realloc(void *,size_t); static void review_free(void *);\n#define malloc review_malloc\n#define realloc review_realloc\n#define free review_free\n#define main review_program_main\n';
const harness=`
#undef malloc
#undef realloc
#undef free
#undef main
static size_t review_live;
static void *review_malloc(size_t n) { void *p=malloc(n); if(p)++review_live; return p; }
static void *review_realloc(void *old,size_t n) { int was=old!=NULL; void *p=realloc(old,n); if(p&&!was)++review_live; else if(!p&&!n&&was)--review_live; return p; }
static void review_free(void *p) { if(p)--review_live; free(p); }
static void review_report(void) {
 int pending=0;
#ifdef CB_STAGED_STRUCT_CALLS
 pending=cb_pending_top!=NULL;
#endif
 fprintf(stderr,"review-live=%zu;pending=%d\\n",review_live,pending);
}
int main(void) { atexit(review_report); return review_program_main(); }
`;
await mkdir(root+'programs',{recursive:true});
const results=process.env.REVIEW_RESUME==='1' ? JSON.parse(await readFile(root+'results.json','utf8')).results : [];
for(const fixture of fixtures){
 if(results.some(item=>item.name===fixture.name)){console.log('Retained completed probe: '+fixture.name);continue;}
 await writeFile(root+'programs/'+fixture.name+'.bas',fixture.source);
 const record={name:fixture.name,residual:fixture.residual,sourceSha256:createHash('sha256').update(fixture.source).digest('hex'),references:[],runs:[]};
 for(const [backend,create] of [['native',createNativeSession],['wasm',createWasmSession]]){
  const session=create();
  try {const r=await session.run(fixture.source,{filename:fixture.name+'.bas'});record.references.push({backend,status:r.status,exitCode:r.exitCode,text:r.text,error:r.error});}
  finally{await session.dispose();}
 }
 for(const [variant,compile] of (fixture.residual?[['baseline',before],['candidate',after]]:[['candidate',after]])) for(const numericProfile of ['native-bbcsdl','binary64']) for(const iterations of [1,25]){
  const dir='/tmp/crispbasic-expression-review-5c4d9f5f7de0/'+fixture.name+'-'+variant+'-'+numericProfile+'-'+iterations;
  await mkdir(dir,{recursive:true});
  let c;
  try {c=compile(fixture.source.replace('TO 25','TO '+iterations),{filename:fixture.name+'.bas',numericProfile}).c;}
  catch(e){record.runs.push({variant,numericProfile,iterations,compileError:e.message});continue;}
  const anchor='static unsigned long cb_line;';
  if(c.split(anchor).length!==2)throw new Error('allocation insertion anchor changed');
  c=c.replace(anchor,preamble+anchor)+harness;
  await writeFile(dir+'/program.c',c);
  const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O2','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',dir+'/program.c','-lm','-o',dir+'/program'],{encoding:'utf8',timeout:30000});
  await writeFile(dir+'/build.log',built.stdout+built.stderr);
  if(built.status!==0){record.runs.push({variant,numericProfile,iterations,buildStatus:built.status,buildError:built.stderr});continue;}
  const run=spawnSync(dir+'/program',[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  await writeFile(dir+'/stdout.txt',run.stdout??'');await writeFile(dir+'/stderr.txt',run.stderr??'');
  const match=run.stderr?.match(/^review-live=(\d+);pending=(\d+)\n$/);
  const reference=record.references[numericProfile==='binary64'?1:0];
  record.runs.push({directory:dir,variant,numericProfile,iterations,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,live:match?Number(match[1]):null,pending:match?Number(match[2]):null,referenceMatch:reference.status==='completed'&&reference.exitCode===run.status&&reference.text===run.stdout});
 }
 results.push(record);
 await writeFile(root+'results.json',JSON.stringify({baseline:'922e49eda9bb80baedc3c45d9f947145b1ef601d',candidate:'561481178dc394845c97de39e22a84e43b2157c9',diagnostic:'ASan/UBSan with leak detection disabled for the known ptrace host; independent allocation counts; not full-strength hosted LeakSanitizer qualification',results},null,2)+'\n');
 console.log(JSON.stringify({name:record.name,residual:record.residual,references:record.references,runs:record.runs.map(({variant,numericProfile,iterations,status,live,pending,referenceMatch,compileError})=>({variant,numericProfile,iterations,status,live,pending,referenceMatch,compileError}))}));
}
