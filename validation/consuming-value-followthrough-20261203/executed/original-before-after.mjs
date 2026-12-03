import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {compileSource as baseline} from './crispbasic-consuming-baseline-7ba/src/compiler/index.mjs';
import {compileSource as candidate} from '/workspace/scratch/7ba0349dba63/runtime-cleanup/src/compiler/index.mjs';
const directory='/tmp/crispbasic-consuming-probes-7ba';mkdirSync(directory,{recursive:true});
const prefix='validation/expression-em44-followthrough-20261203/';
const originals=[['abs','expression/single-builtin-argument-residual.bas'],
 ['unary','independent-review/programs/residual-owned-unary-operand-inside-guard.bas'],
 ['assignment','independent-review/programs/residual-owned-string-result-assignment.bas'],
 ['chr','independent-review/programs/residual-single-chr-rejection.bas']];
const preamble='static void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const harness=`
#undef malloc
#undef realloc
#undef free
#undef main
static size_t live_allocations;
static void *tracked_malloc(size_t n) { void *p=malloc(n); if(p)++live_allocations; return p; }
static void *tracked_realloc(void *old,size_t n) {
 int had_old=old!=NULL; void *p=realloc(old,n);
 if(p&&!had_old)++live_allocations; else if(!p&&!n&&had_old)--live_allocations; return p;
}
static void tracked_free(void *p) { if(p)--live_allocations; free(p); }
static void report_allocations(void) {
 fprintf(stderr,"allocations=%zu pending=%d\\n",live_allocations,
#ifdef CB_STAGED_STRUCT_CALLS
 cb_pending_top!=NULL
#else
 0
#endif
 );
}
int main(void) { atexit(report_allocations); return cb_example_main(); }
`;
const results=[];
for(const [name,path] of originals){
 const original=execFileSync('git',['show',`origin/evidence/expression-em44-followthrough-20261203:${prefix}${path}`],{cwd:'/workspace/scratch/7ba0349dba63/runtime-cleanup',encoding:'utf8'});
 writeFileSync(`${directory}/${name}.bas`,original);
 for(const [revision,compile] of [['baseline',baseline],['candidate',candidate]])for(const numericProfile of ['native-bbcsdl','binary64'])for(const iterations of [1,25]){
  const source=original.replace('TO 25',`TO ${iterations}`),file=`${directory}/${name}-${revision}-${numericProfile}-${iterations}`;
  const c=compile(source,{numericProfile}).c.replace('static unsigned long cb_line;',preamble+'static unsigned long cb_line;')+harness;
  writeFileSync(file+'.c',c);
  const build=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
  assert.ifError(build.error);assert.equal(build.status,0,build.stderr);
  const run=spawnSync(file,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  assert.ifError(run.error);assert.equal(run.status,0,run.stderr);
  const match=run.stderr.match(/^allocations=(\d+) pending=(\d+)\n$/);assert.ok(match,run.stderr);assert.equal(match[2],'0');
  const result={name,revision,numericProfile,iterations,stdout:run.stdout,allocations:Number(match[1]),pending:Number(match[2])};results.push(result);console.log(JSON.stringify(result));
  writeFileSync(`${directory}/results.json`,JSON.stringify(results,null,2)+'\n');
 }
}
