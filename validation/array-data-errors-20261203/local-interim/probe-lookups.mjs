import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.cwd(), output=resolve('../crispbasic-evidence-20261203');
const {compileSource}=await import(pathToFileURL(join(root,'src/compiler/index.mjs')));
const {createNativeSession}=await import(pathToFileURL(join(root,'src/native-session.mjs')));
const {createWasmSession}=await import(pathToFileURL(join(root,'src/wasm-session.mjs')));
const fixtures=JSON.parse(await readFile(join(output,'lookup-cases.json'),'utf8'));
const tag=process.argv[2]||'baseline', results=[];
await mkdir(join(output,'lookup-generated'),{recursive:true});
for (const fixture of fixtures) {
    const record={...fixture,routes:{}};
    const references=[['wasm',createWasmSession]];
    if(existsSync(join(root,'.build/crispbasic-native')))references.unshift(['native',createNativeSession]);
    for (const [name,createSession] of references) {
        const session=createSession();
        try { const r=await session.run(fixture.source,{filename:fixture.id+'.bas',timeoutMs:1500});
            record.routes[name]={status:r.status,output:Buffer.from(r.output).toString('latin1'),error:r.error}; }
        catch(error){record.routes[name]={error:String(error)};}
        finally{await session.dispose();}
    }
    for(const numericProfile of ['native-bbcsdl','binary64']) {
        const file=join(output,'lookup-generated',fixture.id+'-'+numericProfile);
        try {
            await writeFile(file+'.c',compileSource(fixture.source,{numericProfile}).c);
            const built=spawnSync('gcc',['-std=c99','-pedantic-errors','-O1',file+'.c','-lm','-o',file],{encoding:'utf8',timeout:30000});
            if(built.status!==0)throw new Error(built.stderr);
            const run=spawnSync(file,[],{encoding:'utf8',timeout:5000,maxBuffer:1<<20});
            record.routes[numericProfile]={status:run.status,output:run.stdout,error:run.stderr||String(run.error||'')};
        }catch(error){record.routes[numericProfile]={error:String(error)};}
    }
    record.match=Object.values(record.routes).every(r=>r.output===record.routes.wasm.output&&r.status===0);
    results.push(record);
    console.log(JSON.stringify({id:record.id,match:record.match,routes:record.routes}));
}
await writeFile(join(output,'lookup-'+tag+'.json'),JSON.stringify(results,null,2)+'\n');
