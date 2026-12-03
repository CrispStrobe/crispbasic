import {readFile, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {compileSource} from '../scalar-impl/src/compiler/index.mjs';
const directory = new URL('./', import.meta.url).pathname;
const source = await readFile(directory + 'original.bas', 'utf8');
const tag = process.argv[2];
const preamble = '#include <stdlib.h>\n' +
  'static void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n' +
  '#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const harness = `
#undef malloc
#undef realloc
#undef free
#undef main
static size_t live_allocations;
static void *tracked_malloc(size_t n) { void *p=malloc(n); if(p)++live_allocations; return p; }
static void *tracked_realloc(void *old,size_t n) {
    int had_old=old!=NULL; void *p=realloc(old,n);
    if(p&&!had_old)++live_allocations;
    else if(!p&&!n&&had_old)--live_allocations;
    return p;
}
static void tracked_free(void *p) { if(p)--live_allocations; free(p); }
static void report_allocations(void) { fprintf(stderr,"%zu\\n",live_allocations); }
int main(void) { atexit(report_allocations); return cb_example_main(); }
`;
const results = [];
for (const numericProfile of ['native-bbcsdl', 'binary64']) for (const count of [1,25]) {
  const file = `${directory}${tag}-${numericProfile}-${count}`;
  await writeFile(file+'.c', preamble + compileSource(source.replace('TO 25','TO '+count), {numericProfile}).c + harness);
  const flags=['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file];
  const built=spawnSync('gcc',flags,{encoding:'utf8',timeout:30000});
  if(built.status!==0) throw new Error(built.stderr);
  const run=spawnSync(file,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  const result={tag,numericProfile,count,status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr,flags};
  results.push(result); console.log(JSON.stringify(result));
}
await writeFile(directory+tag+'.json',JSON.stringify({source,results},null,2)+'\n');
