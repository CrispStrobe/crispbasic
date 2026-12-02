import {compileSource} from '../crispbasic-runtime/src/compiler/index.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const directory=process.argv[2];
await mkdir(directory,{recursive:true});
const preamble='#include <stdlib.h>\nstatic void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const harness=`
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
const sources={
 'initializer-literal':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nLOCAL a%()\nDIM a%(0)\nON ERROR LOCAL ENDPROC\na%()=4,9\nENDPROC\n',
 'initializer-expression':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nLOCAL a%()\nDIM a%(0)\nON ERROR LOCAL ENDPROC\na%()=a%()+1,9\nENDPROC\n',
 'initializer-string':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nLOCAL a$()\nDIM a$(0)\nON ERROR LOCAL ENDPROC\na$()=STRING$(8,"x"),"y"\nENDPROC\n',
 'sqrt-negative':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nON ERROR LOCAL ENDPROC\nx=SQR(-1)\nENDPROC\n',
 'sqrt-string':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nON ERROR LOCAL ENDPROC\nx=SQR(STRING$(8,"x"))\nENDPROC\n',
 'dim-negative':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nLOCAL a%()\nON ERROR LOCAL ENDPROC\nDIM a%(-1)\nENDPROC\n',
 'axis-invalid':'FOR i%=1 TO @COUNT@:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\nLOCAL a%()\nDIM a%(0)\nON ERROR LOCAL ENDPROC\nx=DIM(a%(),0)\nENDPROC\n'
};
const results=[];
for(const [id,template] of Object.entries(sources))for(const profile of ['native-bbcsdl','binary64'])for(const count of [1,25]){
 const source=template.replace('@COUNT@',String(count));
 const c=preamble+compileSource(source,{numericProfile:profile}).c+harness;
 const path=directory+'/'+id+'-'+profile+'-'+count;
 await writeFile(path+'.c',c);
 const cc=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',path+'.c','-lm','-o',path],{encoding:'utf8'});
 if(cc.status!==0)throw new Error(cc.stderr);
 const run=spawnSync(path,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
 const result={id,profile,count,source,status:run.status,stdout:run.stdout,stderr:run.stderr,error:run.error?.message};
 console.log(JSON.stringify(result));results.push(result);
 await writeFile(directory+'/results.json',JSON.stringify(results,null,2)+'\n');
}
