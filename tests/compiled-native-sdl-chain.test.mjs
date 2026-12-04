// SPDX-License-Identifier: BSD-3-Clause
// P20-C5 through the real native BBCSDL renderer: CHAIN (revision-5
// operation 80), RUN name$, *RUN, SYS "system" and a write through
// PTR(@dir$)/^@dir$, compared with the same program run by the pinned BBCSDL
// interpreter. The chained child is a tokenized program that reports what
// survived CHAIN and ends with QUIT 3.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {compileSource} from '../src/compiler/index.mjs';
import {runCompiledNativeSDL} from '../src/run-compiled-native-sdl.mjs';
import {hostSDLTarget} from '../scripts/sdl-native-targets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const supported = process.platform === 'linux' || process.platform === 'darwin';
const pack = resolve(process.env.CRISP_BASIC_SDL_RUNTIME_PACK || join(root, '.build/sdl/native', hostSDLTarget(), 'runtime'));
const available = supported && existsSync(join(pack, 'runtime.json'));
const required = process.env.CRISPBASIC_REQUIRE_NATIVE_SDL === '1';
const execution = {skip: !available && !required && 'matching full native SDL runtime unavailable', timeout: 240000};
const sanitize = process.env.CRISP_BASIC_SANITIZE === '1' ? ['-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-g'] : [];
const env = {SDL_RENDER_DRIVER: 'software', SDL_AUDIODRIVER: 'dummy',
    ...(process.platform === 'linux' ? {SDL_VIDEODRIVER: process.env.SDL_VIDEODRIVER || 'offscreen'} : {})};

// Tokenized by BBCSDL 6c302988 from:
//   10 F%=OPENOUT "out.txt"
//   20 PRINT #F%, STR$(A%)+" "+STR$(Z%)+" "+STR$~@%+" "+STR$~(HIMEM-PAGE)+" ["+@dir$+"] ["+@cmd$+"] "+STR$(ERR)+" "+REPORT$+" "+STR$(POS)
//   30 CLOSE #F%
//   40 QUIT 3
const child = Buffer.from('120a0046253dae20226f75742e747874220d601400f1202346252c20c3284125292b2220222bc3285a25292b2220222bc37e40252b2220222b'
    + 'c37e28932d90292b22205b222b40646972242b225d205b222b40636d64242b225d20222bc3289f292b2220222bf6242b2220222bc328b1290d09'
    + '1e00d9202346250d0728000620330d00ffff', 'hex');

const source = [
    'PROCtry("CHAIN nosuch")',
    'PROCtry("CHAIN """"""unterminated")',
    'PROCtry("CHAIN "+STRING$(300,"x"))',
    'PROCtry("CHAIN sub")',
    'PROCtry("CHAIN empty")',
    'PROCtry("RUN false")',
    '*RUN echo ran > ran.txt',
    'SYS "system", "echo sys > sys.txt" TO R%',
    'l$+="system "+STR$(R%)+"|"',
    'SYS "system", "exit 3" TO R%',
    'l$+="system "+STR$(R%)+"|"',
    'F%=OPENOUT "log.txt":PRINT #F%,l$:CLOSE #F%',
    '*CD sub',
    'd$="/some/where/":$PTR(@dir$)=d$:!(^@dir$+4)=LEN(d$)',
    'HIMEM = HIMEM + 4 : HIMEM = PAGE + &2000000',
    'A%=5:Z%=-7:@%=&20209',
    'PRINT "abcd";',
    'ON ERROR LOCAL IF FALSE THEN',
    'OSCLI "cd nowhere"',
    'ELSE',
    'RESTORE ERROR',
    'CHAIN "child"',
    'ENDIF',
    'END',
    'DEF PROCtry(c$)',
    'ON ERROR LOCAL l$+=c$+" -> "+STR$(ERR)+" "+REPORT$+"|":ENDPROC',
    'IF LEFT$(c$,5)="CHAIN" THEN CHAIN MID$(c$,7) ELSE OSCLI c$',
    'ENDPROC', ''].join('\n');

async function tree(directory) {
    const entries = [];
    const walk = async (path, prefix) => {
        for (const entry of (await readdir(path, {withFileTypes: true})).sort((a, b) => a.name < b.name ? -1 : 1)) {
            if (entry.isDirectory()) { entries.push(prefix + entry.name + '/'); await walk(join(path, entry.name), prefix + entry.name + '/'); }
            else entries.push(`${prefix}${entry.name} ${(await readFile(join(path, entry.name))).toString('latin1')}`);
        }
    };
    await walk(directory, '');
    return entries;
}

function runReference(program, cwd) {
    return new Promise((resolveRun, reject) => {
        const process_ = spawn(process.execPath, [join(root, 'scripts/run-sdl-native.mjs'), program],
            {cwd, detached: true, env: {...process.env, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
        const err = [];
        process_.stdout.resume();
        process_.stderr.on('data', chunk => err.push(chunk));
        // Kill the whole process group (launcher and interpreter) on timeout.
        const timer = setTimeout(() => { try { process.kill(-process_.pid, 'SIGKILL'); } catch {} }, 120000);
        process_.once('error', reject);
        process_.once('exit', code => { clearTimeout(timer); resolveRun({code, stderr: Buffer.concat(err)}); });
    });
}

async function prepare(directory) {
    await mkdir(join(directory, 'sub'), {recursive: true});
    await writeFile(join(directory, 'sub/child.bbc'), child);
    await writeFile(join(directory, 'empty.bbc'), '');
}

test('CHAIN, RUN name$, *RUN, SYS "system" and @dir$ through native BBCSDL match BBCSDL itself', execution, async t => {
    assert.ok(available, 'CRISPBASIC_REQUIRE_NATIVE_SDL requires a matching full SDL pack');
    const directory = await realpath(await mkdtemp(join(tmpdir(), 'crispbasic-native-sdl-chain-')));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const referenceDir = join(directory, 'reference'), compiledDir = join(directory, 'compiled');
    await prepare(referenceDir); await prepare(compiledDir);
    await writeFile(join(referenceDir, 'ide.bas'), source, 'latin1');
    const reference = await runReference(join(referenceDir, 'ide.bas'), referenceDir);
    assert.equal(reference.code, 3, reference.stderr.toString());

    const executable = join(compiledDir, 'ide');
    await writeFile(join(directory, 'ide.c'), compileSource(source, {allowNativeGraphics: true, allowFileIO: true, filename: 'ide.bas'}).c);
    const build = spawnSync(process.env.CRISP_BASIC_C99_CC || (process.platform === 'darwin' ? 'cc' : 'gcc'),
        ['-std=c99', '-O1', ...sanitize, join(directory, 'ide.c'), '-lm', '-o', executable], {encoding: 'utf8', timeout: 120000});
    assert.ifError(build.error); assert.equal(build.status, 0, build.stderr);
    const result = await runCompiledNativeSDL(executable, {cwd: compiledDir, timeoutMs: 90000, sdl: {runtimePack: pack, env}});
    // The chained program's QUIT status is the run's status.
    assert.equal(result.exitCode, 3, result.stderr.toString());
    assert.deepEqual(result.chained, {exitCode: 3, signal: null});
    assert.equal(result.stdout.toString('latin1'), 'abcd');
    assert.equal(result.requests.filter(record => record.operation === 80).length, 6);

    const referenceTree = (await tree(referenceDir)).filter(entry => !entry.startsWith('ide.bas '));
    const compiledTree = (await tree(compiledDir)).filter(entry => !entry.startsWith('ide ') && !entry.startsWith('ide.dSYM/'));
    // @cmd$ is BBCSDL's argv[1..]: the reference launcher passes the program
    // path, a compiled program has none. Everything else is identical.
    const out = referenceTree.findIndex(entry => entry.startsWith('sub/out.txt '));
    assert.ok(referenceTree[out].includes(` [${join(referenceDir, 'ide.bas')}] `), referenceTree[out]);
    referenceTree[out] = referenceTree[out].replace(` [${join(referenceDir, 'ide.bas')}] `, ' [] ');
    assert.deepEqual(compiledTree, referenceTree);
    assert.equal(referenceTree[out], 'sub/out.txt 5 -7 20209 2000000 [/some/where/] [] 206 Bad directory 4\r');
    const log = referenceTree.find(entry => entry.startsWith('log.txt '));
    assert.match(log, /CHAIN nosuch -> 214 File or path not found\|/);
    assert.match(log, /CHAIN x{300} -> 204 Bad name\|/);
    assert.match(log, /CHAIN empty -> 189 Couldn't open/);
    assert.match(log, /RUN false -> 254 Bad command\|system 0\|system 768\|/);
});
