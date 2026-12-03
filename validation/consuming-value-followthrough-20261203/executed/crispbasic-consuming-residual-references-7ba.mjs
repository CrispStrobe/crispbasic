import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNativeSession} from '/workspace/scratch/5c4d9f5f7de0/crispbasic/src/native-session.mjs';
import {createWasmSession} from '/workspace/scratch/5c4d9f5f7de0/crispbasic/src/wasm-session.mjs';
const source=readFileSync('/tmp/crispbasic-consuming-residual-7ba/colour.bas','utf8');
const result={source,sourceSha256:createHash('sha256').update(source).digest('hex'),references:[]};
for(const [profile,create] of [['native-bbcsdl',createNativeSession],['binary64',createWasmSession]]){
 const session=create();
 try{result.references.push({profile,...await session.run(source,{filename:'colour-consumer-residual.bas'})});}finally{await session.dispose();}
}
writeFileSync('/tmp/crispbasic-consuming-residual-7ba/references.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
