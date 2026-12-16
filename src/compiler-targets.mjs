// SPDX-License-Identifier: BSD-3-Clause
// Invoke real C toolchains. A successful build is never a simulation result.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {access, copyFile, mkdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {endianness} from 'node:os';
import {publishArtifact, publishArtifactSet} from './artifact-output.mjs';
import {compilerWorkspace, isWithinCompilerTree, sameFile} from './compiler-output-paths.mjs';
import {verifyElfNativeExecutable, verifyMachONativeExecutable, verifyPeNativeExecutable} from './compiler-native-artifacts.mjs';
import {resolveExtendedCompilerTarget, buildExtendedCompiledC} from './compiler-extended-targets.mjs';
import {SDK_COMPILER_TARGETS, buildSdkC} from './compiler-sdk-targets.mjs';
import {FREESTANDING_COMPILER_TARGETS, buildFreestandingC} from './compiler-freestanding-targets.mjs';
import {COMPACT_COMPILER_TARGETS} from './compiler/compact-platforms.mjs';
import {buildCompactC} from './compiler-compact-targets.mjs';

import {listCompilerTargets as listCatalogTargets, resolveCompilerTarget as resolveCatalogTarget} from './compiler-target-catalog.mjs';

// Native builds preserve their host's executable extension. Browser callers
// select a build host explicitly through the shared, host-neutral catalog.
export function listCompilerTargets() { return listCatalogTargets({platform: process.platform}); }
export function resolveCompilerTarget(name = 'native') { return resolveCatalogTarget(name, {platform: process.platform}); }

export class CompilerBuildError extends Error {
    constructor(code, message, details = {}) {
        super(message);
        this.name = 'CompilerBuildError';
        this.code = code;
        Object.assign(this, details);
    }
}

/** A native Windows compiler must produce the actual host PE architecture.
 * This rejects a wrong toolchain before publishing a misleading artifact;
 * successful execution remains a separate qualification step. */
export function verifyWindowsCompiledExecutable(bytes, architecture = process.arch) {
    try { return verifyPeNativeExecutable(Buffer.from(bytes), architecture); }
    catch (error) { throw new CompilerBuildError('invalid-artifact', error.message); }
}

/** Check the real host image before it can replace an existing application. */
export function verifyNativeCompiledExecutable(bytes, {platform = process.platform,
    architecture = process.arch, byteOrder = endianness()} = {}) {
    try {
        if (platform === 'win32') return verifyWindowsCompiledExecutable(bytes, architecture);
        if (platform === 'linux') return verifyElfNativeExecutable(bytes, architecture, byteOrder);
        if (platform === 'darwin') return verifyMachONativeExecutable(bytes, architecture);
        throw new Error('Native executable validation is unavailable for ' + platform);
    } catch (error) {
        if (error instanceof CompilerBuildError) throw error;
        throw new CompilerBuildError('invalid-artifact', error.message);
    }
}

async function runTool(executable, args, {cwd, timeoutMs, signal}, commands) {
    if (typeof executable !== 'string' || !executable.length || executable.includes('\0')) {
        throw new TypeError('Compiler executable must be a nonempty executable name or path');
    }
    const command = {executable, args: [...args]};
    commands.push(command);
    return new Promise((resolve, reject) => {
        let child;
        try { child = spawn(executable, args, {cwd, stdio: ['ignore', 'pipe', 'pipe'], signal, shell: false}); }
        catch (error) { reject(new CompilerBuildError('toolchain-unavailable', `${executable}: ${error.message}`, {command})); return; }
        let stdout = '', stderr = '', length = 0, done = false;
        const finish = (error, result) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            error ? reject(error) : resolve(result);
        };
        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            finish(new CompilerBuildError('build-timeout', `${executable} exceeded ${timeoutMs} ms`, {command, stdout, stderr}));
        }, timeoutMs);
        const collect = stream => chunk => {
            length += chunk.length;
            if (length > 1024 * 1024) {
                child.kill('SIGKILL');
                finish(new CompilerBuildError('build-output-limit', 'C toolchain output exceeded 1 MiB', {command}));
                return;
            }
            if (stream === 'stdout') stdout += chunk; else stderr += chunk;
        };
        child.stdout.on('data', collect('stdout'));
        child.stderr.on('data', collect('stderr'));
        child.once('error', error => finish(new CompilerBuildError(
            error.name === 'AbortError' ? 'build-cancelled' : 'toolchain-unavailable',
            `${executable}: ${error.message}`, {command, stdout, stderr})));
        child.once('close', (code, killedBy) => {
            if (code !== 0) finish(new CompilerBuildError('build-failed',
                `${executable} failed (${killedBy || code})${stderr ? `\n${stderr.trim()}` : ''}`, {command, stdout, stderr, exitCode: code}));
            else finish(null, {stdout, stderr});
        });
    });
}

function resolveExecutable(executable) {
    return executable && /[\\/]/.test(executable) ? path.resolve(executable) : executable;
}

function compilerProduct(from, destination, format, inspect) {
    return {
        destination,
        async writeArtifact(artifact) {
            await copyFile(from, artifact);
            const bytes = await readFile(artifact);
            return {path: destination, format, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
                ...(inspect ? {abi: inspect(bytes)} : {})};
        }
    };
}

function picoProject() {
    return `cmake_minimum_required(VERSION 3.13)
include("$ENV{PICO_SDK_PATH}/external/pico_sdk_import.cmake")
set(PICO_BOARD pico CACHE STRING "CrispBASIC board")
project(crispbasic_program C CXX ASM)
# The generated language/runtime is C99. Pico SDK 2.x headers require C11.
set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
pico_sdk_init()
add_executable(crispbasic_program program.c)
target_compile_options(crispbasic_program PRIVATE -Os -ffunction-sections -fdata-sections)
target_link_libraries(crispbasic_program pico_stdlib hardware_gpio m)
# The SDK's compact printf does not preserve C99 %g formatting semantics.
pico_set_printf_implementation(crispbasic_program compiler)
# The ROM-oriented fast double implementation flushes IEEE subnormals.
pico_set_double_implementation(crispbasic_program compiler)
pico_enable_stdio_uart(crispbasic_program 1)
pico_enable_stdio_usb(crispbasic_program 0)
pico_add_extra_outputs(crispbasic_program)
`;
}

function companionOutput(output, extension) {
    const parsed = path.parse(output);
    return path.join(parsed.dir, `${parsed.name}${extension}`);
}

function artifactPaths(target, destination) {
    if (target === 'pico' && !destination.endsWith('.uf2')) throw new TypeError('Pico output must use the .uf2 extension');
    if (target === 'arduino-uno' && !destination.endsWith('.hex')) throw new TypeError('Arduino Uno output must use the .hex extension');
    const record = resolveCompilerTarget(target);
    // Native callers may choose an explicit filename; the CLI's default is
    // .exe on Windows. Firmware and non-host formats retain required suffixes.
    if (target !== 'native' && record.extension && !destination.endsWith(record.extension)) throw new TypeError(`${target} output must use the ${record.extension} extension`);
    if (record.artifactExtensions) return [destination, ...record.artifactExtensions.map(extension => companionOutput(destination, extension))];
    if (record.format === 'wasm') return [destination];
    return [destination, ...(target === 'native' || record.format === 'elf' || record.format === 'executable' ? [] : [companionOutput(destination, '.elf')]),
        ...(target === 'pico' ? [companionOutput(destination, '.bin')] : [])];
}

const picoProducts = ['uf2', 'elf', 'bin'];
function toolchainScratchFiles(target) {
    if (target === 'native') return process.platform === 'win32' ? ['program', 'program.exe'] : ['program'];
    if (target === 'arduino-uno') return ['program.elf', 'program.hex'];
    if (target === 'pico') return ['CMakeLists.txt',
        ...picoProducts.map(suffix => path.join('build', `crispbasic_program.${suffix}`))];
    return ['program.elf'];
}

/** Check every planned write before emitting C or invoking a toolchain.
 * generatedCPath identifies the CLI's generated output; without it the source
 * is already C and may itself be the build directory's program.c input.
 */
export async function validateCompilerOutputPaths({sourcePath, generatedCPath, target: targetName = 'native',
    output, buildDirectory, emitCOnly = false, emitProject = false, additionalInputs = []}) {
    const target = resolveCompilerTarget(targetName).id;
    const source = path.resolve(sourcePath);
    const generated = generatedCPath ? path.resolve(generatedCPath) : null;
    const artifacts = emitCOnly ? [] : artifactPaths(target, path.resolve(output));
    if (emitProject && artifacts.length && SDK_COMPILER_TARGETS.some(entry => entry.id === target))
        artifacts.length = 1;
    const writes = generated ? [generated, ...artifacts] : [...artifacts];
    let buildInput;
    const scratch = [];
    const inputs = additionalInputs.map(filename => path.resolve(filename));
    // Original and freestanding builders use fixed names in the supplied work
    // directory. The newer AVR/WASM, compact and SDK builders create their own
    // unique subdirectory, so files in the parent are not planned writes.
    const fixedWorkDirectory = ['native', 'pico', 'arduino-uno'].includes(target) ||
        FREESTANDING_COMPILER_TARGETS.some(entry => entry.id === target);
    if (!emitCOnly && buildDirectory && fixedWorkDirectory) {
        const work = path.resolve(buildDirectory);
        buildInput = path.join(work, 'program.c');
        if (generated || !await sameFile(source, buildInput)) writes.push(buildInput);
        scratch.push(...toolchainScratchFiles(target).map(filename => path.join(work, filename)));
        writes.push(...scratch);
        if (target === 'pico') {
            const build = path.join(work, 'build');
            for (const input of [source, ...inputs]) {
                if (await isWithinCompilerTree(input, build))
                    throw new TypeError('Compiler build directory must not replace the source file or another compiler input');
            }
            if (generated && await isWithinCompilerTree(generated, build))
                throw new TypeError('Generated C must not overlap the compiler scratch directory');
        }
    }
    for (const destination of writes) {
        if (await sameFile(source, destination)) {
            throw new TypeError(`Compiler output must not replace the source file: ${destination}`);
        }
        for (const input of inputs) {
            if (await sameFile(input, destination))
                throw new TypeError(`Compiler output must not replace a compiler input: ${input}`);
        }
    }
    const published = [];
    for (const artifact of artifacts) {
        for (const other of [generated, buildInput, ...published]) {
            if (other && await sameFile(artifact, other))
                throw new TypeError(`Compiler output paths must be distinct: ${artifact} and ${other}`);
        }
        published.push(artifact);
    }
    if (generated) {
        for (const file of scratch) {
            if (await sameFile(generated, file))
                throw new TypeError(`Generated C must not overlap a compiler scratch file: ${file}`);
        }
    }
}

/** Build an already generated C99 or compact C89 file through a real toolchain.
 * This API never flashes hardware or labels host execution as an MCU emulator.
 * output uses the selected target's executable/firmware format. Target metadata
 * lists the companion artifacts retained for loading, debugging and emulation.
 */
export async function buildCompiledC({sourcePath, target: targetName = 'native', output,
    cc, picoSdkPath = process.env.PICO_SDK_PATH, buildDirectory, timeoutMs = 120000,
    signal, additionalInputs, objcopy = 'avr-objcopy', size = 'avr-size', cmake = 'cmake', ...extraOptions} = {}) {
    const target = resolveCompilerTarget(targetName);
    if (extraOptions.ackEmPackage !== undefined && !['em44', 'em22'].includes(target.id))
        throw new TypeError('ackEmPackage requires the em44 or em22 target');
    if (COMPACT_COMPILER_TARGETS.some(entry => entry.id === target.id)) return buildCompactC({sourcePath, target: target.id, output,
        cc, buildDirectory, timeoutMs, signal, additionalInputs, ...extraOptions});
    if (SDK_COMPILER_TARGETS.some(entry => entry.id === target.id)) return buildSdkC({sourcePath, target: target.id, output,
        timeoutMs, signal, additionalInputs, ...extraOptions});
    if (FREESTANDING_COMPILER_TARGETS.some(entry => entry.id === target.id)) return buildFreestandingC({sourcePath, target: target.id, output,
        cc, buildDirectory, timeoutMs, signal, additionalInputs, ...extraOptions});
    if (resolveExtendedCompilerTarget(target.id)) return buildExtendedCompiledC({sourcePath, target: target.id, output,
        cc, buildDirectory, timeoutMs, signal, additionalInputs, objcopy, size, ...extraOptions}, {CompilerBuildError});
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000) {
        throw new TypeError('Build timeout must be an integer from 1 to 3600000 ms');
    }
    if (typeof sourcePath !== 'string' || typeof output !== 'string' || !sourcePath || !output) {
        throw new TypeError('sourcePath and output are required file paths');
    }
    const source = path.resolve(sourcePath), destination = path.resolve(output);
    const checkOutput = () => validateCompilerOutputPaths({
        sourcePath: source, target: target.id, output: destination, buildDirectory, additionalInputs
    });
    await checkOutput();
    cc = resolveExecutable(cc);
    objcopy = resolveExecutable(objcopy);
    size = resolveExecutable(size);
    cmake = resolveExecutable(cmake);
    if (!(await stat(source)).isFile()) throw new TypeError('Generated C source must be a regular file');
    await mkdir(path.dirname(destination), {recursive: true});
    const scratch = toolchainScratchFiles(target.id);
    if (buildDirectory && !await sameFile(source, path.join(path.resolve(buildDirectory), 'program.c')))
        scratch.push('program.c');
    const work = await compilerWorkspace({buildDirectory, output: destination,
        destinations: artifactPaths(target.id, destination), scratch,
        scratchTree: target.id === 'pico' ? 'build' : undefined, prefix: '.crispbasic-build-'});
    const commands = [];
    let artifacts, retainedBackups = [];
    const runOptions = {cwd: work, timeoutMs, signal};
    let resources;
    try {
        if (!await sameFile(source, path.join(work, 'program.c'))) await copyFile(source, path.join(work, 'program.c'));
        if (target.id === 'native') {
            const executable = cc || resolveExecutable(process.env.CC) || 'gcc';
            const removeUnusedSections = process.platform === 'darwin' ? '-Wl,-dead_strip' : '-Wl,--gc-sections';
            // MinGW appends .exe even when -o names an extensionless file.
            // Use the exact staging name for validation, invocation and copy.
            const stagedExecutable = process.platform === 'win32' ? 'program.exe' : 'program';
            await runTool(executable, ['-std=c99', '-Os', '-ffunction-sections', '-fdata-sections', 'program.c', removeUnusedSections, '-lm', '-o', stagedExecutable], runOptions, commands);
            const product = compilerProduct(path.join(work, stagedExecutable), destination, 'executable',
                verifyNativeCompiledExecutable);
            artifacts = [await publishArtifact(destination, {overwrite: true, checkOutput}, product.writeArtifact)];
        } else if (target.id === 'arduino-uno') {
            const executable = cc || resolveExecutable(process.env.AVR_CC) || 'avr-gcc';
            try {
                await runTool(executable, ['-std=c99', '-Os', '-mrelax', '-mmcu=atmega328p', '-DF_CPU=16000000UL',
                    '-mdouble=64', '-mlong-double=64', '-ffunction-sections', '-fdata-sections',
                    'program.c', '-Wl,--gc-sections', '-Wl,-u,vfprintf', '-lprintf_flt', '-lm', '-o', 'program.elf'], runOptions, commands);
            } catch (error) {
                if (/unrecognized.*m(?:long-)?double|unknown.*m(?:long-)?double/.test(error.stderr || '')) {
                    throw new CompilerBuildError('toolchain-incompatible',
                        'Arduino Uno compilation requires an AVR GCC toolchain and avr-libc with 64-bit double support (-mdouble=64 -mlong-double=64). The installed toolchain only supplies reduced precision.',
                        {command: error.command, stderr: error.stderr});
                }
                throw error;
            }
            const sizes = await runTool(size, ['-A', 'program.elf'], runOptions, commands);
            const sections = Object.fromEntries([...sizes.stdout.matchAll(/^\s*(\.\S+)\s+(\d+)\s+/gm)].map(match => [match[1], Number(match[2])]));
            if (!Object.hasOwn(sections, '.text')) throw new CompilerBuildError('invalid-size-report', 'avr-size did not report an ELF .text section');
            const data = sections['.data'] || 0, bss = sections['.bss'] || 0, noinit = sections['.noinit'] || 0;
            resources = {flashBytes: sections['.text'] + data, staticRamBytes: data + bss + noinit,
                flashLimitBytes: 32256, staticRamLimitBytes: 1536, reservedStackBytes: 512,
                numericFormat: 'binary64'};
            if (resources.flashBytes > resources.flashLimitBytes || resources.staticRamBytes > resources.staticRamLimitBytes) {
                throw new CompilerBuildError('board-capacity', `Arduino Uno image exceeds its flash/SRAM budget (${resources.flashBytes}/32256 flash, ${resources.staticRamBytes}/1536 static RAM bytes)`, {resources});
            }
            await runTool(objcopy, ['-O', 'ihex', '-R', '.eeprom', 'program.elf', 'program.hex'], runOptions, commands);
            const products = [compilerProduct(path.join(work, 'program.hex'), destination, 'ihex'),
                compilerProduct(path.join(work, 'program.elf'), companionOutput(destination, '.elf'), 'elf')];
            ({artifacts, retainedBackups} = await publishArtifactSet(products, {checkOutput, signal}));
        } else {
            if (!picoSdkPath) throw new CompilerBuildError('toolchain-unavailable', 'Pico build requires --pico-sdk PATH or PICO_SDK_PATH');
            const sdk = path.resolve(picoSdkPath);
            try { await access(path.join(sdk, 'external', 'pico_sdk_import.cmake')); }
            catch { throw new CompilerBuildError('toolchain-unavailable', `Pico SDK import file is missing below ${sdk}`); }
            // Use an explicit CMake cache path, with no network fetch fallback.
            await writeFile(path.join(work, 'CMakeLists.txt'), picoProject().replace('"$ENV{PICO_SDK_PATH}/external/pico_sdk_import.cmake"',
                '"${PICO_SDK_PATH}/external/pico_sdk_import.cmake"'));
            await runTool(cmake, ['-S', '.', '-B', 'build', `-DPICO_SDK_PATH=${sdk}`, '-DPICO_BOARD=pico',
                '-DPICO_PLATFORM=rp2040', '-DPICO_SDK_FETCH_FROM_GIT=OFF', '-DCMAKE_BUILD_TYPE=MinSizeRel',
                ...(cc ? [`-DCMAKE_C_COMPILER=${cc}`] : [])], runOptions, commands);
            await runTool(cmake, ['--build', 'build', '--parallel', '2'], runOptions, commands);
            const products = [['uf2', destination], ['elf', companionOutput(destination, '.elf')],
                ['bin', companionOutput(destination, '.bin')]].map(([suffix, dest]) =>
                compilerProduct(path.join(work, 'build', `crispbasic_program.${suffix}`), dest, suffix));
            ({artifacts, retainedBackups} = await publishArtifactSet(products, {checkOutput, signal}));
        }
        return {schemaVersion: 1, target: target.id, toolchain: target.toolchain, artifacts,
            ...(resources ? {resources} : {}), commands,
            ...(retainedBackups.length ? {retainedOutputBackups: retainedBackups} : {}),
            ...(buildDirectory ? {buildDirectory: work} : {}),
            validation: {status: 'build-only', simulator: 'not-run', hardware: 'not-run'}};
    } finally {
        if (!buildDirectory) await rm(work, {recursive: true, force: true});
    }
}
