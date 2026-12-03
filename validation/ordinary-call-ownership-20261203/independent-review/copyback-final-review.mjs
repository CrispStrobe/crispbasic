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
const {cases:basicCases}=await import('./copyback-cases.mjs');
const states=JSON.parse(await readFile(root+'copyback-handler-state-oracles.json','utf8'));
const expressions=JSON.parse(await readFile(root+'return-expression-oracles.json','utf8'));
const cases=[...basicCases,...states.map(({name,source})=>({name,source})),...expressions.map(({name,source})=>({name,source}))];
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
 if (label.endsWith('baseline')) for(const backend of ['native','wasm']) {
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
