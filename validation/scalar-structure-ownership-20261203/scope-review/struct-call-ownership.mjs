import {compileSource as baseline} from '../crispbasic/src/compiler/index.mjs';
import {compileSource as candidate} from '../crispbasic-struct-call/src/compiler/index.mjs';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('.',import.meta.url));
mkdirSync(root+'generated',{recursive:true});
const previous=JSON.parse(readFileSync(root+'previous-ownership.json','utf8'));
const pre='#include <stdlib.h>\nstatic void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const post=`
#undef malloc
#undef realloc
#undef free
#undef main
static size_t live;
static void *tracked_malloc(size_t n){void *p=malloc(n);if(p)++live;return p;}
static void *tracked_realloc(void *old,size_t n){int had=old!=NULL;void *p=realloc(old,n);if(p&&!had)++live;else if(!p&&!n&&had)--live;return p;}
static void tracked_free(void *p){if(p)--live;free(p);}
static void report(void){fprintf(stderr,"%zu\\n",live);}
int main(void){atexit(report);return cb_example_main();}
`;
const results=[];
for(const [version,compileSource] of [['baseline',baseline],['candidate',candidate]]) for(const profile of ['native-bbcsdl','binary64']) {
 const counts=[];
 for(const count of [1,25]) {
  const fixture=previous.find(x=>x.version==='baseline'&&x.variant==='scalar-structure'&&x.profile===profile&&x.count===count);
  const stem=root+`generated/${version}-${profile}-${count}`;
  writeFileSync(stem+'.c',pre+compileSource(fixture.source,{numericProfile:profile}).c+post);
  const build=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',stem+'.c','-lm','-o',stem],{encoding:'utf8',timeout:30000});
  assert.equal(build.status,0,build.stderr);
  const run=spawnSync(stem,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  assert.equal(run.status,0,run.stderr);assert.equal(run.stdout,'done\r\n');assert.match(run.stderr,/^\d+\n$/);
  counts.push(Number(run.stderr));results.push({version,profile,count,source:fixture.source,stdout:run.stdout,liveAllocations:Number(run.stderr)});
 }
 console.log(JSON.stringify({version,profile,counts}));
 if(version==='candidate')assert.equal(counts[0],counts[1]);
}
writeFileSync(root+'struct-call-ownership.json',JSON.stringify(results,null,2)+'\n');
