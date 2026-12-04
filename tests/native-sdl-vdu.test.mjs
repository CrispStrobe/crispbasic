// SPDX-License-Identifier: BSD-3-Clause
// W1b in the real native BBCSDL renderer: VDU structures, renderer memory
// (revision 5, operations 50-53), SYS structure arguments and struct views
// over SDL_malloc blocks. Expected outputs are the pinned reference's
// (scripts/run-sdl-native.mjs with CRISP_BASIC_VDU_STDOUT=1, BBCSDL
// 6c302988) for the same programs; reads follow a POS sync because the
// reference's own unsynchronised VDU reads can be stale.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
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
const required = process.env.CRISPBASIC_REQUIRE_NATIVE_SDL === '1';
const sdlAvailable = supported && existsSync(join(pack, 'runtime.json'));
const sdlExecution = {skip: !sdlAvailable && !required && 'matching full native SDL runtime unavailable', timeout: 180000};
const env = {SDL_RENDER_DRIVER: 'software', SDL_AUDIODRIVER: 'dummy',
    ...(process.platform === 'linux' ? {SDL_VIDEODRIVER: process.env.SDL_VIDEODRIVER || 'offscreen'} : {})};

async function compileNative(t, source) {
    const directory = await mkdtemp(join(tmpdir(), 'crispbasic-native-sdl-vdu-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const cPath = join(directory, 'program.c'), executable = join(directory, 'program');
    await writeFile(cPath, compileSource(source, {allowNativeGraphics: true, filename: 'vdu.bas'}).c);
    const build = spawnSync(process.env.CRISP_BASIC_C99_CC || (process.platform === 'darwin' ? 'cc' : 'gcc'),
        ['-std=c99', '-O1', cPath, '-lm', '-o', executable], {encoding: 'utf8', timeout: 60000});
    assert.equal(build.status, 0, build.stderr);
    return executable;
}
const runNative = executable => runCompiledNativeSDL(executable, {timeoutMs: 60000, sdl: {runtimePack: pack, env}});
const crlf = text => text.replace(/\n/g, '\r\n');

test('VDU structures, the palette and SYS structure arguments match the reference', sdlExecution, async t => {
    assert.ok(sdlAvailable, 'CRISPBASIC_REQUIRE_NATIVE_SDL requires a matching full SDL pack');
    const result = await runNative(await compileNative(t, [
        'MODE 8', 'IF POS REM sync', 'DIM pal{a%(15)}, edit{x%,y&,z#,w%%,q%(2)}', 'PRINT DIM(edit{}), DIM(pal{})',
        'SYS "SDL_memcpy", pal{}, @hpal%, 64', 'PRINT ~pal.a%(0) AND &FFFFFF, ~pal.a%(15) AND &FFFFFF',
        'pal.a%(1) = &FF112233', 'SYS "SDL_memcpy", @hpal%, pal{}, 64', 'PRINT ~@hpal%!4',
        'VDU 24,100;100;500;400;', 'IF POS REM sync', 'PROCr', 'PRINT ^@vdu.l.x% - @vdu%, ^@vdu.hr% - @vdu%, ^@char.y% - @vdu%', 'END',
        'DEF PROCr',
        'IF @vdu.hr% THEN LOCAL rc{} : DIM rc{0%(3)} : SYS "SDL_memcpy", rc{}, @vdu.hr%, 16 : PRINT rc.0%(2), rc.0%(3)',
        'ENDPROC'].join('\n') + '\n'));
    assert.equal(result.exitCode, 0, result.stderr.toString());
    assert.equal(result.stdout.toString('latin1'), '\x16\x08' + crlf('        33        64\n         0    FFFFFF\n  FF112233\n') +
        '\x18d\x00d\x00\xf4\x01\x90\x01' + crlf('       201       151\n         8        -8       220\n'));
    const operations = new Set(result.requests.map(request => request.operation));
    for (const operation of [22, 50, 51, 52]) assert.ok(operations.has(operation), `operation ${operation}`);
});

test('struct views over SDL_malloc blocks follow the reference (SDLIDE compare)', sdlExecution, async t => {
    assert.ok(sdlAvailable, 'CRISPBASIC_REQUIRE_NATIVE_SDL requires a matching full SDL pack');
    const result = await runNative(await compileNative(t, [
        'MODE 8', 'DIM edit{link%%, line1%, line2%, op&}, a{} = edit{}, b{} = edit{}', 'start%% = 0',
        'FOR i% = 1 TO 4', 'SYS "SDL_malloc", DIM(edit{}) TO new%%', 'PROC_setptr(a{}, new%%)',
        'a.link%% = start%% : a.line1% = i% : a.line2% = i% * 100 : a.op& = 64 + i%', 'start%% = new%%', 'NEXT',
        'PROC_setptr(a{}, start%%) : PROC_setptr(b{}, 0)',
        'WHILE a{} : n%% = a.link%% : a.link%% = b{} : PROC_setptr(b{}, a{}) : PROC_setptr(a{}, n%%) : ENDWHILE',
        'WHILE b{}', 'PRINT b.line1%, b.line2%, CHR$(b.op&), ?(b{}+16) = b.op&', 'link%% = b{}',
        'PROC_setptr(b{}, b.link%%)', 'SYS "SDL_free", link%%', 'ENDWHILE', 'END',
        'DEF PROC_setptr(RETURN d{},p%%) : PTR(d{}) = p%% : ENDPROC'].join('\n') + '\n'));
    assert.equal(result.exitCode, 0, result.stderr.toString());
    assert.equal(result.stdout.toString('latin1'), '\x16\x08' + crlf([1, 2, 3, 4].map(i =>
        `${String(i).padStart(10)}${String(i * 100).padStart(10)}${String.fromCharCode(64 + i)}${'-1'.padStart(19)}\n`).join('')));
});

test('renderer memory outside the reported and allocated regions is refused', sdlExecution, async t => {
    assert.ok(sdlAvailable, 'CRISPBASIC_REQUIRE_NATIVE_SDL requires a matching full SDL pack');
    for (const [source, pattern] of [
        ['SYS "SDL_malloc", 17 TO m%%\nPRINT ?(m%%+17)\n', /renderer memory &[0-9A-F]+ \(1 byte\) is outside every region/],
        ['SYS "SDL_malloc", 8 TO m%%\nSYS "SDL_free", m%%\nPRINT !m%%\n', /outside every region/],
        ['PRINT @vdu%!256\n', /outside every region/]]) {
        const result = await runNative(await compileNative(t, source)).then(() => null, error => error);
        assert.ok(result, source);
        assert.match(result.message, pattern, source);
    }
});
