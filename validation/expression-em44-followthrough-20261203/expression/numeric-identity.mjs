import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileSource as previous} from '/workspace/scratch/feec7adc560f/crispbasic/src/compiler/index.mjs';
import {compileSource as candidate} from '../expression-ownership/src/compiler/index.mjs';
const cases=[
 {name:'arithmetic',source:'ON ERROR PRINT ERR:END\nPRINT ;(2+3)*(4-1) DIV 2\nEND\n'},
 {name:'numeric-dollar-function',source:'ON ERROR PRINT ERR:END\nPRINT ;FNnumeric$+3\nEND\nDEF FNnumeric$=2\n'},
 {name:'recursive-numeric-function',source:'ON ERROR PRINT ERR:END\nPRINT ;FNfactorial(4)\nEND\nDEF FNfactorial(n%)\nIF n%<2 THEN =1\n=n%*FNfactorial(n%-1)\n'},
 {name:'numeric-local-error',source:'ON ERROR PRINT ERR:END\nPRINT ;(1+2)*FNsafe\nEND\nDEF FNsafe\nON ERROR LOCAL =7\nERROR 99,"caught"\n=0\n'}
];
const old='else if (!strncmp(message, "type mismatch", 13)) { code = 6; text = "Type mismatch"; }';
const added='else if (!strncmp(message, "type mismatch", 13) || !strcmp(message, "number required")) { code = 6; text = "Type mismatch"; }';
const records=[];
for(const f of cases)for(const numericProfile of ['native-bbcsdl','binary64']) {
 const a=previous(f.source,{numericProfile}),b=candidate(f.source,{numericProfile});
 const identicalAfterIntendedRuntimeMapping=a.c.replace(old,added)===b.c&&JSON.stringify(a.sourceMap)===JSON.stringify(b.sourceMap);
 records.push({...f,numericProfile,identicalAfterIntendedRuntimeMapping,previousSha256:createHash('sha256').update(a.c).digest('hex'),candidateSha256:createHash('sha256').update(b.c).digest('hex')});
 if(!identicalAfterIntendedRuntimeMapping)throw new Error(f.name);
}
await writeFile(new URL('numeric-identity.json',import.meta.url),JSON.stringify(records,null,2)+'\n');
console.log(records.length,'trapping numeric C/source maps identical apart from intended trapped-error mapping');
