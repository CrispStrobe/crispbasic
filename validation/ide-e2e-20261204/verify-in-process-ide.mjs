#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {promisify} from 'node:util';
import {prepareSource} from '../../src/source.mjs';
import {inProcessDispatchSource} from './in-process-dispatch.mjs';

const [name, app, pack, output] = process.argv.slice(2);
if (!['SDLIDE', 'touchide'].includes(name) || !app || !pack || !output)
    throw new Error('Usage: verify-in-process-ide.mjs SDLIDE|touchide APP_DIR STAGED_RUNTIME NEW_RESULT_DIR');
const scratch = await mkdtemp('/tmp/crispbasic-ide-in-process-'), result = resolve(output);
const directory = join(scratch, 'work'), home = join(scratch, 'home'), temporary = join(scratch, 'tmp');
const execute = promisify(execFile), sdlide = name === 'SDLIDE';
const profile = sdlide && process.env.CRISPBASIC_IDE_PROFILE === '1';
const edit = process.env.CRISPBASIC_IDE_EDIT === '1';
const newFile = !sdlide && process.env.CRISPBASIC_IDE_NEW_FILE === '1';
if (edit && newFile) throw new Error('Choose either the edit or New File scenario');
const source = inProcessDispatchSource();
const anchor = 'CASE op% OF\nWHEN -1,0';
assert.equal(source.split(anchor).length, 2);
const input = sdlide ? `${edit ? `IF probeStage%=0 AND a%(0)=0 THEN
probeSample%+=1
IF probeSample%=1 THEN PROCprobeEvent(&300,&4000004D,0,"")
IF probeSample%=3 THEN PROCprobeEvent(&303,0,0," headless-check")
IF probeSample%=24 THEN PROCprobeEvent(&300,115,&C0,"")
IF probeSample%<38 THEN ENDPROC
ENDIF` : ''}
IF a%(0)=0 AND probeStage%=0 THEN
probeStage%=1
PROCprobeEvent(&401,251,9,"")
ENDPROC
ENDIF
IF a%(0)=4 AND probeStage%=1 THEN
SYS "SDL_GetPerformanceCounter" TO probeStop%%
SYS "SDL_GetPerformanceFrequency" TO probeFrequency%%
probeFile%=OPENOUT("menu-ms.txt")
PRINT #probeFile%,STR$(1000*(probeStop%%-probeStart%%)/probeFrequency%%)
CLOSE#probeFile%
${profile ? 'PROCprobeReport' : ''}
OSCLI "SCREENSAVE menu.bmp"
probeStage%=2
ENDPROC
ENDIF
IF a%(0)=4 AND probeStage%=2 THEN
probeStage%=3
PROCprobeEvent(&300,&40000051,0,"")
ENDPROC
ENDIF
IF a%(0)=4 AND probeStage%=3 THEN
probeStage%=4
PROCprobeEvent(&300,13,0,"")
ENDPROC
ENDIF
IF a%(0)=0 AND probeStage%=4 THEN
probeFile%=OPENIN("chained.bmp")
IF probeFile% CLOSE#probeFile%:probeStage%=5:PROCprobeEvent(&100,0,0,"")
ENDIF` : newFile ? `probeSample%+=1
IF probeStage%=0 OR probeSample%<probeNext% THEN ENDPROC
CASE probeStage% OF
WHEN 1: PROCprobeEvent(&300,&40000051,0,""):probeNext%=probeSample%+2
WHEN 2: PROCprobeEvent(&300,13,0,""):probeNext%=probeSample%+10
WHEN 3: PROCprobeEvent(&303,0,0,"new-check.bbc"):probeNext%=probeSample%+18
WHEN 4: PROCprobeEvent(&300,13,0,""):probeNext%=probeSample%+1
WHEN 5:
probeFile%=OPENIN("new-check.bbc")
IF probeFile% CLOSE#probeFile%:QUIT
ENDPROC
ENDCASE
probeStage%+=1` : edit ? `probeSample%+=1
CASE probeSample% OF
WHEN 1,3,5,7,11,13,67,69,71,73: PROCprobeEvent(&300,&40000051,0,"")
WHEN 9: PROCprobeEvent(&300,9,0,"")
WHEN 15,57,75: PROCprobeEvent(&300,13,0,"")
WHEN 25: PROCprobeEvent(&300,&4000004D,0,"")
WHEN 27: PROCprobeEvent(&303,0,0," headless-check")
WHEN 47: PROCprobeEvent(&300,27,0,"")
ENDCASE` : `probeSample%+=1
IF probeSample%=1 OR probeSample%=3 OR probeSample%=5 OR probeSample%=7 THEN PROCprobeEvent(&300,&40000051,0,"")
IF probeSample%=9 THEN PROCprobeEvent(&300,13,0,"")`;
const driver = `DEF PROCprobeInput
LOCAL probeFile%, probeStop%%, probeFrequency%%
${input}
ENDPROC
DEF PROCprobeEvent(et%,ex%,ey%,et$)
LOCAL eb%, eb%%
eb%%=probeEvent%%
SYS "SDL_memset",eb%%,0,56
!eb%%=et%
CASE et% OF
WHEN &401:
eb%%?16=1:eb%%?17=1:eb%%?18=1
eb%%!20=ex%:eb%%!24=ey%
SYS "SDL_GetPerformanceCounter" TO probeStart%%
WHEN &300:
eb%%?12=1:eb%%!20=ex%
eb%%?24=ey% AND 255:eb%%?25=ey% >>> 8
WHEN &303:
FOR eb%=1 TO LEN(et$):eb%%?(11+eb%)=ASC(MID$(et$,eb%,1)):NEXT
ENDCASE
SYS "SDL_PushEvent",eb%%
ENDPROC
`;
const profiling = `DEF PROCprobeReport
LOCAL file%, operation%
file%=OPENOUT("menu-profile.csv")
FOR operation%=0 TO 80
IF probeCalls%(operation%) THEN PRINT #file%,STR$(operation%)+","+STR$(probeCalls%(operation%))+","+STR$(1000*probeElapsed%%(operation%)/probeFrequency%%)
NEXT
CLOSE#file%
ENDPROC
`;
try {
    await Promise.all([directory, home, temporary].map(path => mkdir(path)));
    for (const file of await readdir(app)) {
        if (file === 'editor.dylib' || /[.](bbc|bmp)$/.test(file))
            await copyFile(join(app, file), join(directory, file));
    }
    const program = join(directory, 'dispatcher.bas');
    let instrumented = source.replace('\nPROCbridge\n', '\nprobeStage%=0:probeSample%=0:DIM probeEvent%% 55\nPROCbridge\n')
        .replace(anchor, 'IF op%=3 AND a%(0)>=0 THEN PROCprobeInput\n' + anchor) + driver;
    if (newFile) {
        instrumented = instrumented.replace('\nPROCbridge\n', '\nprobeNext%=0:probeMouse%=0\nPROCbridge\n').replace(
            'WHEN 5:MOUSE r%(0),r%(1),r%(2):rc%=3', `WHEN 5:
IF probeStage%=0 AND probeSample%>0 THEN probeMouse%+=1
IF probeMouse%=2 AND probeStage%=0 THEN
r%(0)=40:r%(1)=100:r%(2)=1
probeStage%=1:probeNext%=probeSample%+3
ELSE
MOUSE r%(0),r%(1),r%(2)
ENDIF
rc%=3`);
    }
    if (profile) {
        instrumented = instrumented.replace('\nPROCbridge\n',
            '\nDIM probeCalls%(80),probeElapsed%%(80):probeClock%%=SYS("SDL_GetPerformanceCounter")\nPROCbridge\n')
            .replace('n%=FNword(f%)\n', 'n%=FNword(f%)\nIF probeStage%=1 THEN SYS probeClock%% TO probeOperationStart%%\n')
            .replace('ENDCASE\nphase%=2\nPROCrespond', `ENDCASE
IF probeStage%=1 AND op%>=0 AND op%<=80 THEN
SYS probeClock%% TO probeOperationEnd%%
IF probeOperationStart%%>0 THEN probeElapsed%%(op%)+=probeOperationEnd%%-probeOperationStart%%:probeCalls%(op%)+=1
ENDIF
phase%=2
PROCrespond`) + profiling;
        instrumented = instrumented.replace('DIM probeCalls%(80),probeElapsed%%(80):', 'DIM probeCalls%(80),probeElapsed%%(80):probeOperationStart%%=0:');
    }
    await writeFile(program, prepareSource(instrumented, {filename: program}).numberedSource, 'latin1');
    const env = {...process.env, CRISP_BASIC_SOURCE: program, CRISP_BASIC_PROGRAM_PATH: program, CRISP_BASIC_BATCH: '1',
        CRISP_BASIC_CWD: directory, CRISP_BASIC_VDU_STDOUT: '1', CFFIXED_USER_HOME: home, TMPDIR: temporary,
        SDL_VIDEODRIVER: 'dummy', SDL_MAC_BACKGROUND_APP: '1', SDL_RENDER_DRIVER: 'software', SDL_AUDIODRIVER: 'dummy'};
    if (sdlide) env.CRISPBASIC_IN_PROCESS_DOCUMENT = join(directory, 'hello.bbc');
    const exitCode = await execute(join(resolve(pack), 'bbcsdl'), [program, '-hidden'],
        {cwd: directory, env, timeout: 90000, killSignal: 'SIGKILL'}).then(() => 0, error => {
        if (!sdlide && !newFile && error.code === 7) return 7;
        throw new Error('In-process IDE exit: ' + JSON.stringify({
            code: error.code, stderr: error.stderr, vduTail: error.stdout?.slice(-500)
        }));
    });
    const artifact = newFile ? 'new-check.bbc' : 'chained.bmp';
    const hash = createHash('sha256').update(await readFile(join(directory, artifact))).digest('hex');
    assert.equal(hash, newFile ? '900ea39045f81ed632a3447bb90b609d8c6fb22c2f56671723f5ad3445c1dfca' :
        'a549acab8c38cb9edbf3b7ff59e13cf3795a4fc0c0cac38eb286863d2abc11dd');
    if (edit) assert.ok((await readFile(join(directory, 'hello.bbc'))).includes('headless-check'), 'IDE saved the edited remark');
    await mkdir(result);
    const summary = {name, exitCode, ...(newFile ? {starterSha256: hash} : {bmpSha256: hash}), ...(edit ? {savedEdit: true} : {})};
    if (sdlide) {
        summary.menuMs = Number((await readFile(join(directory, 'menu-ms.txt'), 'latin1')).trim());
        assert.ok(summary.menuMs > 0);
        await copyFile(join(directory, 'menu.bmp'), join(result, 'menu.bmp'));
        if (profile) await copyFile(join(directory, 'menu-profile.csv'), join(result, 'menu-profile.csv'));
    }
    await writeFile(join(result, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary));
} finally {
    await rm(scratch, {force: true, recursive: true});
}
