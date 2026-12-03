import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const baseline='/workspace/scratch/feec7adc560f/scalar-review';
const candidate=process.argv[2]||'/workspace/scratch/feec7adc560f/scalar-entry-review';
const label=process.argv[3]||'entry';
const a=await import(pathToFileURL(baseline+'/src/compiler/index.mjs'));
const b=await import(pathToFileURL(candidate+'/src/compiler/index.mjs'));
const {listCompilerTargets}=await import(pathToFileURL(baseline+'/src/compiler-targets.mjs'));
const programs=[
 ['simple', 'PRINT "hello"\nEND\n'],
 ['numeric-call','PROCtake(4)\nPRINT ;FNtake(5)\nEND\nDEF PROCtake(n%)\nPRINT ;n%\nENDPROC\nDEF FNtake(n%)\n=n%+1\n'],
 ['string-call','s$="caller"\nPROCtake("value")\nPRINT s$\nEND\nDEF PROCtake(s$)\nPRINT s$\nENDPROC\n'],
 ['array-call','DIM a$(0):a$(0)="caller"\nPROCtake(a$())\nPRINT a$(0)\nEND\nDEF PROCtake(p$())\np$(0)+="!"\nENDPROC\n'],
 ['scalar-return','a$="caller"\nb$=FNtake$(a$)\nPRINT a$;":";b$\nEND\nDEF FNtake$(RETURN p$)\np$+="!"\n=p$\n'],
 ['array-return','DIM a$(0):a$(0)="caller"\nPROCtake(a$())\nPRINT a$(0)\nEND\nDEF PROCtake(RETURN p$())\np$(0)+="!"\nENDPROC\n'],
 ['structure-call','DIM s{text$}:s.text$="caller"\nPROCtake(s{})\nPRINT s.text$\nEND\nDEF PROCtake(p{})\np.text$+="!"\nENDPROC\n'],
 ['zero-argument-trapping-only','PROCtake\nEND\nDEF PROCtake\nON ERROR LOCAL PRINT ;ERR:ENDPROC\nERROR 99,"x"\nENDPROC\n']
];
const records=[];
const hash=s=>createHash('sha256').update(s).digest('hex');
for(const [name,source] of programs) for(const target of listCompilerTargets()) {
 const results=[];
 for(const compiler of [a,b]) {
  try {const result=compiler.compileSource(source,{target:target.id,filename:name+'.bas'});
   results.push({sha256:hash(result.c),metadata:result.metadata,sourceMap:result.sourceMap});}
  catch(e){results.push({error:e.message,code:e.code,line:e.line,basicLine:e.basicLine});}
 }
 const same=JSON.stringify(results[0])===JSON.stringify(results[1]);
 records.push({name,target:target.id,same,baseline:results[0],candidate:results[1]});
 if(!same)throw new Error(JSON.stringify(records.at(-1)));
}
await writeFile(new URL('./'+label+'-nontrapping-identity.json',import.meta.url),JSON.stringify(records,null,2)+'\n');
console.log(JSON.stringify({programs:programs.length,targets:listCompilerTargets().length,comparisons:records.length,allIdentical:true}));
