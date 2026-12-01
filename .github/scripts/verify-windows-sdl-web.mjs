#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Qualify an actual Windows build of the full graphical WebAssembly host.
// Rendering is covered independently by the three-engine Linux SDL job.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {release} from 'node:os';
import {join, resolve} from 'node:path';

assert.equal(process.platform, 'win32', 'requires an actual Windows host');
assert.equal(process.arch, 'x64', 'this job qualifies the Windows x64 SDK');
assert.match(process.env.EMCC || '', /[\\/]emcc\.bat$/i,
    'use the normal Windows Emscripten batch entry point as the SDK locator');
const directory = resolve(process.env.CRISP_BASIC_SDL_WEB_OUTPUT || '.build/sdl-web');
assert.match(directory, /windows-sdl evidence & bytes$/,
    'exercise output paths containing spaces and a shell metacharacter');
const digest = value => createHash('sha256').update(value).digest('hex');
const receiptBytes = await readFile(join(directory, 'build.json'));
const receipt = JSON.parse(receiptBytes);
assert.equal(receipt.format, 'crispbasic-sdl-web-runtime');
assert.equal(receipt.backend, 'bbcsdl-sdl-wasm');
assert.match(receipt.compiler, / 3\.1\.64 /);
assert.equal(receipt.capabilities.sharedMemory, true);
assert.equal(receipt.capabilities.graphics, true);
assert.equal(receipt.capabilities.sound, true);
assert.equal(receipt.capabilities.requiresCrossOriginIsolation, true);
for (const name of ['emcc', 'embuilder', 'em-config']) {
    const command = receipt.toolCommands[name];
    assert.ok(command && typeof command.executable === 'string');
    assert.match(command.executable, /[\\/](?:python(?:3(?:\.\d+)?)?|py)\.exe$/i,
        name + ' must execute native Python without cmd.exe or PowerShell');
    const entry = command.args.find(arg => arg.endsWith('\\' + name + '.py') || arg.endsWith('/' + name + '.py'));
    assert.ok(entry, name + ' records its Python entry point');
    assert.match(entry, /emsdk tools[\\/]upstream[\\/]emscripten[\\/]/,
        name + ' uses the same pinned SDK in the directory containing spaces');
    assert.ok(receipt.toolInputs.some(input => input.path === command.executable));
    assert.ok(receipt.toolInputs.some(input => input.path === entry));
}
assert.deepEqual(receipt.compilerCommand, receipt.toolCommands.emcc);
for (const input of receipt.toolInputs) {
    assert.equal(digest(await readFile(input.path)), input.sha256, 'unchanged tool entry point ' + input.path);
}
for (const name of ['scripts/build-sdl-web.mjs', 'src/toolchain-command.mjs',
    'wasm/toolchain.lock.json', 'sdl/patch-web.mjs', 'sdl/web-host.c']) {
    assert.ok(receipt.localSourceInputs.some(input => input.path === name), 'freshness input ' + name);
}
for (const input of receipt.localSourceInputs) {
    assert.equal(digest(await readFile(input.path)), input.sha256, 'unchanged local input ' + input.path);
}
for (const file of receipt.files) {
    const bytes = await readFile(join(directory, file.path));
    assert.equal(bytes.length, file.bytes, 'artifact size ' + file.path);
    assert.equal(digest(bytes), file.sha256, 'artifact SHA-256 ' + file.path);
}
for (const name of ['CrispBASIC', 'BBCSDL', 'SDL2', 'SDL2_ttf', 'SDL2_net', 'FreeType', 'HarfBuzz', 'zlib']) {
    const notice = receipt.notices.find(item => item.name === name);
    assert.ok(notice && receipt.files.some(file => file.path === notice.path), 'retained notice ' + name);
}
const javascript = await readFile(join(directory, receipt.module));
const wasm = await readFile(join(directory, receipt.wasm));
assert.ok(javascript.includes('createCrispBasicSDL'));
assert.ok(javascript.includes('mainScriptUrlOrBlob'));
const module = await WebAssembly.compile(wasm);
const imports = WebAssembly.Module.imports(module);
assert.ok(imports.some(value => value.kind === 'memory'), 'the full SDL WASM host imports shared memory');
const result = {
    schemaVersion: 1, status: 'build-only', platform: process.platform, architecture: process.arch,
    node: process.version, operatingSystem: release(), requestedCompiler: process.env.EMCC,
    directory, receiptSha256: digest(receiptBytes), toolCommands: receipt.toolCommands,
    toolInputs: receipt.toolInputs, localSourceInputs: receipt.localSourceInputs,
    moduleSha256: digest(javascript), wasmSha256: digest(wasm), wasmValidated: true,
    files: receipt.files, notices: receipt.notices,
    browserExecution: 'qualified separately by the Linux Chromium, Firefox and WebKit SDL jobs'
};
await writeFile('.build/windows-sdl-web-qualification.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({status: result.status, wasmBytes: wasm.length, files: receipt.files.length,
    tools: Object.keys(receipt.toolCommands), wasmSha256: result.wasmSha256}));
