import {compileSource} from '../../crispbasic-data-syntax/src/compiler/index.mjs';
import {writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const out=new URL('.',import.meta.url),results=[];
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
for(const structures of [false,true])for(const profile of ['native-bbcsdl','binary64']){
 const counts=[];
 for(const count of [1,25]){
  const source='10 s$=STRING$(128,"x"):DIM a$(0):a$(0)="array"'+(structures?':DIM s{text$}:s.text$="kept"':'')+'\n'+
   `20 FOR i%=1 TO ${count}:PROCattempt:NEXT\n`+'30 PRINT "done"\n40 END\n100 DEF PROCattempt\n110 ON ERROR LOCAL ENDPROC\n'+
   (structures?'120 PROCtake(s{},FNread)\n':'120 RESTORE 400:READ n%\n')+'130 ENDPROC\n'+
   (structures?'200 DEF FNread\n210 RESTORE 400:READ n%\n220 =n%\n300 DEF PROCtake(t{},n%)\n310 ENDPROC\n':'')+
   '400 DATA s$+(a$(0)+(missing+))\n';
  const stem=new URL(`generated/ownership-${structures}-${profile}-${count}`,out).pathname;
  writeFileSync(stem+'.c',pre+compileSource(source,{numericProfile:profile}).c+post);
  const cc=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-fsanitize=address,undefined','-fno-sanitize-recover=all',stem+'.c','-lm','-o',stem],{encoding:'utf8',timeout:30000});
  if(cc.status!==0)throw new Error(cc.stderr);
  const run=spawnSync(stem,[],{encoding:'utf8',timeout:1500,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
  if(run.status!==0||run.stdout!=='done\r\n'||!/^\d+\n$/.test(run.stderr))throw new Error(JSON.stringify(run));
  counts.push(Number(run.stderr));results.push({structures,profile,count,source,allocations:Number(run.stderr),stdout:run.stdout});
 }
 if(counts[0]!==counts[1])throw new Error('allocation growth '+JSON.stringify({structures,profile,counts}));
 console.log(JSON.stringify({structures,profile,counts}));
}
writeFileSync(new URL('ownership.json',out),JSON.stringify(results,null,2)+'\n');
