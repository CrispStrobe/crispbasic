import {readFile, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const repository=process.argv[3]||'/workspace/scratch/5c4d9f5f7de0/expression-ownership';
const root=new URL('./',import.meta.url).pathname;
const label=process.argv[2]||'baseline';
const {compileSource}=await import(pathToFileURL(repository+'/src/compiler/index.mjs'));
const {createNativeSession}=await import(pathToFileURL(repository+'/src/native-session.mjs'));
const {createWasmSession}=await import(pathToFileURL(repository+'/src/wasm-session.mjs'));
const runtime='/workspace/scratch/feec7adc560f/crispbasic/.build';
const source=await readFile(root+'single-builtin-argument-residual.bas','utf8');
const preamble=`static void *review_malloc(size_t); static void *review_realloc(void *,size_t); static void review_free(void *);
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
const record={source,sourceSha256:createHash('sha256').update(source).digest('hex'),runs:[]};
for(const backend of ['native','wasm']) {
 const session=backend==='native'?createNativeSession({executable:runtime+'/crispbasic-native'}):createWasmSession({moduleURL:pathToFileURL(runtime+'/wasm/crispbasic.mjs')});
 try {const run=await session.run(source,{filename:'single-builtin-argument-residual.bas'});record.runs.push({backend,status:run.status,error:run.error,output:Buffer.from(run.output).toString('latin1')});}
 finally{await session.dispose();}
}
for(const numericProfile of ['native-bbcsdl','binary64']) for(const iterations of [1,25]) {
 let c=compileSource(source.replace('TO 25','TO '+iterations),{numericProfile}).c;
 c=c.replace('static unsigned long cb_line;',preamble+'static unsigned long cb_line;')+harness;
 const file=root+label+'-'+numericProfile+'-'+iterations;
 await writeFile(file+'.c',c);
 const build=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
 if(build.status!==0) throw new Error(JSON.stringify(build));
 const run=spawnSync(file,[],{encoding:'latin1',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
 record.runs.push({numericProfile,iterations,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,error:run.error});
}
await writeFile(root+label+'.json',JSON.stringify(record,null,2)+'\n');
console.log(JSON.stringify(record,null,2));
