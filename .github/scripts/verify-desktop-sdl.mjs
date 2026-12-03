#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Native execution, relocated package execution, exact bytes and retained ABI.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {bundle} from '../../src/bundle.mjs';
import {prepareSource} from '../../src/source.mjs';
import {hostSDLTarget, sdlNativeTarget, verifySDLNativeBinary} from '../../scripts/sdl-native-targets.mjs';
const target=sdlNativeTarget(), pack=resolve('.build/sdl/native',target.name,'runtime');
assert.equal(target.name,hostSDLTarget());
const output=resolve('.build/sdl-desktop-qualification');await mkdir(output,{recursive:true});
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const env={...process.env,SDL_RENDER_DRIVER:'software',SDL_AUDIODRIVER:'dummy',CRISP_BASIC_VDU_STDOUT:'1',CRISP_BASIC_BATCH:'1'};
// Real macOS/Windows display drivers. Linux developer checks use SDL dummy.
if(target.platform==='linux')env.SDL_VIDEODRIVER='dummy';
const receipt=JSON.parse(await readFile(join(pack,'runtime.json'),'utf8'));
assert.equal(receipt.linkage,'static');assert.equal(receipt.crossCompiled,false);
const runtimeBytes=await readFile(join(pack,target.runtime));verifySDLNativeBinary(runtimeBytes,target);
// Apple Silicon forbids executing ordinary writable DIM storage. Exercise the
// existing SYS/assembler interface with a separate MAP_JIT allocation and
// per-thread write/execute transitions, without changing the interpreter heap.
const inlineAssembly=target.platform==='darwin' && target.architecture==='arm64' ?
    'SYS "mmap",0,4096,7,&1802,-1,0 TO machine%%\n'+
    'IF machine%%=-1 ERROR 255,"MAP_JIT allocation failed"\n'+
    'ON ERROR SYS "pthread_jit_write_protect_np",1:SYS "munmap",machine%%,4096:QUIT 125\n'+
    'SYS "pthread_jit_write_protect_np",0\nP%=(machine%% <<<32) >>32\nQ%=machine%%>>32\n'+
    '[OPT 2\nmov w0,#42\nret\n]\n'+
    'SYS "pthread_jit_write_protect_np",1\nanswer%=USR machine%%\n'+
    'SYS "munmap",machine%%,4096 TO released%\nIF released%<>0 ERROR 255,"munmap failed"\nPRINT answer%\nEND' :
    'DIM machine%% 64\nmachine%%=(machine%%+3)AND-4\nP%=(machine%% <<<32) >>32\nQ%=machine%%>>32\n[OPT 2\n'+
    (target.architecture==='arm64'?'mov w0,#42\nret':'mov eax,42\nret')+'\n]\nPRINT USR machine%%\nEND';
const cases=[
    {name:'graphics-and-readback',source:'MODE 8\nGCOL 0,1\nRECTANGLE FILL 0,0,80,80\nGCOL 0,2\nRECTANGLE FILL 120,0,80,80\nPRINT "POINT=";POINT(20,20);":";POINT(140,20);":";POINT(220,20)\nPRINT "RGB=";TINT(20,20)<>TINT(140,20)\nEND',expected:/POINT=1:2:0\r\nRGB=-1\r\n/},
    {name:'sound-envelope',source:'ENVELOPE 1,1,0,0,0,0,0,0,126,0,0,-126,126,126\nSOUND 1,1,100,1\nWAIT 10\nPRINT "AUDIO=";ADVAL(-6)\nEND',expected:/AUDIO=16\r\n/},
    {name:'native-system-api',source:'SYS "SDL_GetTicks" TO ticks%\nPRINT "API=";ticks%>=0\nPRINT "EVAL=";EVAL("6*7")\nEND',expected:/API=-1\r\nEVAL=42\r\n/},
    {name:'native-mixed-sys-arguments',source:'angle#=1E-100:scale#=2.5\nSYS "SDL_CreateRGBSurface",0,10,20,32,&FF0000,&FF00,&FF,&FF000000 TO surface%%\nIF surface%%=0 ERROR 255,"surface allocation failed"\nSYS "rotozoomSurface",surface%%,angle#,scale#,0 TO scaled%%\nIF scaled%%=0 ERROR 255,"surface scaling failed"\nPRINT "SIZE=";!(scaled%%+16);":";!(scaled%%+20)\nSYS "SDL_FreeSurface",scaled%%\nSYS "SDL_FreeSurface",surface%%\nEND',expected:/SIZE=25:50\r\n/},
    {name:'binary-vdu',source:'VDU 65,0,255,13,10\nEND',bytes:Buffer.from([65,0,255,13,10])},
    {name:'mouse',source:'MOUSE x%,y%,b%\nPRINT "MOUSE=";b%\nEND',expected:/MOUSE=0\r\n/},
    {name:'on-error',source:'ON ERROR PRINT "CAUGHT=";ERR:END\nERROR 123,"expected"',expected:/CAUGHT=123\r\n/},
    {name:'resources-and-cwd',source:'f%=OPENIN(@dir$+"payload.bin")\nPRINT BGET#f%;BGET#f%;BGET#f%\nCLOSE#f%\nf%=OPENIN(@dir$+"COM10.bin")\nPRINT "COM10=";BGET#f%\nCLOSE#f%\nf%=OPENIN(@lib$+"../examples/keyword bytes.bin")\nPRINT "RUNTIME=";BGET#f%;":";BGET#f%\nCLOSE#f%\nf%=OPENOUT("caller-data.bin")\nBPUT#f%,81\nCLOSE#f%\nEND',expected:/1742255\r\nCOM10=66\r\nRUNTIME=60:255\r\n/,resource:true},
    {name:'quit',source:'PRINT "EXIT"\nQUIT 7',expected:/EXIT\r\n/,status:7},
    {name:'native-inline-assembly',source:inlineAssembly,expected:/42\r\n/}
];
const run=(executable,args,options={})=>{
    const r=spawnSync(executable,args,{timeout:30000,maxBuffer:4<<20,...options});assert.ifError(r.error);assert.equal(r.signal,null,r.stderr?.toString());return r;
};
const records=[];
for(const fixture of cases){
    const directory=await mkdtemp(join(tmpdir(),'cb sdl ä-'));
    try{
        const source=join(directory,'main.bas'),resources=join(directory,'payload.bin'),ordinaryName=join(directory,'COM10.bin'),caller=join(directory,'caller'),extract=join(directory,'extract');
        await mkdir(caller);await mkdir(extract);await writeFile(source,prepareSource(fixture.source).numberedSource,'latin1');
        await copyFile(source,join(output,fixture.name+'.bas'));
        await writeFile(resources,Buffer.from([17,42,255]));
        await writeFile(ordinaryName,Buffer.from([66]));
        // Exercise the runtime-relative layout used by the unchanged SDLIDE.
        // Use a separate verified pack; never modify the original build receipt.
        let fixturePack=pack;
        if(fixture.resource){
            fixturePack=join(directory,'runtime pack');await cp(pack,fixturePack,{recursive:true});
            const additions=[];
            for(const path of ['examples/keyword bytes.bin','lib/layout-anchor.bin']){
                const bytes=Buffer.from([60,255]);
                await mkdir(join(fixturePack,path,'..'),{recursive:true});
                await writeFile(join(fixturePack,path),bytes);
                additions.push({path,bytes:bytes.length,sha256:digest(bytes),executable:false});
            }
            await writeFile(join(fixturePack,'runtime.json'),JSON.stringify({...receipt,
                files:[...receipt.files,...additions]}));
        }
        const built=await bundle(fixture.source,{filename:source,target:target.name,runtimePack:fixturePack,
            output:join(directory,'relocated'+target.extension),assets:fixture.resource?[
                {source:resources,path:'payload.bin'},{source:ordinaryName,path:'COM10.bin'}]:[]});
        const processEnv={...env,TMPDIR:extract};
        const direct=run(join(fixturePack,target.runtime),[source],{cwd:caller,env:{...processEnv,CRISP_BASIC_SOURCE:source,CRISP_BASIC_PROGRAM_PATH:source,CRISP_BASIC_CWD:caller}});
        assert.equal(direct.status,fixture.status||0,direct.stderr.toString());
        if(fixture.bytes)assert.deepEqual(direct.stdout,fixture.bytes);else assert.match(direct.stdout.toString('latin1'),fixture.expected);
        await rm(source);await rm(resources);await rm(ordinaryName);
        if(fixture.resource)await rm(fixturePack,{recursive:true});
        let executable=built.path;
        if(target.platform==='darwin'){
            const unpacked=join(directory,'unpacked');await mkdir(unpacked);
            execFileSync('ditto',['-x','-k',built.path,unpacked]);
            executable=join(unpacked,'CrispBASIC.app/Contents/MacOS/launcher');
            const app=join(unpacked,'CrispBASIC.app');
            assert.equal(built.metadata.macAppSigning,`${receipt.macOSSigning?.mode || 'ad-hoc'}-resource-sealed`);
            assert.deepEqual(built.distribution.archiveVerification,
                {signatureVerified:true,payloadBytesVerified:true,stapledTicketVerified:false});
            assert.ok((await readFile(join(app,'Contents/_CodeSignature/CodeResources'))).length);
            execFileSync('codesign',['--verify','--strict','--deep',app]);
            for(const name of ['launcher','bbcsdl'])execFileSync('codesign',['--verify','--strict',join(app,'Contents/MacOS',name)]);
        }
        const runs=[];
        for(let boot=1;boot<=2;boot++){
            const r=run(executable,[],{cwd:caller,env:processEnv});assert.equal(r.status,direct.status,r.stderr.toString());assert.deepEqual(r.stdout,direct.stdout);
            assert.deepEqual(await readdir(extract),[],'normal exit removes Windows/Linux extraction');
            if(fixture.resource)assert.deepEqual(await readFile(join(caller,'caller-data.bin')),Buffer.from([81]));
            await writeFile(join(output,`${fixture.name}.${boot}.stdout`),r.stdout);await writeFile(join(output,`${fixture.name}.${boot}.stderr`),r.stderr);
            runs.push({boot,exitCode:r.status,stdoutSha256:digest(r.stdout),stderrSha256:digest(r.stderr)});
        }
        const information=run(executable,['--bundle-info'],{cwd:caller,env:processEnv});assert.equal(information.status,0);
        const metadata=JSON.parse(information.stdout);assert.equal(metadata.target,target.name);assert.equal(metadata.sourceSha256,built.metadata.sourceSha256);
        assert.equal(metadata.capabilities.graphicsReadback,true);assert.equal(metadata.capabilities.sound,true);
        if(fixture.name==='graphics-and-readback')await copyFile(built.path,join(output,'sample'+target.extension));
        records.push({name:fixture.name,sourceSha256:digest(Buffer.from(fixture.source)),packageSha256:built.sha256,packageBytes:built.bytes,
            direct:{exitCode:direct.status,stdoutSha256:digest(direct.stdout)},runs});
    }finally{await rm(directory,{recursive:true,force:true});}
}
assert.equal(records.length,10);assert.ok(records.every(record=>record.runs.length===2));
const sourcePaths=execFileSync('git',['ls-files','src/','scripts/','sdl/','.github/scripts/verify-desktop-sdl.mjs'],{encoding:'utf8'}).trim().split('\n');
const sourceInputs=Object.fromEntries(await Promise.all(sourcePaths.map(async path=>[path,digest(await readFile(path))])));
const result={schemaVersion:1,passed:true,target:target.name,host:{platform:process.platform,architecture:process.arch,node:process.version},
    revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    worktreeStatus:execFileSync('git',['status','--porcelain'],{encoding:'utf8'}),sourceInputs,expectedCases:10,cases:records,
    runtime:{receiptSha256:digest(await readFile(join(pack,'runtime.json'))),runtimeSha256:digest(runtimeBytes)},
    limits:['Software rendering and dummy audio verify native graphics/readback and sound queues, not physical speakers or human device input.',
        ...(target.platform==='darwin'?[receipt.macOSSigning?.mode==='developer-id'?
            'This gate executes Developer ID signed applications; notarization is a separate final distribution step.':
            'macOS images are ad-hoc signed; notarization and Developer ID distribution are not established.']:[])]};
await writeFile(join(output,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
