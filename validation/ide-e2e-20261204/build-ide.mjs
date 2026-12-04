#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Build the unchanged, hash-locked SDLIDE and TouchIDE into native SDL
// applications on the route the IDE audit emits (native, native-bbcsdl,
// --allow-file-io, --allow-native-graphics, INSTALLed libraries linked from
// ide/libraries.lock.json). Decoding the tokenized blobs belongs to this probe,
// as in scripts/audit-ide.mjs. The C toolchain command is the one
// buildCompiledC uses for the native target; it is run directly here so the
// warnings and timing are recorded. Usage:
//   node validation/ide-e2e-20261204/build-ide.mjs OUTPUT_DIR [--upstream CHECKOUT] [--cc CC] [--only NAME]
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {decodeInterpreterSource} from '../../src/detokenize.mjs';
import {compileSource} from '../../src/compiler/index.mjs';
import {loadLockedLibraries} from '../../src/library-lock.mjs';
import {verifyNativeCompiledExecutable} from '../../src/compiler-targets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const {values, positionals} = parseArgs({allowPositionals: true,
    options: {upstream: {type: 'string'}, cc: {type: 'string'}, only: {type: 'string'}}});
if (positionals.length !== 1) throw new Error('Usage: build-ide.mjs OUTPUT_DIR [--upstream CHECKOUT] [--cc CC] [--only NAME]');
const out = resolve(positionals[0]);
mkdirSync(out, {recursive: true});
const checkout = resolve(values.upstream || join(root, '.build/BBCSDL'));
const cc = values.cc || process.env.CC || (process.platform === 'darwin' ? 'cc' : 'gcc');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const lock = JSON.parse(readFileSync(join(root, 'ide/upstream.lock.json'), 'utf8')).bbcSDL;
const libraries = loadLockedLibraries({checkout});
const ccVersion = execFileSync(cc, ['--version'], {encoding: 'utf8'}).split('\n')[0];
const receipt = {commit: lock.commit, cc, ccVersion, platform: process.platform, arch: process.arch, programs: []};
for (const file of lock.files) {
    const name = file.path.split('/').pop().replace(/\.bbc$/, '');
    if (values.only && values.only !== name) continue;
    const bytes = execFileSync('git', ['-C', checkout, 'show', `${lock.commit}:${file.path}`], {maxBuffer: 8 << 20});
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error('IDE blob mismatch: ' + file.path);
    const source = decodeInterpreterSource(bytes, {filename: file.path});
    let started = process.hrtime.bigint();
    const result = compileSource(source, {target: 'native', numericProfile: 'native-bbcsdl', allowFileIO: true,
        allowNativeGraphics: true, filename: file.path, libraries});
    const generateMs = Number(process.hrtime.bigint() - started) / 1e6;
    const cPath = join(out, name + '.c'), exe = join(out, name);
    writeFileSync(cPath, result.c);
    const removeUnused = process.platform === 'darwin' ? '-Wl,-dead_strip' : '-Wl,--gc-sections';
    const args = ['-std=c99', '-Os', '-ffunction-sections', '-fdata-sections', cPath, removeUnused, '-lm', '-o', exe];
    started = process.hrtime.bigint();
    const build = spawnSync(cc, args, {encoding: 'utf8', maxBuffer: 64 << 20});
    const buildMs = Number(process.hrtime.bigint() - started) / 1e6;
    writeFileSync(join(out, name + '.cc.log'), build.stderr || '');
    const warnings = (build.stderr.match(/warning: [^\n]*/g) || []);
    const entry = {path: file.path, sourceSha256: file.sha256, cBytes: Buffer.byteLength(result.c), cSha256: sha256(result.c),
        libraries: (result.metadata.libraries || []).map(l => l.filename), generateMs: Math.round(generateMs),
        command: [cc, ...args.map(a => a.replace(out + '/', ''))].join(' '), buildMs: Math.round(buildMs),
        status: build.status, warningCount: warnings.length,
        warningKinds: Object.entries(warnings.reduce((m, w) => { const k = (w.match(/\[(-W[^\]]+)\]/) || [, 'other'])[1]; m[k] = (m[k] || 0) + 1; return m; }, {}))};
    if (build.status === 0) {
        const binary = readFileSync(exe);
        entry.binaryBytes = binary.length;
        entry.binarySha256 = sha256(binary);
        entry.abi = verifyNativeCompiledExecutable(binary);
    }
    receipt.programs.push(entry);
    console.error(JSON.stringify(entry));
}
writeFileSync(join(out, "build.json"), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify(receipt, null, 2));
