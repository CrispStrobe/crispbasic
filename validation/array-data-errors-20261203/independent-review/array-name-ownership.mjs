import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root='/workspace/scratch/dfe700cb645c/intake-review';
const tag=process.argv[2]||'baseline';
const modulePath=tag==='baseline'?'./baseline/src/compiler/index.mjs':'../crispbasic/src/compiler/index.mjs';
const {compileSource}=await import(modulePath);
const prefix=`#include <stdio.h>
#include <stdlib.h>
static long live;
static void *tracked_malloc(size_t n){void *p=malloc(n);if(p)live++;return p;}
static void *tracked_calloc(size_t n,size_t s){void *p=calloc(n,s);if(p)live++;return p;}
static void tracked_free(void *p){if(p)live--;free(p);}
static void *tracked_realloc(void *p,size_t n){int had=p!=NULL;void *q=realloc(p,n);if(!had&&q)live++;else if(had&&!n&&!q)live--;return q;}
static void report(void){fprintf(stderr,"LIVE_ALLOCATIONS=%ld\\n",live);}
#define malloc tracked_malloc
#define calloc tracked_calloc
#define free tracked_free
#define realloc tracked_realloc
#define main cb_example_main
`;
const suffix='\n#undef main\nint main(void){atexit(report);return cb_example_main();}\n';
const fixtures=[
 ['unknown-copy','LOCAL b()\nDIM b(3)\nb()=1','b()=a()'],
 ['unknown-staged-numeric','LOCAL b()\nDIM b(3)\nb()=1','b()=b()+a()'],
 ['unknown-staged-strings','LOCAL b$()\nDIM b$(3)\nb$()="x"','b$()=b$()+a$()'],
 ['unknown-after-owned-string','LOCAL b$()\nDIM b$(3)\nb$()="x"','b$()=b$()+(STRING$(32,"x"))+a$()'],
 ['unknown-dot-left','LOCAL b()\nDIM b(1,1)\nb()=1','b()=a().b()'],
 ['unknown-dot-right','LOCAL b()\nDIM b(1,1)\nb()=1','b()=b().a()']
];
await mkdir(root+'/ownership-'+tag,{recursive:true});
const results=[];
for(const [id,setup,operation] of fixtures)for(const numericProfile of ['native-bbcsdl','binary64']){
 const r={id,numericProfile,runs:[]};
 for(const repetitions of [1,25]){
  const source=`FOR i%=1 TO ${repetitions}:PROCp:NEXT\nPRINT "done"\nEND\nDEF PROCp\n`+setup+'\nON ERROR LOCAL ENDPROC\n'+operation+'\nENDPROC\n';
  const file=root+'/ownership-'+tag+'/'+id+'-'+numericProfile+'-'+repetitions;
  try{
   await writeFile(file+'.c',prefix+compileSource(source,{numericProfile}).c+suffix);
   const cc=spawnSync('gcc',['-std=c99','-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
   if(cc.status!==0)throw new Error('compile '+cc.stderr);
   const x=spawnSync(file,[],{encoding:'utf8',timeout:5000,env:{...process.env,ASAN_OPTIONS:'detect_leaks=0'}});
   r.runs.push({repetitions,source,status:x.status,signal:x.signal,output:x.stdout,stderr:x.stderr,error:String(x.error||''),live:Number(x.stderr.match(/LIVE_ALLOCATIONS=(\d+)/)?.[1])});
  }catch(e){r.runs.push({repetitions,source,error:String(e)})}
 }
 results.push(r);console.log(JSON.stringify({id,numericProfile,runs:r.runs.map(({source,...rest})=>rest)}));
}
const repo=tag==='baseline'?root+'/baseline':'/workspace/scratch/dfe700cb645c/crispbasic';
const hashes={};for(const p of ['src/compiler/index.mjs','src/compiler/runtime.mjs'])hashes[p]=createHash('sha256').update(await readFile(repo+'/'+p)).digest('hex');
await writeFile(root+'/array-name-ownership-'+tag+'.json',JSON.stringify({hashes,results},null,2)+'\n');
