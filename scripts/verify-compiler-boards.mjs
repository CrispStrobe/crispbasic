#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Execute independently compiled firmware in Brickwright's actual MCU adapters.
// A missing simulator is a build-only result, never a simulated pass.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {compileSource} from '../src/compiler/index.mjs';
import {buildCompiledC, resolveCompilerTarget} from '../src/compiler-targets.mjs';
import {createWasmSession} from '../src/wasm-session.mjs';
import {createSimulationHost} from '../src/simulation-host.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function referenceTrace(source) {
    let host;
    const session = createWasmSession({simulation: {createHost() {
        host = createSimulationHost({pins: [13]}); return host;
    }}});
    try {
        const result = await session.run(source, {filename: 'pins.bas'});
        assert.equal(result.status, 'completed', JSON.stringify(result.error));
        return {trace: host.trace, output: Buffer.from(result.output).toString('latin1')};
    } finally { await session.dispose(); }
}

async function simulatorModules(boardRoot, target) {
    if (!boardRoot) return null;
    const src = path.join(path.resolve(boardRoot), 'src');
    const load = name => import(pathToFileURL(path.join(src, name)).href);
    const names = target === 'arduino-uno' ? ['avr8js-adapter.js', 'intel-hex.js'] : ['rp2040js-adapter.js', 'uf2.js'];
    try {
        const modules = await Promise.all(names.map(load));
        return {modules, sourceHashes: Object.fromEntries(await Promise.all(names.map(async name =>
            [name, digest(await readFile(path.join(src, name)))])))};
    } catch (error) {
        return {unavailable: error.message};
    }
}

function simulate(modules, target, firmware, expected, referenceOutput) {
    const [engine, loader] = modules;
    const adapter = target === 'arduino-uno'
        ? engine.createAvr8jsAdapter({chip: 'atmega328p', clockHz: 16000000,
            program: loader.parseIntelHex(firmware.toString('utf8'))})
        : engine.createRp2040jsAdapter({clockHz: 125000000});
    if (target === 'pico') {
        const {base, image} = loader.parseUF2(firmware);
        assert.equal(base, 0x10000000, 'Pico SDK firmware must boot from flash');
        adapter.bootFromFlash(image);
    }
    const pinName = target === 'arduino-uno' ? 'D13' : 'GP13';
    let timeNs = 0n, previous, output = '';
    const edges = [];
    adapter.onSerial(byte => { output += String.fromCharCode(byte); });
    adapter.attachBoard({
        advanceTo(ns) { timeNs = ns; },
        setPin(pin, mode, high) {
            if (pin === pinName && mode === 'pushpull' && high !== previous) {
                edges.push({atMs: Number(timeNs) / 1e6, value: Number(high)}); previous = high;
            }
        },
        readPin() { return 0; }
    });
    // The bound includes real SDK startup. No PC/register/timer is patched.
    for (let i = 0; i < 100; i++) adapter.advanceNs(1000000);
    const first = edges.findIndex(edge => edge.value === expected[0].value);
    assert.ok(first >= 0, `${target}: no first authored output edge; serial=${JSON.stringify(output)}`);
    const authored = edges.slice(first);
    assert.deepEqual(authored.map(edge => edge.value), expected.map(edge => edge.value), `${target}: output transitions differ`);
    const intervals = [];
    for (let i = 1; i < authored.length; i++) {
        const observedMs = authored[i].atMs - authored[i - 1].atMs;
        const expectedMs = expected[i].atMs - expected[i - 1].atMs;
        // Timer0's 1 ms tick and instructions around a call differ from the
        // interpreter's instantaneous logical API. State and edge count are exact.
        const errorMs = Math.abs(observedMs - expectedMs);
        assert.ok(errorMs <= 1, `${target}: ${observedMs} ms interval differs from ${expectedMs} ms by more than 1 ms`);
        intervals.push({expectedMs, observedMs, errorMs});
    }
    assert.equal(output, referenceOutput, `${target}: UART output differs from the interpreter`);
    return {pin: pinName, edges, authoredEdges: authored, intervals, output,
        simulatedMs: Number(adapter.timeNs()) / 1e6, stats: adapter.stats};
}

export async function verifyCompilerBoard({target: targetName, boardRoot,
    outputDirectory = path.join(root, '.build/compiler-board-proof'), picoSdkPath,
    cc, cmake, objcopy, size, buildDirectory} = {}) {
    const target = resolveCompilerTarget(targetName).id;
    if (target === 'native') throw new Error('Board verification requires pico or arduino-uno');
    const source = await readFile(new URL('../examples/compiler/pins.bas', import.meta.url), 'utf8');
    const reference = await referenceTrace(source);
    const expected = reference.trace.filter(event => event.type === 'digital-write' || event.type === 'digital-toggle');
    const dir = path.resolve(outputDirectory);
    await mkdir(dir, {recursive: true});
    const generated = compileSource(source, {target, filename: 'pins.bas'});
    const sourcePath = path.join(dir, `${target}.c`);
    await writeFile(sourcePath, generated.c);
    const built = await buildCompiledC({sourcePath, target,
        output: path.join(dir, target + (target === 'pico' ? '.uf2' : '.hex')),
        picoSdkPath, cc, ...(cmake ? {cmake} : {}), ...(objcopy ? {objcopy} : {}), ...(size ? {size} : {}), buildDirectory});
    const loaded = await simulatorModules(boardRoot, target);
    const report = {schemaVersion: 1, fixture: 'examples/compiler/pins.bas',
        sourceSha256: digest(source), generatedCSha256: digest(generated.c), target,
        build: built, reference: {backend: 'BBCSDL-WASM', trace: reference.trace, output: reference.output},
        validation: {status: 'build-only', simulator: 'unavailable', hardware: 'not-run', circuitPhysics: false}};
    if (!loaded || loaded.unavailable) report.validation.reason = loaded?.unavailable || 'No --board-root supplied';
    else {
        const firmware = await readFile(built.artifacts[0].path);
        report.simulatorSourceHashes = loaded.sourceHashes;
        report.coldBoots = [simulate(loaded.modules, target, firmware, expected, reference.output),
            simulate(loaded.modules, target, firmware, expected, reference.output)];
        report.validation = {status: 'simulator-pin-trace-passed', simulator: target === 'pico' ? 'Brickwright/rp2040js' : 'Brickwright/avr8js',
            hardware: 'not-run', circuitPhysics: false, coldBoots: 2, timingToleranceMs: 1};
    }
    await writeFile(path.join(dir, `${target}.json`), JSON.stringify(report, null, 2) + '\n');
    return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const fields = {'--target': 'target', '--board-root': 'boardRoot', '--output-directory': 'outputDirectory',
        '--pico-sdk': 'picoSdkPath', '--cc': 'cc', '--cmake': 'cmake', '--build-directory': 'buildDirectory',
        '--objcopy': 'objcopy', '--size': 'size'};
    const options = {}, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i += 2) {
        if (!fields[args[i]] || !args[i + 1]) throw new Error(`Unknown or incomplete option ${args[i]}`);
        options[fields[args[i]]] = args[i + 1];
    }
    if (!options.target) throw new Error('Usage: verify-compiler-boards.mjs --target pico|uno [--board-root PATH] [toolchain options]');
    verifyCompilerBoard(options).then(report => console.log(JSON.stringify(report.validation)))
        .catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
}
