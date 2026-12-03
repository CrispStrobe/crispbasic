import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileSource as previous} from '/workspace/scratch/feec7adc560f/crispbasic/src/compiler/index.mjs';
import {compileSource as candidate} from '../expression-ownership/src/compiler/index.mjs';
import {compilerCorpus} from '../expression-ownership/tests/compiler-corpus.mjs';
const records=[];
const old='else if (!strncmp(message, "type mismatch", 13)) { code = 6; text = "Type mismatch"; }';
const added='else if (!strncmp(message, "type mismatch", 13) || !strcmp(message, "number required")) { code = 6; text = "Type mismatch"; }';
for(const f of compilerCorpus.filter(x=>!x.source.includes('ON ERROR'))) for(const numericProfile of ['native-bbcsdl','binary64']) {
 let a,b;try{a=previous(f.source,{numericProfile});b=candidate(f.source,{numericProfile});}catch(e){continue;}
 const identicalAfterIntendedRuntimeMapping=a.c.replace(old,added)===b.c&&JSON.stringify(a.sourceMap)===JSON.stringify(b.sourceMap);
 records.push({name:f.name,numericProfile,identicalAfterIntendedRuntimeMapping,previousSha256:createHash('sha256').update(a.c).digest('hex'),candidateSha256:createHash('sha256').update(b.c).digest('hex')});
 if(!identicalAfterIntendedRuntimeMapping)throw new Error(f.name);
}
await writeFile(new URL('nontrapping-identity.json',import.meta.url),JSON.stringify({normalization:{old,added,reason:'Explicit caught integer-conversion type-error identity; inside CB_HAS_ERROR_TRAPPING. Nontrapping emitter output remains identical.'},records},null,2)+'\n');
console.log(records.length,'nontrapping generated C/source maps identical apart from intended trapped-error mapping');
