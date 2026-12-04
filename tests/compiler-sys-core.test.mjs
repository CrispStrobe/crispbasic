// SPDX-License-Identifier: BSD-3-Clause
// SYS through the native SDL provider (graphics ABI revision 5, operation 22).
// Compile-time admission and refusals on every route, and the exact request
// sequence of real compiled C programs against an independent fake renderer
// that decodes operation 22 itself. The real renderer is exercised by
// tests/native-sdl-sys.test.mjs and validation/ide-sys-20261204.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CompileError, compileSource} from '../src/compiler/index.mjs';
import {listCompilerTargets} from '../src/compiler-target-catalog.mjs';
import {runCompiledNativeGraphics} from '../src/compiled-native-graphics-host.mjs';
import {graphicsOperation, graphicsOperationRevision, GRAPHICS_OPERATIONS} from '../src/graphics-protocol.mjs';
import {decodeSysRequest, sysCallRefusal, sysProvider, SYS_PROVIDERS} from '../src/compiler/sys-call.mjs';

const native = {target: 'native', allowNativeGraphics: true};
const refusal = (source, options, code, line, column, message) =>
    assert.throws(() => compileSource(source, {filename: 'sys.bas', ...options}), error => {
        assert.ok(error instanceof CompileError, String(error));
        assert.equal(error.code, code, error.message);
        assert.equal(`${error.line}:${error.column}`, `${line}:${column}`, error.message);
        if (message) assert.match(error.message, message);
        return true;
    });

test('operation 22 is revision 5 with a byte payload and two result words', () => {
    assert.equal(GRAPHICS_OPERATIONS.SYS, 22);
    assert.deepEqual(graphicsOperation(22), {argumentsCount: null, resultsCount: 2, argumentType: 'bytes', maxArguments: 65536});
    assert.equal(graphicsOperationRevision(22), 5);
    assert.equal(graphicsOperationRevision(21), 4);
});

test('SYS, SYS() and the renderer handles refuse on every route without the native SDL provider', () => {
    const routes = [...listCompilerTargets().map(target => ({target: target.id})),
        {target: 'native', numericProfile: 'binary64', allowNativeGraphics: true}, {target: 'native'}];
    for (const options of routes) {
        const reason = options.numericProfile === 'binary64' ? /binary64 numbers cannot hold 64-bit native addresses/
            : options.target === 'native' ? /needs the native graphics pipe/
            : /SYS needs the native SDL provider; (compact targets have no native calls|\S+ has no SYS provider)/;
        refusal('x%=1\nSYS "SDL_free", 0\n', options, 'unsupported-sys-call', 2, 1, reason);
        refusal('PRINT SYS("SDL_malloc")\n', options, 'unsupported-sys-call', 1, 7, reason);
        refusal('PRINT @hwnd%\n', options, 'unsupported-system-variable', 1, 7, reason);
        refusal('PRINT @hwo%\n', options, 'unsupported-system-variable', 1, 7, reason);
    }
});

test('the provider table is closed and names each refused function', () => {
    refusal('SYS "SDL_Delay", 10\n', native, 'unsupported-sys-call', 1, 5, /SYS "SDL_Delay" is not in the native SDL provider table/);
    refusal('SYS "system", "ls"\n', native, 'unsupported-sys-call', 1, 5, /SYS "system" is refused: it runs a shell in the renderer process/);
    refusal('PRINT SYS("system")\n', native, 'unsupported-sys-call', 1, 11, /"system" is refused/);
    refusal('PRINT SYS("constructor")\n', native, 'unsupported-sys-call', 1, 11, /not in the native SDL provider table/);
    refusal('SYS "SDL_"+"free", 0\n', native, 'unsupported-sys-call', 1, 5, /computed function name/);
    refusal('n$="SDL_free"\nSYS n$, 0\n', native, 'unsupported-sys-call', 2, 5, /computed function name/);
    refusal('n$="SDL_free"\nPRINT SYS(n$)\n', native, 'unsupported-sys-call', 2, 11, /computed function name/);
    assert.equal(sysProvider('toString'), null);
    for (const [name, entry] of Object.entries(SYS_PROVIDERS))
        assert.ok(['call', 'absent', 'refused'].includes(entry.kind), name);
});

test('arguments that point into the compiled program, wrong kinds and other destinations are refused by name', () => {
    refusal('SYS "SDL_memcpy", ^x%, 0, 4\n', native, 'unsupported-sys-call', 1, 19, /SYS "SDL_memcpy" argument 1 passes an address in the compiled program's memory/);
    refusal('a$="x"\nSYS "SDL_memcpy", 0, PTR(a$), 4\n', native, 'unsupported-sys-call', 2, 22, /argument 2 passes PTR\(\)/);
    refusal('DIM s{a%}\nSYS "SDL_memcpy", s{}+4, 0, 4\n', native, 'unsupported-sys-call', 2, 19, /argument 1 passes the structure s\{\} inside an expression/);
    refusal('SYS "SDL_free", "text"\n', native, 'unsupported-sys-call', 1, 17, /argument 1 is a string where the function takes an integer/);
    refusal('SYS "SDL_memcpy", 1, 2\n', native, 'unsupported-sys-call', 1, 23, /SYS "SDL_memcpy" needs 3 arguments/);
    for (const destination of ['a', 'a#', 'a$', 'a&', 'a%(1)'])
        refusal(`DIM a%(2)\nSYS "SDL_GetPerformanceCounter" TO ${destination}\n`, native, 'unsupported-sys-call', 2, 36,
            /TO needs a scalar integer variable/);
    refusal('f%%=1\nSYS f%%, ^x%\n', native, 'unsupported-sys-call', 2, 10, /SYS by address argument 1 passes an address/);
});

test('SYS compiles only on the native SDL route and declares revision 5', () => {
    const compiled = compileSource('SYS "SDL_SetWindowTitle", @hwnd%, "T", @memhdc%\n', native);
    assert.equal(compiled.metadata.graphicsTransport, 'native-pipe');
    assert.equal(compiled.metadata.sysProvider, 'native-sdl');
    assert.equal(compiled.metadata.graphicsRevision, 5);
    assert.match(compiled.c, /#define CB_HAS_SYS 1/);
    // An absent-class call never compiles its argument text.
    const absent = compileSource('IF x% SYS "GetPaletteEntries", @hpal%, 0, 1, ^savpal% ELSE x%=1\n', native).c;
    assert.doesNotMatch(absent, /= cb_sys_call\(/);
    assert.match(absent, /= cb_sys_resolve\("[^"]+", 17u\);/);
});

// ---------------------------------------------------------------------------
// Execution against an independent fake renderer.

const posix = {skip: process.platform === 'win32' && 'Native graphics pipes require POSIX'};
const cc = process.env.CC || (process.platform === 'darwin' ? 'cc' : 'gcc');
async function build(t, source) {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-sys-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const cPath = path.join(dir, 'program.c'), exe = path.join(dir, 'program');
    await writeFile(cPath, compileSource(source, {filename: 'sys.bas', ...native}).c);
    execFileSync(cc, ['-std=c99', '-pedantic-errors', '-O1', cPath, '-lm', '-o', exe], {stdio: 'pipe'});
    return exe;
}
// Decoding written separately from src/compiler/sys-call.mjs.
function decode(bytes) {
    const b = Buffer.from(bytes);
    if (b[0] === 1) return {resolve: b.subarray(1).toString('latin1')};
    if (b[0] === 3) return {variable: b[1]};
    if (b[0] === 4) {
        assert.equal(b.length, 6);
        return b[1] === 4 ? {set: b.readInt32LE(2)} : {set: b.readInt32LE(2), variable: b[1]};
    }
    assert.equal(b[0], 2);
    const call = {address: b.readBigUInt64LE(1), args: []};
    let at = 10;
    for (let i = 0; i < b[9]; i++) {
        const tag = b[at++];
        if (tag === 1) { call.args.push(b.readBigInt64LE(at)); at += 8; }
        else if (tag === 2) { call.args.push({real: b.readDoubleLE(at)}); at += 8; }
        else { assert.equal(tag, 3); const n = b.readUInt32LE(at); call.args.push(b.subarray(at + 4, at + 4 + n).toString('latin1')); at += 4 + n; }
    }
    assert.equal(at, b.length, 'no trailing bytes');
    return call;
}
const words = value => { const v = BigInt.asUintN(64, BigInt(value)); return [Number(BigInt.asIntN(32, v)), Number(BigInt.asIntN(32, v >> 32n))]; };
function renderer(symbols, functions = {}, variables = {1: 0x123456789n, 2: 0xABCDEF012n, 3: 0x100000000n, 4: -2n}) {
    const trace = [];
    return {trace, provider: {request(operation, args) {
        if (operation !== 22) return operation === 21 ? [] : [0];
        const request = decode(args);
        trace.push(request);
        if (request.resolve !== undefined) return words(symbols[request.resolve] ?? 0);
        if (request.set !== undefined) return [0, 0];
        if (request.variable !== undefined) return words(variables[request.variable]);
        const name = Object.keys(symbols).find(key => symbols[key] === request.address);
        const reply = functions[name]?.(...request.args);
        return reply?.status ? reply : words(reply ?? 0);
    }}};
}
async function run(t, source, fake) {
    const result = await runCompiledNativeGraphics(await build(t, source), {provider: fake.provider, timeoutMs: 10000});
    return {...result, text: result.stdout.toString('latin1').replace(/\r\n/g, '\n'), error: result.stderr.toString('latin1')};
}

test('TouchIDE line 9: SYS() resolves, and only an exported function is called', posix, async t => {
    const line = 'Chromebook% = FALSE\nIF SYS("SDL_IsChromebook") SYS "SDL_IsChromebook" TO Chromebook%\nPRINT Chromebook%\n';
    const missing = renderer({});
    const absent = await run(t, line, missing);
    assert.equal(absent.exitCode, 0, absent.error);
    assert.equal(absent.text, '         0\n');
    assert.deepEqual(missing.trace, [{resolve: 'SDL_IsChromebook'}]);
    const present = renderer({SDL_IsChromebook: 0x10000n}, {SDL_IsChromebook: () => 0x700000001n});
    const called = await run(t, line, present);
    assert.equal(called.text, '         1\n', 'TO a % variable keeps the low 32 bits');
    assert.deepEqual(present.trace, [{resolve: 'SDL_IsChromebook'}, {resolve: 'SDL_IsChromebook'}, {address: 0x10000n, args: []}]);
});

test('a missing function is error 51 before any argument is evaluated; a present absent-class name is refused', posix, async t => {
    const source = 'ON ERROR PRINT ERR;" ";REPORT$ : END\nSYS "SetWindowText", FNside, "x" TO r%\nPRINT "after"\nEND\nDEF FNside : PRINT "side" : =1\n';
    const missing = renderer({});
    const result = await run(t, source, missing);
    assert.equal(result.exitCode, 0, result.error);
    assert.equal(result.text, '        51 No such system call\n');
    assert.deepEqual(missing.trace, [{resolve: 'SetWindowText'}]);
    const untrapped = await run(t, 'SYS "ShowWindow", @hwnd%, 3\n', renderer({}));
    assert.equal(untrapped.exitCode, 1);
    assert.match(untrapped.error, /BASIC line 1: error 51: No such system call/);
    // macOS exports a ShowWindow: the IDE never meant it, so it is not called.
    const present = renderer({ShowWindow: 0x19649E734n});
    const refused = await run(t, source.replace('SetWindowText', 'ShowWindow'), present);
    assert.equal(refused.exitCode, 1);
    assert.equal(refused.text, '');
    assert.match(refused.error, /SYS refused: SYS "ShowWindow" exists in this renderer, but the provider table lists it as a windows name/);
    assert.deepEqual(present.trace, [{resolve: 'ShowWindow'}]);
});

test('arguments are encoded exactly, left to right, and TO stores 32 or 64 bits', posix, async t => {
    const fake = renderer({SDL_memcpy: 0x1000020000n, SDL_SetWindowTitle: 0x1000030000n},
        {SDL_memcpy: () => 0x180000001n, SDL_SetWindowTitle: () => -2n});
    const result = await run(t, [
        'SYS "SDL_memcpy", FNa(&7FFFFFFF+1), "a"+CHR$0+"b"+CHR$255, FNa(-1) TO r%',
        'PRINT r%',
        'SYS "SDL_memcpy", 0, "", 0 TO r%%',
        'PRINT r%% = 6442450945',
        'SYS "SDL_SetWindowTitle", @hwnd%, "T", @memhdc% TO w%%',
        'PRINT w%%',
        'END', 'DEF FNa(n) : PRINT "a";n : =n'].join('\n') + '\n', fake);
    assert.equal(result.exitCode, 0, result.error);
    assert.equal(result.text, 'a2.14748365E9\na-1\n-2.14748365E9\n        -1\n        -2\n');
    assert.match(compileSource('SYS "SDL_malloc", 1 TO r%\n', native).c, /cb_sys_int\(/);
    assert.deepEqual(fake.trace, [
        {resolve: 'SDL_memcpy'}, {address: 0x1000020000n, args: [2147483648n, 'a\0b\xff', -1n]},
        {resolve: 'SDL_memcpy'}, {address: 0x1000020000n, args: [0n, '', 0n]},
        {resolve: 'SDL_SetWindowTitle'}, {variable: 1}, {variable: 2},
        {address: 0x1000030000n, args: [0x123456789n, 'T', 0xABCDEF012n]}]);
});

test('calls by address check the address (error 8) and argument counts (error 31) as bbexec.c does', posix, async t => {
    const fake = renderer({SDL_malloc: 0x20000n}, {SDL_malloc: size => 0x5000000000n + size});
    const result = await run(t, [
        'f%%=SYS("SDL_malloc") : SYS f%%, 16 TO p%% : PRINT p%% = 343597383696',
        'FOR n%=1 TO 4 : PROCcase(n%) : NEXT',
        'END',
        'DEF PROCcase(n%)',
        'ON ERROR LOCAL PRINT "E";ERR;" ";REPORT$ : ENDPROC',
        'IF n%=1 SYS 0',
        'IF n%=2 SYS &FFFF',
        // The 17th integer argument is evaluated, then refused; a ninth real
        // argument is refused before the next one.
        'IF n%=3 SYS f%%,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,FNx,FNx',
        'IF n%=4 SYS f%%,0.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5,8.5,FNx',
        'ENDPROC',
        'END', 'DEF FNx : PRINT "x" : =1'].join('\n') + '\n', fake);
    assert.equal(result.exitCode, 0, result.error);
    assert.equal(result.text, '        -1\nE8 Address out of range\nE8 Address out of range\nx\nE31 Incorrect arguments\nE31 Incorrect arguments\n');
    assert.deepEqual(fake.trace.slice(0, 2), [{resolve: 'SDL_malloc'}, {address: 0x20000n, args: [16n]}]);
});

test('real arguments travel as binary64 for the renderer to refuse; Escape and errors propagate', posix, async t => {
    const fake = renderer({SDL_free: 0x30000n}, {SDL_free: () => ({status: 17})});
    const result = await run(t, 'ON ERROR PRINT "E";ERR;" ";REPORT$ : END\nSYS "SDL_free", 2.5\n', fake);
    assert.equal(result.text, 'E17 Escape\n');
    assert.deepEqual(fake.trace[1], {address: 0x30000n, args: [{real: 2.5}]});
});

test('the four renderer handles read 64-bit values; only @hwo% may be assigned', posix, async t => {
    const fake = renderer({});
    const result = await run(t, 'PRINT @hpal% = 4294967296;" ";@hwo%;" ";@hwnd% = 4886718345\n', fake);
    assert.equal(result.text, '        -1 -2 -1\n');
    assert.deepEqual(fake.trace, [{variable: 3}, {variable: 4}, {variable: 1}]);
    refusal('@hwnd% = 0\n', native, 'unsupported-system-variable', 1, 1, /assignment to system variable @hwnd%/);
    refusal('@hwo% = 0\n', {target: 'native'}, 'unsupported-system-variable', 1, 1, /needs the native graphics pipe/);
    const set = renderer({});
    const assigned = await run(t, 'ON ERROR PRINT "E";ERR : END\n@hwo% = 0\n@hwo% = -7\n@hwo% = 2147483648\n', set);
    assert.equal(assigned.text, 'E20\n', 'the 32-bit assignment check precedes the request');
    assert.deepEqual(set.trace, [{set: 0}, {set: -7}]);
});

test('the display origin, zoom and pan are 32-bit renderer variables (TouchIDE 37, 70-72, 354)', posix, async t => {
    const fake = renderer({}, {}, {5: 3n, 6: -4n, 7: 0x8000n, 8: 0n, 9: 1n});
    const result = await run(t, 'ON ERROR PRINT "E";ERR : END\n@ox% = 0 : @oy% = 1.9 : @zoom% = &8000 : @panx% = -1 : @pany% = 2\n' +
        'PRINT @ox%;@oy%;@zoom%;@panx%;@pany%\n@pany% = -2147483649\n', fake);
    assert.equal(result.text, '         3-43276801\nE20\n');
    assert.deepEqual(fake.trace, [{set: 0, variable: 5}, {set: 1, variable: 6}, {set: 0x8000, variable: 7}, {set: -1, variable: 8},
        {set: 2, variable: 9}, {variable: 5}, {variable: 6}, {variable: 7}, {variable: 8}, {variable: 9}]);
    refusal('@ox% = 0\n', {target: 'native'}, 'unsupported-system-variable', 1, 1, /needs the native graphics pipe/);
    refusal('@ox% += 1\n', native, 'unsupported-system-variable', 1, 1, /assignment to system variable @ox%/);
});

test('a string argument beyond the renderer limit is refused, not truncated', posix, async t => {
    const fake = renderer({SDL_SetHint: 0x40000n});
    const result = await run(t, 'a$=STRING$(65535,"x")\nON ERROR PRINT "trapped" : END\nSYS "SDL_SetHint", a$, "v"\n', fake);
    assert.equal(result.exitCode, 1);
    assert.match(result.error, /SYS refused: SYS string arguments exceed the renderer request limit/);
    assert.deepEqual(fake.trace, [{resolve: 'SDL_SetHint'}]);
});

test('the renderer-side decoder and call policy', () => {
    const call = Buffer.from('02' + '0000010000000000' + '04' + '01' + 'ffffffffffffffff' + '03' + '03000000' + '610062' +
        '02' + '000000000000f83f' + '03' + '00000000', 'hex');
    const decoded = decodeSysRequest(new Uint8Array(call));
    assert.equal(decoded.address, 0x10000n);
    assert.deepEqual(decoded.args.map(arg => arg.kind), ['int', 'string', 'real', 'string']);
    assert.equal(decoded.args[0].value, -1n);
    assert.deepEqual([...decoded.args[1].value], [0x61, 0, 0x62]);
    assert.equal(decoded.args[2].value, 1.5);
    assert.deepEqual(decodeSysRequest(new Uint8Array([1, 0x41])), {sub: 1, name: 'A'});
    assert.deepEqual(decodeSysRequest(new Uint8Array([3, 2])), {sub: 3, variable: 2});
    for (const bad of [[], [1], [1, 0x41, 0], [3, 10], [3, 0], [4, 3, 0, 0, 0, 0], [4, 10, 0, 0, 0, 0], [2, 0], [4], [...call, 0], [...call.subarray(0, -1)]])
        assert.throws(() => decodeSysRequest(new Uint8Array(bad)), TypeError, JSON.stringify(bad));
    const memcpy = sysProvider('SDL_memcpy'), title = sysProvider('SDL_SetWindowTitle');
    const int = value => ({kind: 'int', value}), string = text => ({kind: 'string', value: Buffer.from(text, 'latin1')});
    assert.equal(sysCallRefusal('SDL_memcpy', memcpy, [int(1n), string('abc'), int(3n)]), null);
    assert.equal(sysCallRefusal('SDL_memcpy', memcpy, [int(1n), int(2n), int(3n), int(4n)]), null);
    assert.match(sysCallRefusal('SDL_memcpy', memcpy, [int(1n), string('ab\0'), int(3n)]), /ends with NUL/);
    assert.match(sysCallRefusal('SDL_memcpy', memcpy, [int(1n), int(2n)]), /needs 3 arguments/);
    assert.match(sysCallRefusal('SDL_memcpy', memcpy, [string('x'), int(2n), int(3n)]), /argument 1 is a string/);
    assert.match(sysCallRefusal('SDL_memcpy', memcpy, [int(1n), int(2n), {kind: 'real', value: 3}]), /floating-point/);
    // A C string reader stops at the first NUL either way.
    assert.equal(sysCallRefusal('SDL_SetWindowTitle', title, [int(1n), string('T\0'), int(2n)]), null);
});
