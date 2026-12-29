// SPDX-License-Identifier: BSD-3-Clause
// Keep individual paths, diagnostics and output in the external checkout.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {join} from 'node:path';
import {classifyCorpusBytes, validateExternalManifest} from '../../scripts/audit-external-corpus.mjs';
import {decodeInterpreterSource} from '../../src/detokenize.mjs';
import {SourceError} from '../../src/source.mjs';
import {createWasmSession} from '../../src/wasm-session.mjs';
import {compileGrid, createRunner, screenText} from './runner.mjs';

const {values: {python, browser, wasm: useWasm}, positionals: [directory, label = 'grid', ...extra]} = parseArgs({
    options: {python: {type: 'string'}, browser: {type: 'boolean'}, wasm: {type: 'boolean'}}, allowPositionals: true
});
if (!directory || extra.length || !/^[a-z0-9_-]+$/i.test(label))
    throw Error('Usage: node audit.mjs CORPUS [label] [--wasm] [--browser] [--python PYTHON]');
const root = realpathSync(directory);
const git = (...args) => execFileSync('git', ['-C', root, ...args], {encoding: 'utf8'}).trimEnd();
const hash = data => createHash('sha256').update(data).digest('hex');
function read(name) {
    const path = join(root, name);
    if (realpathSync(path) !== path) throw Error('Unexpected symlink in corpus');
    return readFileSync(path);
}
const manifest = read('qualification/corpus.json');
const {candidates, execution} = validateExternalManifest(JSON.parse(manifest), git('ls-files', '-z').split('\0').filter(Boolean));
const curated = new Map(execution.map(entry => [entry.path, entry]));
const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const run = createRunner(font, {vdu: true});
const standalone = createRunner(font, {emitGrid: true, vdu: true});
const wasm = browser || useWasm;
const layouts = [];
const engine = wasm ? hash(readFileSync(new URL('../../.build/wasm/crispbasic.wasm', import.meta.url))) : undefined;
async function compare(row, source, entry) {
    const session = createWasmSession({timeoutMs: 30000, maxOutputBytes: 65536});
    try {
        const ref = await session.run(source, {filename: row.path, input: entry?.input ?? ''});
        row.reference = {status: ref.status, exitCode: ref.exitCode};
        if (ref.status === 'completed' && ref.exitCode === 0) {
            const expected = Buffer.from(ref.output);
            row.reference.match = expected.equals(Buffer.from(row.output, 'base64'));
            row.reference.output = expected.toString('base64');
        }
    } finally { await session.dispose(); }
}
const results = [];
for (const path of candidates) {
    const data = read(path), file = classifyCorpusBytes(data), entry = curated.get(path);
    const row = {path, sha256: hash(data), format: file.format, curated: !!entry, anchored: entry?.expectedText !== undefined};
    results.push(row);
    let source = file.source;
    if (file.format === 'russell-tokenized') {
        try { source = decodeInterpreterSource(data, {filename: path}); }
        catch (error) { row.error = error.message; }
    }
    if (typeof source !== 'string') { row.stage = 'encoding'; continue; }
    let program, wide, mode, needsScreen, textSpecialized;
    try {
        ({program, wide, mode, needsScreen, textSpecialized} = compileGrid(source, path, {input: entry?.input}));
        if (!program) { row.stage = 'empty'; continue; }
        row.textSpecialized = textSpecialized;
        row.mode = mode ?? (wide ? 'wide' : 'byte');
    } catch (error) {
        if (error instanceof TypeError || error instanceof ReferenceError) throw error;
        row.construct = error.construct;
        row.stage = error instanceof SourceError ? 'parser' : 'lowering';
        row.error = error.message.slice(0, 500);
        row.reason = error.code ?? row.error.replace(path, '').replace(/^(:\d+){0,2}: /, '');
        continue;
    }
    try {
        // With --python, measure the one-pass layout directly. Use the JS
        // runner only for cases that need continuation or screen replay.
        let actual;
        if (python && !needsScreen) {
            try {
                actual = execFileSync(python, [join(import.meta.dirname, 'audit-shape.py')],
                    {input: program, stdio: 'pipe', timeout: 180000});
                row.standalone = true;
            } catch (error) {
                if (error.status !== 1 || !error.stderr?.length || error.stderr.includes('Traceback')) throw error;
                row.standaloneError = error.stderr.toString().trim();
                row.standalone = false;
            }
        }
        actual ??= Buffer.from(run(source, path, entry?.input));
        row.stage = 'completed';
        row.bytes = actual.length;
        row.output = actual.toString('base64');
        if (row.anchored) row.match = actual.equals(Buffer.from(entry.expectedText, 'latin1'));
    } catch (error) {
        if (error.syscall || error.status !== undefined) throw error;
        row.stage = 'runtime';
        row.error = error.message;
    }
    if (row.standalone === undefined) try {
        const bytes = Buffer.from(standalone(source, path, entry?.input));
        row.standalone = bytes.toString('base64') === row.output;
        if (!row.standalone) row.standaloneError = 'Standalone output differs from runner';
    } catch (error) { row.standalone = false; row.standaloneError = error.message; }
    if (row.stage === 'completed') {
        if (wasm) await compare(row, source, entry);
        try {
            const graphics = row.mode === 'chart' || row.mode === 'plot' || row.mode === 'strokes' || row.mode === 'ramps' || row.mode === 'bitmap';
            if (!graphics) screenText(Buffer.from(row.output, 'base64'));
            row.screen = true;
            if (browser && row.standalone && row.reference.match) {
                const expected = Buffer.from(row.reference.output, 'base64');
                if (graphics) layouts.push({row, program, graphics: expected});
                else layouts.push({row, program, text: screenText(expected), colours: mode === 'colour' ? expected : undefined});
            }
        }
        catch (error) { row.screen = false; row.screenError = error.message; }
    }
}
let chromium;
if (browser) {
    const {verifyLayout} = await import('./audit-browser.mjs');
    chromium = await verifyLayout(layouts);
}
function tally(rows, key) {
    const counts = new Map();
    for (const row of rows) counts.set(row[key], (counts.get(row[key]) ?? 0) + 1);
    return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
}
function stats(rows) {
    return {total: rows.length, formats: tally(rows, 'format'), stages: tally(rows, 'stage'),
        compiled: rows.filter(r => r.mode).length, screen: rows.filter(r => r.screen).length,
        standalone: rows.filter(r => r.standalone).length, anchored: rows.filter(r => r.anchored).length,
        textSpecialized: rows.filter(r => r.textSpecialized).length,
        pixelsChecked: rows.filter(r => r.pixelsMatch !== undefined).length,
        pixelsMatched: rows.filter(r => r.pixelsMatch).length,
        wasmMatches: rows.filter(r => r.reference?.match).length,
        wasmMismatches: rows.filter(r => r.reference?.match === false).length,
        matches: rows.filter(r => r.match).length, mismatches: rows.filter(r => r.match === false).length};
}
const summary = {all: stats(results), curated: stats(results.filter(r => r.curated))};
const reasons = tally(results.filter(r => r.reason), 'reason');
const compiler = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: import.meta.dirname, encoding: 'utf8'}).trim();
const sources = Object.fromEntries(['runner.mjs', 'word32.mjs', 'hofstadter.mjs', 'chart.mjs', 'plot.mjs', 'bitmap.mjs', 'text-table.mjs', 'coins.mjs', 'lu.mjs', 'quadratic.mjs', 'cholesky.mjs', 'distance.mjs', 'clock.mjs', 'rpn.mjs', 'input.mjs', 'transforms.mjs', 'display.mjs', 'patterns.mjs', 'console.mjs', 'linear.mjs', 'recurrences.mjs', 'sequences.mjs',
    'sets.mjs', 'membership.mjs', 'power.mjs', 'tokens.mjs',
    'indexed-search.mjs', 'exchange.mjs', 'vector.mjs', 'switches.mjs', 'compare-lists.mjs', 'scans.mjs', 'ranks.mjs', 'audit-shape.py', 'wide.mjs', 'lower.mjs', 'inline.mjs', 'strings.mjs', 'print.mjs', 'fixed-fields.mjs', 'boolean-fields.mjs', 'search.mjs', 'specialize.mjs', 'numeric-format.mjs', 'prepare.mjs', 'target.json', 'audit.mjs', 'audit-browser.mjs',
    '../../src/compiler/index.mjs'].map(file => [file, hash(readFileSync(new URL(file, import.meta.url)))]));
const woff2 = browser ? hash(readFileSync(new URL('../../.build/basic-type/CrispBASICFont.woff2', import.meta.url))) : undefined;
const report = {shaper: python ? 'uharfbuzz' : 'harfbuzzjs', compiler, sources, engine, chromium, woff2, revision: git('rev-parse', 'HEAD'), manifest: hash(manifest), font: hash(font), summary, reasons, results};
const out = join(root, '.build');
mkdirSync(out, {recursive: true});
if (realpathSync(out) !== out) throw Error('Unexpected output directory');
writeFileSync(join(out, label + '.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(summary, Object.entries(reasons).slice(0, 15));
