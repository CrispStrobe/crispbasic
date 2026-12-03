// SPDX-License-Identifier: BSD-3-Clause
// Replay immutable fixtures with explicitly selected interpreter artifacts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {consumingValueCases} from '../regressions/compiler-consuming-value-cases.mjs';
const [adapterCheckout, referenceBuild, outputPath] = process.argv.slice(2);
assert.ok(adapterCheckout && referenceBuild && outputPath,
    'Usage: node replay/references.mjs ADAPTER_CHECKOUT REFERENCE_BUILD_DIRECTORY OUTPUT_JSON');
const checkout = resolve(adapterCheckout), build = resolve(referenceBuild);
const {createNativeSession} = await import(pathToFileURL(join(checkout, 'src/native-session.mjs')));
const {createWasmSession} = await import(pathToFileURL(join(checkout, 'src/wasm-session.mjs')));
const digest = value => createHash('sha256').update(value).digest('hex');
const report = {referenceBuild: build,
    artifacts: ['crispbasic-native', 'wasm/crispbasic.mjs', 'wasm/crispbasic.wasm'].map(path =>
        ({path, sha256: digest(readFileSync(join(build, path)))})),
    note: 'Compare these explicit artifact hashes with regressions/reference-identities.json; a rebuilt reference is a separately identified execution.',
    results: []};
for (const fixture of consumingValueCases) {
    const row = {name: fixture.name, sourceSha256: digest(fixture.source), expected: fixture.output, references: []};
    for (const name of ['native', 'wasm']) {
        const session = name === 'native' ? createNativeSession({executable: join(build, 'crispbasic-native')})
            : createWasmSession({moduleURL: pathToFileURL(join(build, 'wasm/crispbasic.mjs'))});
        try {
            const result = await session.run(fixture.source, {filename: 'consuming-value.bas', timeoutMs: 5000});
            const output = Buffer.from(result.output).toString('latin1');
            row.references.push({name, status: result.status, exitCode: result.exitCode, output, error: result.error});
            assert.equal(result.status, 'completed', JSON.stringify(row));
            assert.equal(output, fixture.output, JSON.stringify(row));
        } finally { await session.dispose(); }
    }
    row.match = true; report.results.push(row);
    writeFileSync(resolve(outputPath), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({status: 'passed', programs: report.results.length, executions: report.results.length * 2}));
