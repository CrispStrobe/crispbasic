import {readFileSync,openSync,closeSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const suites=['test:compiler:parity','test:compiler:wasm-parity'];
const results=[];
for(const suite of suites){
 const original=pkg.scripts[suite];
 const words=original.split(/\s+/);
 if(words[0]!=='node'||words[1]!=='--test'||words.slice(2).some(x=>!/^tests\/[a-zA-Z0-9._-]+\.mjs$/.test(x)))throw Error('Unexpected test script shape');
 const command=[process.execPath,'--test','--test-concurrency=2',...words.slice(2)];
 const label=suite.endsWith('wasm-parity')?'wasm-parity':'native-parity';
 const log='.build/'+label+'.log';
 const startedAt=new Date().toISOString();
 console.log(JSON.stringify({event:'start',suite,startedAt,log,testFiles:words.length-2,concurrency:2}));
 const fd=openSync(log,'w');
 const child=spawn(command[0],command.slice(1),{stdio:['ignore',fd,fd]});
 const status=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal}));});
 closeSync(fd);
 const content=readFileSync(log,'utf8');
 const entry={suite,originalScript:original,command,startedAt,completedAt:new Date().toISOString(),...status,log,sha256:createHash('sha256').update(content).digest('hex'),summary:content.split('\n').filter(l=>/^# (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) /.test(l))};
 results.push(entry);
 writeFileSync('.build/parity-results.json',JSON.stringify({commit:'b8f4ca4c7aade946400fafe45c7df54ed9520ad4',tree:'f7f939be365878130e1d73d1caaa2b244c72705a',results},null,2)+'\n');
 console.log(JSON.stringify({event:'complete',...entry}));
}
process.exitCode=results.some(x=>x.code!==0)?1:0;
