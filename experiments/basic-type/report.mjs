// SPDX-License-Identifier: BSD-3-Clause
// Generate a self-contained, private report beside an existing audit.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

const {positionals: [current, previous, ...extra], values: {hosted, specialized}} = parseArgs({
    allowPositionals: true, options: {hosted: {type: 'string'}, specialized: {type: 'string'}}
});
if (!current?.endsWith('.json') || extra.length)
    throw Error('Usage: node report.mjs audit.json [previous.json] [--hosted interpreter.json [--specialized layout.json]]');
if (specialized !== undefined && hosted === undefined) throw Error('--specialized requires --hosted');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const {revision, manifest, results, chromium, compiler, font, woff2} = read(current);
const curated = results.filter(row => row.curated);
let prior;
if (previous) {
    const baseline = read(previous);
    prior = new Map(baseline.results.map(r => [r.path, r]));
    if (revision !== baseline.revision || results.length !== prior.size ||
        results.some(r => prior.get(r.path)?.sha256 !== r.sha256))
        throw Error('Use two audits of the same corpus revision and inputs');
}
let interpreter, hostedChromium, hostedHash;
if (hosted !== undefined) {
    const bytes = readFileSync(hosted);
    const audit = JSON.parse(bytes);
    interpreter = new Map(audit.results.map(row => [row.path, row]));
    if (!revision || revision !== audit.revision || !manifest || manifest !== audit.manifest ||
        new Set(curated.map(row => row.path)).size !== curated.length ||
        curated.length !== interpreter.size || interpreter.size !== audit.results.length ||
        curated.some(row => !row.sha256 || interpreter.get(row.path)?.sha256 !== row.sha256))
        throw Error('Use font and interpreter audits of the same corpus revision, manifest and curated sources');
    hostedChromium = audit.chromium;
    hostedHash = createHash('sha256').update(bytes).digest('hex');
}
let layouts, layoutChromium;
if (specialized !== undefined) {
    const audit = read(specialized);
    if (audit.revision !== revision || audit.manifest !== manifest || !compiler || audit.compiler !== compiler ||
            !isHash(font) || audit.font !== font || audit.hostedReport !== hostedHash ||
            (audit.woff2 !== undefined && (!isHash(woff2) || audit.woff2 !== woff2)))
        throw Error('Use precomputed layouts from the matching font and hosted audits');
    const byPath = new Map(audit.results.map(row => [row.path, row]));
    if (byPath.size !== curated.length || audit.results.length !== curated.length ||
            curated.some(row => !isHash(row.sha256) || byPath.get(row.path)?.sha256 !== row.sha256))
        throw Error('Use precomputed layouts of the same curated sources');

    layouts = new Map();
    layoutChromium = audit.chromium;
    for (const ordinary of curated) {
        const row = byPath.get(ordinary.path), ref = interpreter.get(ordinary.path);
        const ordinaryStage = ordinary.mode ? 'ordinary-compiled' :
            ordinary.stage === 'empty' ? 'ordinary-empty' : ordinary.stage === 'encoding' ? 'encoding' : null;
        if (ordinaryStage !== null) {
            if (row.stage !== ordinaryStage || row.ordinaryError !== undefined ||
                    row.vduMatch !== undefined || row.pixelsMatch !== undefined)
                throw Error('Precomputed layout conflicts with ordinary compilation: ' + row.path);
            continue;
        }
        const shaped = row.stage === 'specialized-shaped';
        if (typeof row.ordinaryError !== 'string' || (ordinary.stage !== 'parser' && ordinary.stage !== 'lowering') ||
                !['specialized-shaped', 'specialized-empty', 'specialized-compile-error', 'specialized-shape-error'].includes(row.stage))
            throw Error('Precomputed layout conflicts with ordinary compilation: ' + row.path);
        if (shaped && (!isHash(row.outputSha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 0))
            throw Error('Invalid precomputed VDU result: ' + row.path);
        if (shaped && ref.completed) {
            const exact = row.outputSha256 === ref.outputSha256 && row.bytes === ref.bytes;
            if (!isHash(ref.outputSha256) || row.expectedSha256 !== ref.outputSha256 || row.vduMatch !== exact)
                throw Error('Invalid precomputed VDU comparison: ' + row.path);
        } else if (row.vduMatch !== undefined) {
            throw Error('Invalid precomputed VDU comparison: ' + row.path);
        }
        if (row.pixelsMatch !== undefined && (typeof row.pixelsMatch !== 'boolean' || row.vduMatch !== true ||
                !audit.woff2 || !layoutChromium))
            throw Error('Invalid precomputed pixel comparison: ' + row.path);
        const {stage, error, bytes, outputSha256, expectedSha256, vduMatch, pixelsMatch} = row;
        layouts.set(row.path, {stage, error, bytes, outputSha256, expectedSha256, vduMatch, pixelsMatch});
    }
}
function interpreterDetails(row) {
    if (!row) return;
    const {reference, status, completed, bytes, outputSha256, expectedSha256, graphicsPreview, match} = row;
    let result = 'incomplete';
    if (completed) {
        if (match === true && (reference === 'manifest' || reference === 'native')) result = reference;
        else result = match === false ? 'mismatch' : 'unverified';
    }
    return {reference, status, result, bytes, outputSha256, expectedSha256, graphicsPreview};
}
const rows = results.map(row => {
    const before = prior?.get(row.path);
    const change = before && before.stage !== row.stage ? before.stage + ' → ' + row.stage : '';
    const display = row.standalone ? 'Standalone' : row.stage === 'completed' ? 'Runner' : '';
    return {path: row.path, curated: row.curated, format: row.format, stage: row.stage, change, display,
        textSpecialized: row.textSpecialized, mode: row.textSpecialized ? row.mode + ' · text resolved at compile time' : row.mode, reason: row.reason || row.stage, construct: row.construct, error: row.error,
        output: row.output, wasm: row.reference?.match, anchored: row.match, pixels: row.pixelsMatch,
        detail: row.standaloneError || row.screenError, interpreter: interpreterDetails(interpreter?.get(row.path)),
        layout: layouts?.get(row.path)};
});
const data = JSON.stringify({rows, revision, chromium, compared: !!prior, hosted: !!interpreter, hostedChromium,
    specialized: !!layouts, layoutChromium})
    .replaceAll('<', '\\u003c');
const template = readFileSync(new URL('./report.html', import.meta.url), 'utf8');
writeFileSync(current.slice(0, -5) + '.html', template.replace('/* data */', () => data), {flag: 'wx', mode: 0o600});
