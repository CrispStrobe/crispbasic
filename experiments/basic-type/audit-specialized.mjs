// SPDX-License-Identifier: BSD-3-Clause
// Measure explicit precomputed layouts separately from ordinary font compilation.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {classifyCorpusBytes, validateExternalManifest} from '../../scripts/audit-external-corpus.mjs';
import {decodeInterpreterSource} from '../../src/detokenize.mjs';
import {compileGrid, createRunner, screenText} from './runner.mjs';

const {values: {browser, python}, positionals} = parseArgs({options: {browser: {type: 'boolean'}, python: {type: 'string'}}, allowPositionals: true});
const [directory, label, hostedPath] = positionals;
if (positionals.length !== 3 || !directory || !hostedPath || !/^[a-z0-9_-]+$/i.test(label ?? ''))
    throw new Error('Usage: node audit-specialized.mjs CORPUS LABEL HOSTED_REPORT [--browser] [--python PYTHON]');
if (browser && !process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
    throw new Error('Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to the shared Chromium executable');

const root = realpathSync(directory);
const git = (...args) => execFileSync('git', ['-C', root, ...args], {encoding: 'utf8'});
const hash = data => createHash('sha256').update(data).digest('hex');
function read(name) {
    const path = join(root, name);
    if (realpathSync(path) !== path) throw new Error('Unexpected symlink in corpus');
    return readFileSync(path);
}
function diagnostic(error) {
    if (error instanceof TypeError || error instanceof ReferenceError) throw error;
    return error.message.slice(0, 500);
}

const revision = git('rev-parse', 'HEAD').trim();
const manifestBytes = read('qualification/corpus.json');
const manifest = hash(manifestBytes);
const {execution} = validateExternalManifest(JSON.parse(manifestBytes), git('ls-files', '-z').split('\0').filter(Boolean));
const hostedBytes = readFileSync(hostedPath);
const hosted = JSON.parse(hostedBytes);
if (hosted.revision !== revision || hosted.manifest !== manifest)
    throw new Error('Hosted report revision and manifest must match the selected corpus');
if (!execution.length || !Array.isArray(hosted.results) || hosted.results.length !== execution.length)
    throw new Error('Hosted report must cover exactly the manifest execution cohort');
const referenceByPath = new Map(hosted.results.map(row => [row.path, row]));
if (referenceByPath.size !== execution.length) throw new Error('Duplicate hosted report paths');
const cohort = execution.map(({path, input}) => {
    const bytes = read(path), sha256 = hash(bytes), reference = referenceByPath.get(path);
    if (reference?.sha256 !== sha256) throw new Error('Hosted report source path or SHA-256 mismatch: ' + path);
    if (typeof reference.completed !== 'boolean' || (reference.completed &&
            (!/^[a-f0-9]{64}$/.test(reference.outputSha256) || !Number.isSafeInteger(reference.bytes) || reference.bytes < 0)))
        throw new Error('Invalid hosted VDU record: ' + path);
    return {path, input, bytes, sha256, reference};
});

const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const run = createRunner(font, {specialize: true, emitGrid: true, vdu: true});
const results = [], layouts = [];
for (const {path, input, bytes, sha256, reference} of cohort) {
    const file = classifyCorpusBytes(bytes);
    const row = {path, sha256, format: file.format};
    results.push(row);
    let source = file.source;
    if (file.format === 'russell-tokenized') {
        try { source = decodeInterpreterSource(bytes, {filename: path}); }
        catch (error) { row.error = diagnostic(error); }
    }
    if (typeof source !== 'string') {
        row.stage = 'encoding';
        continue;
    }
    try {
        row.stage = compileGrid(source, path, {input}).program ? 'ordinary-compiled' : 'ordinary-empty';
        continue;
    } catch (error) {
        row.ordinaryError = diagnostic(error);
    }

    let program;
    try {
        const compiled = compileGrid(source, path, {specialize: true});
        program = compiled.program;
        if (!program) {
            row.stage = 'specialized-empty';
            continue;
        }
        row.mode = compiled.mode ?? (compiled.wide ? 'wide' : 'byte');
    } catch (error) {
        row.stage = 'specialized-compile-error';
        row.error = diagnostic(error);
        continue;
    }

    let output;
    try {
        output = python ? execFileSync(python, [join(import.meta.dirname, 'audit-shape.py')], {
            input: program, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000
        }) : run(source, path);
        row.stage = 'specialized-shaped';
        row.bytes = output.length;
        row.outputSha256 = hash(output);
    } catch (error) {
        row.stage = 'specialized-shape-error';
        row.error = diagnostic(error);
        continue;
    }
    if (!reference.completed) continue;
    row.expectedSha256 = reference.outputSha256;
    row.vduMatch = row.bytes === reference.bytes && row.outputSha256 === reference.outputSha256;
    if (browser && row.vduMatch) {
        if (['chart', 'plot', 'strokes', 'ramps', 'bitmap'].includes(row.mode))
            layouts.push({row, program, graphics: output});
        else layouts.push({row, program, text: screenText(output), colours: row.mode === 'colour' ? output : undefined});
    }
}

let chromium, woff2;
if (browser && layouts.length) {
    woff2 = hash(readFileSync(new URL('../../.build/basic-type/CrispBASICFont.woff2', import.meta.url)));
    const {verifyLayout} = await import('./audit-browser.mjs');
    chromium = await verifyLayout(layouts);
}
const summary = {
    total: results.length,
    ordinaryCompiled: results.filter(row => row.stage === 'ordinary-compiled').length,
    ordinaryFailed: results.filter(row => row.ordinaryError !== undefined).length,
    specializedCompiled: results.filter(row => row.mode !== undefined).length,
    specializedShaped: results.filter(row => row.stage === 'specialized-shaped').length,
    vduMatched: results.filter(row => row.vduMatch === true).length,
    vduMismatched: results.filter(row => row.vduMatch === false).length,
    pixelsChecked: results.filter(row => row.pixelsMatch !== undefined).length,
    pixelsMatched: results.filter(row => row.pixelsMatch === true).length
};
const report = {
    engine: 'Explicitly specialized precomputed font layouts', revision, manifest,
    compiler: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: import.meta.dirname, encoding: 'utf8'}).trim(),
    shaper: python ? 'uharfbuzz' : 'harfbuzzjs',
    hostedReport: hash(hostedBytes), font: hash(font), chromium, woff2, summary, results
};
const out = join(root, '.build');
mkdirSync(out, {recursive: true});
if (realpathSync(out) !== out) throw new Error('Unexpected output directory');
writeFileSync(join(out, label + '.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx', mode: 0o600});
console.log(report.engine, summary);
