// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const finalSource = path.resolve(process.argv[2]);
const {compileSource} = await import(pathToFileURL(path.join(finalSource, 'src/compiler/index.mjs')));
const equivalence = JSON.parse(await readFile(path.join(root, 'final-input-equivalence.json'), 'utf8'));
for (const item of equivalence.relevantInputs) {
    const bytes = await readFile(path.join(finalSource, item.path));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), item.sha256, item.path);
}
const directories = (await readdir(path.join(root, 'artifacts'), {withFileTypes: true}))
    .filter(item => item.isDirectory()).map(item => path.join(root, 'artifacts', item.name));
directories.push(path.join(root, 'local-stm32'), path.join(root, 'local-rp2040-sram'));
const results = [];
for (const directory of directories) {
    for (const filename of await readdir(directory)) {
        if (!filename.endsWith('.json')) continue;
        const receipt = JSON.parse(await readFile(path.join(directory, filename), 'utf8'));
        if (!receipt?.metadata?.compiler || !receipt.artifacts || receipt.status !== 'built') continue;
        const fixture = path.basename(receipt.source);
        assert.ok(['numeric.bas', 'portable.bas'].includes(fixture));
        const source = await readFile(path.join(finalSource, 'examples/compiler/targets', fixture), 'utf8');
        const emitted = compileSource(source, {filename: receipt.source, target: receipt.target,
            numericProfile: receipt.metadata.numericProfile}).c;
        const saved = await readFile(path.join(directory, path.basename(receipt.c)));
        assert.deepEqual(Buffer.from(emitted), saved, `${receipt.target}: generated C changed`);
        results.push({target: receipt.target, receipt: path.relative(root, path.join(directory, filename)),
            source: `examples/compiler/targets/${fixture}`, bytes: saved.length,
            sha256: createHash('sha256').update(saved).digest('hex'), identical: true});
    }
}
assert.equal(results.length, 15);
const result = {actualBuildCommit: equivalence.actualBuildCommit,
    finalImplementationCommit: equivalence.finalImplementationCommit,
    relevantInputCount: equivalence.relevantInputs.length,
    generatedCComparisons: results.length, allIdentical: true,
    scope: 'Thirteen hosted target emissions and two local emissions; STM32 is included in both sets.',
    results};
await writeFile(path.join(root, 'final-emission-equivalence.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({generatedCComparisons: results.length, allIdentical: true}));
