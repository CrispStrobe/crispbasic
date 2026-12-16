// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, open, readFile, readdir, rename, rm, symlink, unlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {bundleSDL, validateSDLAssetPath} from '../src/bundle-sdl.mjs';
import {createMacAppZip} from '../src/sdl-app-zip.mjs';
import {hostSDLTarget, sdlNativeTarget, verifySDLNativeBinary} from '../scripts/sdl-native-targets.mjs';
import {desktopWindowsTools, patchWindowsArm64SDLSource} from '../scripts/sdl-desktop-tools.mjs';
import {macOSSigningConfiguration, macOSSigningArguments, macOSNotaryArguments} from '../src/sdl-macos-signing.mjs';
import {nativePeFixture} from './fixtures/native-pe.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function macho(architecture){
    const b=Buffer.alloc(1024);b.writeUInt32LE(0xfeedfacf);b.writeUInt32LE(architecture==='x64'?0x01000007:0x0100000c,4);
    b.writeUInt32LE(2,12);b.writeUInt32LE(2,16);b.writeUInt32LE(96,20);b.writeUInt32LE(0x19,32);b.writeUInt32LE(72,36);
    b.writeBigUInt64LE(0x100000000n,56);b.writeBigUInt64LE(4096n,64);b.writeBigUInt64LE(1024n,80);b.writeUInt32LE(7,88);b.writeUInt32LE(5,92);
    b.writeUInt32LE(0x80000028,104);b.writeUInt32LE(24,108);b.writeBigUInt64LE(512n,112);return b;
}
async function fixture(t,target,{realMac=false}={}){
    const directory=await mkdtemp(join(tmpdir(),'crisp-sdl-pack-'));t.after(()=>rm(directory,{recursive:true,force:true}));
    const pack=join(directory,'runtime');await mkdir(join(pack,'notices'),{recursive:true});
    const config=sdlNativeTarget(target);let binary=config.platform==='win32'?nativePeFixture({architecture:config.architecture}):macho(config.architecture);
    if(realMac && process.platform==='darwin' && config.platform==='darwin'){
        const source=join(directory,'fixture.c'), executable=join(directory,'fixture');
        await writeFile(source,'int main(void) { return 0; }\n');
        const cc=spawnSync('/usr/bin/clang',['-arch',config.architecture==='arm64'?'arm64':'x86_64',source,'-o',executable],{encoding:'utf8'});
        assert.ifError(cc.error);assert.equal(cc.status,0,cc.stderr);
        const sign=spawnSync('/usr/bin/codesign',['--force','--sign','-',executable],{encoding:'utf8'});
        assert.ifError(sign.error);assert.equal(sign.status,0,sign.stderr);binary=await readFile(executable);
    }
    const files=[{path:config.runtime,bytes:binary,executable:true},{path:'notices/BBCSDL-LICENSE.txt',bytes:Buffer.from('test notice')},
        {path:'notices/dependencies.json',bytes:Buffer.from('{"linkage":"static"}\n')}];
    for(const f of files)await writeFile(join(pack,f.path),f.bytes);
    await writeFile(join(pack,config.launcher),binary);
    const receipt={schemaVersion:1,format:'crispbasic-sdl-runtime',profile:'bbcsdl-full-native',target,linkage:'static',
        launcher:{path:config.launcher,sha256:digest(binary)},files:files.map(f=>({...f,sha256:digest(f.bytes),bytes:f.bytes.length}))};
    await writeFile(join(pack,'runtime.json'),JSON.stringify(receipt));return {directory,pack,config,binary,receipt};
}
test('full SDL targets distinguish native packages from the headless interpreter catalog',()=>{
    assert.equal(hostSDLTarget('darwin','arm64'),'macos-arm64');assert.equal(hostSDLTarget('win32','x64'),'windows-x64');
    assert.equal(sdlNativeTarget('macos-arm64').packageFormat,'macos-app-zip');
    assert.equal(hostSDLTarget('win32','arm64'),'windows-arm64');
    const windowsArm=sdlNativeTarget('windows-arm64');
    assert.equal(windowsArm.platform,'win32');assert.equal(windowsArm.architecture,'arm64');
    assert.equal(windowsArm.packageFormat,'self-extracting');assert.equal(windowsArm.nasm,false);
    assert.equal(windowsArm.assemblerSource,'bbasmb_arm_64');assert.equal(windowsArm.dataSource,'bbdata_arm_64.s');
    assert.equal(verifySDLNativeBinary(nativePeFixture({architecture:'arm64'}),windowsArm).architecture,'arm64');
    assert.throws(()=>verifySDLNativeBinary(nativePeFixture(),windowsArm),/PE executable/);
    assert.throws(()=>verifySDLNativeBinary(macho('arm64'),sdlNativeTarget('macos-x64')),/Mach-O/);
    assert.throws(()=>verifySDLNativeBinary(nativePeFixture({architecture:'arm64'}),sdlNativeTarget('windows-x64')),/PE executable/);
});
test('Windows resources reject device aliases, streams and normalization collisions',()=>{
    for(const name of ['CON','nul.txt','dir/COM1.bin','lpt9','a:b','a.','a ','bad?name','a/../b'])
        assert.throws(()=>validateSDLAssetPath(name,{windows:true}));
    assert.equal(validateSDLAssetPath('data/COM10.bin',{windows:true}),'data/COM10.bin');
    assert.equal(validateSDLAssetPath('data/my file.bin',{windows:true}),'data/my file.bin');
});
test('Windows desktop tools follow LLVM-MinGW and GNU compiler paths without a shell',()=>{
    assert.deepEqual(desktopWindowsTools('C:\\build tools\\aarch64-w64-mingw32-clang.exe',{}),{
        objdump:'C:\\build tools\\llvm-objdump.exe',resourceCompiler:'C:\\build tools\\aarch64-w64-mingw32-windres.exe',
        ar:'C:\\build tools\\llvm-ar.exe',ranlib:'C:\\build tools\\llvm-ranlib.exe'});
    assert.equal(desktopWindowsTools('/opt/cross/x86_64-w64-mingw32-gcc',{}).objdump,'/opt/cross/x86_64-w64-mingw32-objdump');
    assert.equal(desktopWindowsTools('gcc',{}).objdump,'objdump');
    assert.equal(desktopWindowsTools('clang',{OBJDUMP:'my inspector',WINDRES:'my resource'}).objdump,'my inspector');
    assert.equal(desktopWindowsTools('clang',{WINDRES:'my resource'}).resourceCompiler,'my resource');
});
test('Windows ARM64 host patch refuses upstream drift and isolates the SYS register-bank change',()=>{
    const source='#ifdef _WIN32\none\n#endif\n#ifdef _WIN32\ntwo\n#endif\n#ifdef _WIN32\nthree\n#endif\n';
    const patched=patchWindowsArm64SDLSource('src/bbexec.c',source);
    assert.equal((patched.match(/!defined\(__aarch64__\)/g)||[]).length,3);
    assert.throws(()=>patchWindowsArm64SDLSource('src/bbexec.c',source+'#ifdef _WIN32\n'),/anchor changed/);
    assert.equal(patchWindowsArm64SDLSource('src/bbeval.c',source),source);
    const data='.global stavar\n.global pfont\n.global savesp\n.global vduptr\n.data\nstavar: .quad 0\n';
    const patchedData=patchWindowsArm64SDLSource('src/bbdata_arm_64.s',data);
    assert.match(patchedData,/\.global stavar\n\.data\nstavar: \.quad 0\n$/);
    assert.doesNotMatch(patchedData,/\.global (?:pfont|savesp|vduptr)\b/);
    assert.throws(()=>patchWindowsArm64SDLSource('src/bbdata_arm_64.s',data+'.global savesp\n'),/anchor changed/);
});
test('macOS signing defaults to deterministic ad-hoc and requires an explicit Developer ID for notarization',()=>{
    const defaultConfig=macOSSigningConfiguration(undefined,{});
    assert.equal(defaultConfig.mode,'ad-hoc');assert.equal(defaultConfig.notarizationProfile,undefined);
    assert.deepEqual(macOSSigningArguments('/app',defaultConfig),['--force','--sign','-','--timestamp=none','/app']);
    for(const options of [{notarizationProfile:'profile'},{keychain:'/keychain'},
        {identity:'Apple Development: Test'},{identity:'Developer ID Application: Test',password:'secret'},
        {identity:'Developer ID Application: Test',notarizationKeychain:'/keychain'},
        {identity:'Developer ID Application: Test',notarizationProfile:'bad\nprofile'}])
        assert.throws(()=>macOSSigningConfiguration(options));
    assert.throws(()=>macOSNotaryArguments('submit','app.zip',defaultConfig),/requires Developer ID/);
    const configured=macOSSigningConfiguration(undefined,{
        CRISP_BASIC_MACOS_SIGN_IDENTITY:'Developer ID Application: Test (1234567890)',
        CRISP_BASIC_MACOS_SIGN_KEYCHAIN:'/tmp/signing keychain',
        CRISP_BASIC_MACOS_NOTARIZE_PROFILE:'release',CRISP_BASIC_MACOS_NOTARIZE_KEYCHAIN:'/tmp/notary keychain'});
    assert.equal(configured.mode,'developer-id');assert.ok(Object.isFrozen(configured));
    assert.deepEqual(macOSSigningArguments('/my app',configured,{entitlements:'/runtime entitlements'}),[
        '--force','--sign','Developer ID Application: Test (1234567890)','--timestamp','--options','runtime',
        '--keychain','/tmp/signing keychain','--entitlements','/runtime entitlements','/my app']);
    assert.deepEqual(macOSNotaryArguments('submit','app.zip',configured),[
        'notarytool','submit','app.zip','--keychain-profile','release','--keychain','/tmp/notary keychain',
        '--wait','--timeout','20m','--output-format','json']);
    assert.throws(()=>macOSNotaryArguments('delete','app.zip',configured),/Unsupported/);
});
test('macOS signing requests fail before writing on unsupported hosts or incompatible packs',async t=>{
    const {directory,pack}=await fixture(t,'macos-x64');
    const output=join(directory,'existing.zip');await writeFile(output,'keep');
    await assert.rejects(bundleSDL('END',{filename:join(directory,'program.bas'),output,overwrite:true,
        target:'macos-x64',runtimePack:pack,macosSigning:{identity:'Developer ID Application: Test'}}),
    process.platform==='darwin'?/requires a runtime pack built with the same Developer ID/:/require macOS/);
    assert.equal(await readFile(output,'utf8'),'keep');
    await assert.rejects(bundleSDL('END',{target:'windows-arm64',macosSigning:{}}),/requires a macOS SDL target/);
});
test('stored app ZIP has independent CRC anchor and executable POSIX mode',()=>{
    const zip=createMacAppZip([{path:'App.app/Contents/MacOS/run',bytes:Buffer.from('123456789'),executable:true}]);
    assert.equal(zip.readUInt32LE(14),0xcbf43926);
    const central=zip.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));
    assert.equal(zip.readUInt32LE(central+38)>>>16,0o100755);
    assert.throws(()=>createMacAppZip([{path:'../bad',bytes:Buffer.alloc(0)}]),/Invalid app archive path/);
    assert.throws(() => createMacAppZip([{path: 'é'.repeat(32768), bytes: Buffer.alloc(0)}]),
        /SDL application exceeds ZIP size limit/);
});
for(const target of ['macos-x64','macos-arm64'])test(target+' packages a relocatable app and seals its resources on macOS',async t=>{
    const {directory,pack,binary}=await fixture(t,target,{realMac:true});
    const asset=join(directory,'data.bin');await writeFile(asset,Buffer.from([0,13,10,255]));
    const result=await bundleSDL('PRINT "ok"\nEND',{filename:join(directory,'source.bas'),target,runtimePack:pack,
        assets:[{source:asset,path:'data.bin'}],title:'A<&>"'});
    assert.ok(result.path.endsWith('.app.zip'));assert.equal(result.metadata.packageFormat,'macos-app-zip');
    const parsed=spawnSync(process.platform==='win32'?'python':'python3',['-c',
        'import zipfile,json,hashlib,sys\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nprint(json.dumps({i.filename:{"sha":hashlib.sha256(z.read(i)).hexdigest(),"mode":i.external_attr>>16} for i in z.infolist()}))',result.path],{encoding:'utf8'});
    assert.ifError(parsed.error);assert.equal(parsed.status,0,parsed.stderr);const files=JSON.parse(parsed.stdout);
    assert.deepEqual(files['CrispBASIC.app/Contents/MacOS/bbcsdl'],{sha:digest(binary),mode:0o100755});
    const launcher=files['CrispBASIC.app/Contents/MacOS/launcher'];assert.equal(launcher.mode,0o100755);
    if(process.platform==='darwin'){
        assert.equal(result.metadata.macAppSigning,'ad-hoc-resource-sealed');
        assert.deepEqual(result.distribution,{signing:{mode:'ad-hoc',hardenedRuntime:false,secureTimestamp:false},notarization:null,
            archiveVerification:{signatureVerified:true,payloadBytesVerified:true,stapledTicketVerified:false}});
        assert.notEqual(launcher.sha,digest(binary));
        assert.ok(files['CrispBASIC.app/Contents/_CodeSignature/CodeResources']);
        const unpacked=join(directory,'unpacked');await mkdir(unpacked);
        const extract=spawnSync('/usr/bin/ditto',['-x','-k',result.path,unpacked],{encoding:'utf8'});
        assert.ifError(extract.error);assert.equal(extract.status,0,extract.stderr);
        const app=join(unpacked,'CrispBASIC.app');
        const verify=()=>spawnSync('/usr/bin/codesign',['--verify','--strict','--deep',app],{encoding:'utf8'});
        const valid=verify();assert.ifError(valid.error);assert.equal(valid.status,0,valid.stderr);
        await writeFile(join(app,'Contents/Resources/program/data.bin'),Buffer.from([1,13,10,255]));
        const tampered=verify();assert.ifError(tampered.error);assert.notEqual(tampered.status,0,'resource tampering must invalidate the app seal');
    }else{
        assert.equal(result.metadata.macAppSigning,'unsealed-cross-host');
        assert.equal(launcher.sha,digest(binary));
        assert.equal(files['CrispBASIC.app/Contents/_CodeSignature/CodeResources'],undefined);
    }
    assert.equal(files['CrispBASIC.app/Contents/Resources/program/data.bin'].sha,digest(Buffer.from([0,13,10,255])));
    const archive = await readFile(result.path);
    assert.equal(result.bytes, archive.length);
    assert.equal(result.sha256, digest(archive));
});
for(const target of ['windows-x64','windows-arm64'])test(target+' package preserves complete PE launcher and its exact binary resources',async t=>{
    const {directory,pack,binary}=await fixture(t,target);
    const data = Buffer.of(0, 13, 10, 255), asset = join(directory, 'input.bin');
    await writeFile(asset, data);
    const result = await bundleSDL('END', {filename: join(directory, 'program.bas'), target, runtimePack: pack,
        assets: [{source: asset, path: 'input.bin'}]});
    assert.ok(result.path.endsWith('.exe'));
    const bytes = await readFile(result.path), footer = bytes.subarray(-32);
    assert.deepEqual(bytes.subarray(0, binary.length), binary);
    assert.equal(footer.subarray(0, 13).toString(), 'CRISPSDLBNDL1');
    assert.equal(result.bytes, bytes.length);
    assert.equal(result.sha256, digest(bytes));
    const archiveSize = Number(footer.readBigUInt64LE(16)), metadataSize = Number(footer.readBigUInt64LE(24));
    assert.equal(binary.length + archiveSize + metadataSize + footer.length, bytes.length);
    let offset = binary.length + 4, embedded;
    const entries = bytes.readUInt32LE(binary.length);
    for (let index = 0; index < entries; index++) {
        const nameSize = bytes.readUInt32LE(offset), dataSize = Number(bytes.readBigUInt64LE(offset + 8));
        offset += 16;
        const name = bytes.toString('utf8', offset, offset + nameSize);
        offset += nameSize;
        if (name === 'program/input.bin') embedded = bytes.subarray(offset, offset + dataSize);
        offset += dataSize;
    }
    assert.equal(offset, binary.length + archiveSize);
    assert.deepEqual(embedded, data);
});
test('desktop packs refuse altered launchers and incomplete static dependencies before output',async t=>{
    const {directory,pack,receipt}=await fixture(t,'macos-x64');
    receipt.files=receipt.files.filter(f=>f.path!=='notices/dependencies.json');await writeFile(join(pack,'runtime.json'),JSON.stringify(receipt));
    const options={filename:join(directory,'program.bas'),target:'macos-x64',runtimePack:pack};
    await assert.rejects(bundleSDL('END',options),/Incomplete SDL runtime pack/);
    await writeFile(join(pack,'launcher'),Buffer.from('bad'));await assert.rejects(bundleSDL('END',options),/SHA-256 mismatch/);
});

test('native SDL publishes once when two bundles request the same output', async t => {
    const {directory, pack} = await fixture(t, 'windows-x64');
    const output = join(directory, 'program.exe');
    const options = {filename: join(directory, 'program.bas'), output, target: 'windows-x64', runtimePack: pack};
    const results = await Promise.allSettled([
        bundleSDL('PRINT 1', options),
        bundleSDL('PRINT 2', options)
    ]);
    const successes = results.filter(result => result.status === 'fulfilled');
    assert.equal(successes.length, 1);
    const failure = results.find(result => result.status === 'rejected').reason;
    assert.equal(failure.code, 'EEXIST');
    assert.match(failure.message, /Output already exists: .*use --force/);
    assert.equal(digest(await readFile(output)), successes[0].value.sha256);
    assert.ok(!(await readdir(directory)).some(path => path.startsWith('.crispbasic-output-')));
});

test('native SDL staging supports an output basename near the filesystem limit', {
    skip: process.platform === 'win32' ? 'POSIX filename length fixture' : false
}, async t => {
    const {directory, pack} = await fixture(t, 'windows-x64');
    const output = join(directory, 'a'.repeat(240) + '.exe');
    const options = {filename: join(directory, 'program.bas'), output, target: 'windows-x64', runtimePack: pack};
    const result = await bundleSDL('END', options);
    assert.equal(digest(await readFile(output)), result.sha256);
    assert.ok(!(await readdir(directory)).some(path => path.startsWith('.crispbasic-output-')));
});

test('native SDL resolves runtime aliases inside the selected pack', {
    skip: process.platform === 'win32' ? 'POSIX symlink fixture' : false
}, async t => {
    const {directory, pack, config, binary} = await fixture(t, 'windows-x64');
    const alias = join(directory, 'selected-pack'), launcher = join(pack, config.launcher);
    await symlink(pack, alias, 'dir');
    await rename(launcher, join(pack, 'internal-launcher'));
    await symlink('internal-launcher', launcher);
    const output = join(directory, 'program.exe');
    const options = {filename: join(directory, 'program.bas'), output, overwrite: true,
        target: 'windows-x64', runtimePack: alias};
    const bundled = await bundleSDL('END', options);
    await assert.rejects(bundleSDL('END', {...options, output: launcher}),
        /Bundle output must differ from source, runtime, and asset inputs/);
    await unlink(launcher);
    const outside = join(directory, 'outside-launcher');
    await writeFile(outside, binary);
    await symlink(outside, launcher);
    await assert.rejects(bundleSDL('END', options), /SDL launcher escapes runtime pack/);
    assert.equal(digest(await readFile(output)), bundled.sha256);
});

test('native SDL rejects an asset over the remaining archive budget before reading it', async t => {
    const {directory, pack} = await fixture(t, 'windows-x64');
    const asset = join(directory, 'input.bin'), output = join(directory, 'program.exe');
    await writeFile(asset, 'data');
    await writeFile(output, 'keep');
    const handle = await open(asset);
    const identity = await handle.stat();
    const prototype = Object.getPrototypeOf(handle);
    await handle.close();
    const stat = prototype.stat;
    t.mock.method(prototype, 'stat', async function () {
        const info = await stat.call(this);
        if (info.ino === identity.ino && info.dev === identity.dev && info.size === identity.size)
            info.size = 512 * 1024 * 1024 - 1;
        return info;
    });
    const options = {filename: join(directory, 'program.bas'), output, overwrite: true,
        target: 'windows-x64', runtimePack: pack};
    await assert.rejects(bundleSDL('END', {...options, assets: [{source: asset, path: 'input.bin'}]}),
        /Full SDL bundle payload exceeds 512 MiB/);
    await assert.rejects(bundleSDL('END', {...options, assets: Array(10000).fill({source: asset, path: 'input.bin'})}),
        /Full SDL archive exceeds 10000 files/);
    assert.equal(await readFile(output, 'utf8'), 'keep');
});


test('desktop pack rejects case-folding resource aliases before writing a package',async t=>{
    const {directory,pack}=await fixture(t,'windows-x64');const asset=join(directory,'asset');await writeFile(asset,'a');
    await assert.rejects(bundleSDL('END',{filename:join(directory,'program.bas'),target:'windows-x64',runtimePack:pack,
        assets:[{source:asset,path:'Data/a.bin'},{source:asset,path:'data/A.BIN'}]}),/Duplicate SDL archive path/);
    for (const paths of [['Data/caf\u00e9', 'data/cafe\u0301/child.bin'], ['data/cafe\u0301/child.bin', 'Data/caf\u00e9']]) {
        await assert.rejects(bundleSDL('END', {filename: join(directory, 'program.bas'), target: 'windows-x64', runtimePack: pack,
            assets: paths.map(path => ({source: asset, path}))}), /Conflicting SDL file and directory paths/);
    }
});
test('native SDL detects conflicting archive paths before opening payload files', async t => {
    const {directory, pack, config, receipt} = await fixture(t, 'windows-x64');
    const output = join(directory, 'program.exe'), missing = join(directory, 'missing.bin');
    await writeFile(output, 'keep');
    const options = {filename: join(directory, 'program.bas'), output, overwrite: true,
        target: 'windows-x64', runtimePack: pack};
    await assert.rejects(bundleSDL('END', {...options, assets: [
        {source: missing, path: 'data/cafe\u0301/child.bin'},
        {source: missing, path: 'Data/caf\u00e9'}
    ]}), /Conflicting SDL file and directory paths/);

    receipt.files.push({...receipt.files[0]});
    await writeFile(join(pack, 'runtime.json'), JSON.stringify(receipt));
    await unlink(join(pack, config.runtime));
    await assert.rejects(bundleSDL('END', options), /Duplicate SDL archive path/);
    assert.equal(await readFile(output, 'utf8'), 'keep');
});
test('native SDL detects output aliases before opening payload files', async t => {
    const {directory, pack, config} = await fixture(t, 'windows-x64');
    const asset = join(directory, 'input.bin');
    await writeFile(asset, 'keep');
    await unlink(join(pack, config.runtime));
    await assert.rejects(bundleSDL('END', {
        filename: join(directory, 'program.bas'), output: asset, overwrite: true,
        target: 'windows-x64', runtimePack: pack, assets: [{source: asset, path: 'input.bin'}]
    }), /Bundle output must differ from source, runtime, and asset inputs/);
    assert.equal(await readFile(asset, 'utf8'), 'keep');
});
test('native SDL rechecks output aliases that appear during packaging', {
    skip: process.platform === 'win32' ? 'POSIX symlink fixture' : false
}, async t => {
    const {directory, pack} = await fixture(t, 'windows-x64');
    const asset = join(directory, 'input.bin'), output = join(directory, 'program.exe');
    const data = Buffer.from('retained input data');
    await writeFile(asset, data);
    const handle = await open(asset);
    const prototype = Object.getPrototypeOf(handle);
    await handle.close();
    const read = prototype.read;
    t.mock.method(prototype, 'read', async function (buffer, offset, length, position) {
        if (buffer.length === data.length && position === 0) await symlink(asset, output);
        return read.call(this, buffer, offset, length, position);
    });
    await assert.rejects(bundleSDL('END', {
        filename: join(directory, 'program.bas'), output, overwrite: true,
        target: 'windows-x64', runtimePack: pack, assets: [{source: asset, path: 'input.bin'}]
    }), /Bundle output must differ from source, runtime, and asset inputs/);
    assert.deepEqual(await readFile(output), data);
    assert.deepEqual(await readFile(asset), data);
    assert.ok(!(await readdir(directory)).some(path => path.startsWith('.crispbasic-output-')));
});

test('macOS enables Objective-C before configuring static SDL dependencies',async()=>{
    const cmake=await readFile(new URL('../sdl/desktop/CMakeLists.txt',import.meta.url),'utf8');
    const enable=/if\(APPLE\)\s+enable_language\(OBJC\)\s+endif\(\)/.exec(cmake);
    assert.ok(enable,'Objective-C must be enabled in the Apple-only parent scope');
    const firstDependency=cmake.indexOf('add_subdirectory(');
    assert.ok(firstDependency>0 && enable.index<firstDependency,
        'Dependency directories must inherit the Objective-C compiler rules');
    assert.equal([...cmake.matchAll(/enable_language\(OBJC\)/g)].length,1);
});
