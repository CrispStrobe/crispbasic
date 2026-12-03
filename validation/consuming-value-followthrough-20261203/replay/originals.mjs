// SPDX-License-Identifier: BSD-3-Clause
// Portable replay of the preserved original before/after ownership controls.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const [baselinePath, candidatePath, outputPath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath,
    'Usage: node replay/originals.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT [OUTPUT_DIRECTORY]');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = outputPath ? resolve(outputPath) : mkdtempSync(join(tmpdir(), 'crispbasic-original-replay-'));
mkdirSync(output, {recursive: true});
const digest = value => createHash('sha256').update(value).digest('hex');
const compiler = async path => {
    const checkout = resolve(path);
    return {checkout, head: execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim(),
        sourceHashes: Object.fromEntries(['index.mjs', 'runtime.mjs'].map(name =>
            [name, digest(readFileSync(join(checkout, 'src/compiler', name)))])),
        compileSource: (await import(pathToFileURL(join(checkout, 'src/compiler/index.mjs')))).compileSource};
};
const compilers = {baseline: await compiler(baselinePath), candidate: await compiler(candidatePath)};
const sources = [
    ['abs', 'originals/single-builtin-argument-residual.bas'],
    ['unary', 'originals/residual-owned-unary-operand-inside-guard.bas'],
    ['assignment', 'originals/residual-owned-string-result-assignment.bas'],
    ['chr', 'originals/residual-single-chr-rejection.bas'],
    ['colour-residual', 'residuals/colour/colour.bas']
];
const preamble = 'static void *tracked_malloc(size_t); static void *tracked_realloc(void *,size_t); static void tracked_free(void *);\n' +
    '#define malloc tracked_malloc\n#define realloc tracked_realloc\n#define free tracked_free\n#define main cb_example_main\n';
const harness = `
#undef malloc
#undef realloc
#undef free
#undef main
static size_t live_allocations;
static void *tracked_malloc(size_t n) { void *p=malloc(n); if(p)++live_allocations; return p; }
static void *tracked_realloc(void *old,size_t n) {
 int had_old=old!=NULL; void *p=realloc(old,n);
 if(p&&!had_old)++live_allocations; else if(!p&&!n&&had_old)--live_allocations; return p;
}
static void tracked_free(void *p) { if(p)--live_allocations; free(p); }
static void report_allocations(void) {
 fprintf(stderr,"allocations=%zu pending=%d\\n",live_allocations,
#ifdef CB_STAGED_STRUCT_CALLS
 cb_pending_top!=NULL
#else
 0
#endif
 );
}
int main(void) { atexit(report_allocations); return cb_example_main(); }
`;
writeFileSync(join(output, 'inputs.json'), JSON.stringify({
    compilers: Object.fromEntries(Object.entries(compilers).map(([label, {compileSource, ...identity}]) => [label, identity])),
    sanitizer: 'address,undefined', leakSanitizer: 'disabled; explicit retained-allocation accounting is separate from required hosted LeakSanitizer',
    cc: process.env.CRISP_BASIC_C99_CC || 'gcc'
}, null, 2) + '\n');
const results = [];
for (const [name, path] of sources) {
    const original = readFileSync(join(root, path), 'utf8');
    assert.equal(original.split('TO 25').length, 2);
    for (const [revision, {compileSource}] of Object.entries(compilers))
        for (const numericProfile of ['native-bbcsdl', 'binary64']) for (const iterations of [1, 25]) {
            const source = original.replace('TO 25', `TO ${iterations}`);
            const file = join(output, `${name}-${revision}-${numericProfile}-${iterations}`);
            const generated = compileSource(source, {numericProfile}).c;
            const anchor = 'static unsigned long cb_line;';
            assert.equal(generated.split(anchor).length, 2);
            const c = generated.replace(anchor, preamble + anchor) + harness;
            writeFileSync(file + '.c', c);
            const build = spawnSync(process.env.CRISP_BASIC_C99_CC || 'gcc',
                ['-std=c99', '-pedantic-errors', '-O1', '-g', '-fsanitize=address,undefined',
                    '-fno-sanitize-recover=all', file + '.c', '-lm', '-o', file], {encoding: 'utf8', timeout: 30000});
            assert.ifError(build.error); assert.equal(build.status, 0, build.stderr);
            const run = spawnSync(file, [], {encoding: 'utf8', timeout: 5000,
                env: {...process.env, ASAN_OPTIONS: 'detect_leaks=0'}});
            assert.ifError(run.error); assert.equal(run.status, 0, run.stderr);
            const match = run.stderr.match(/^allocations=(\d+) pending=(\d+)\n$/);
            assert.ok(match, run.stderr); assert.equal(match[2], '0');
            const allocations = Number(match[1]);
            assert.equal(allocations, revision === 'baseline' || name === 'colour-residual' ? iterations + 1 : 1);
            const row = {name, revision, numericProfile, iterations, originalSha256: digest(original),
                executedSourceSha256: digest(source), generatedCSha256: digest(c),
                binarySha256: digest(readFileSync(file)), stdout: run.stdout, allocations, pending: Number(match[2])};
            results.push(row); console.log(JSON.stringify(row));
            writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2) + '\n');
        }
}
for (const row of results.filter(row => row.revision === 'candidate')) {
    const before = results.find(item => item.revision === 'baseline' && item.name === row.name &&
        item.numericProfile === row.numericProfile && item.iterations === row.iterations);
    assert.equal(row.stdout, before.stdout);
}
console.log(JSON.stringify({status: 'passed', executions: results.length, output}));
