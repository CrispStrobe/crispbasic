// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [baselinePath, candidatePath, outputPath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath,
    'Usage: node replay/emission-controls.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT [OUTPUT_JSON]');
const baseline = (await import(pathToFileURL(join(resolve(baselinePath), 'src/compiler/index.mjs')))).compileSource;
const candidate = (await import(pathToFileURL(join(resolve(candidatePath), 'src/compiler/index.mjs')))).compileSource;
const {listCompilerTargets} = await import(pathToFileURL(join(resolve(candidatePath), 'src/compiler-targets.mjs')));
const sources = [
    ['nontrapping-numeric', 'x%=ABS(-5):x%+=2:PRINT x%\n'],
    ['nontrapping-string', 's$=LEFT$("abc",2):PRINT ASC(s$):END\n'],
    ['trapping-numeric', '10 ON ERROR PRINT ;ERR:END\n20 n%=ABS(-5)\n30 n%+=NOT(1)\n40 PRINT n%\n'],
    ['trapping-sqr', 'ON ERROR PRINT ;ERR:END\nn%=SQR(STRING$(128,"x"))\n']
];
const normalization = '    /* Unary evaluation consumes its input. The numeric inspectors also serve\n' +
    '     * borrowed/staged values, so rejected ownership must end here instead. */\n' +
    '    if(value.string){cb_release(value);cb_fail("type mismatch: number required");}\n';
const rows = [];
for (const target of listCompilerTargets()) for (const [name, source] of sources) {
    const build = compile => {
        try { return {ok: true, ...compile(source, {target: target.id})}; }
        catch (error) { return {ok: false, code: error.code, line: error.line,
            basicLine: error.basicLine, message: error.message}; }
    };
    const before = build(baseline), after = build(candidate);
    assert.equal(before.ok, after.ok);
    if (before.ok) {
        assert.equal(after.c.replace(normalization, ''), before.c, `${target.id}/${name}`);
        assert.deepEqual(before.sourceMap, after.sourceMap);
        rows.push({target: target.id, name, outcome: 'byte-identical-after-documented-runtime-normalization',
            sha256: createHash('sha256').update(before.c).digest('hex')});
    } else {
        assert.deepEqual(after, before);
        rows.push({target: target.id, name, outcome: 'identical-refusal', ...before});
    }
}
const report = {normalization, rows};
if (outputPath) writeFileSync(resolve(outputPath), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({targets: listCompilerTargets().length, cases: rows.length,
    emissions: rows.filter(row => row.outcome !== 'identical-refusal').length,
    refusals: rows.filter(row => row.outcome === 'identical-refusal').length}));
