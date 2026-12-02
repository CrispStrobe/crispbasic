import {createWasmSession} from '../crispbasic-error-fix/src/wasm-session.mjs';
const header='10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END\n';
const bodies=[['no-cont-data-type','70 READ n%\n100 END\n200 DATA "x"\n'],['read-exhaustion-restores','70 READ n%,m%\n100 END\n200 DATA 2\n'],['read-success-second-target','15 DIM a%(0)\n70 READ n%,a%(1)\n100 END\n200 DATA 2,3\n']];
let out=[];
for(const [id,body] of bodies){const source=header+body,s=createWasmSession(),r=await s.run(source);await s.dispose();out.push({id,source,status:r.status,output:Buffer.from(r.output).toString('latin1')});}
console.log(JSON.stringify(out,null,2));
