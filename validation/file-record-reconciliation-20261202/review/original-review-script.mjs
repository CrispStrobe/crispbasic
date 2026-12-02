import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {compileSource as current} from './file-record-review/src/compiler/index.mjs';
import {compileSource as previous} from './file-record-original57/src/compiler/index.mjs';
import {listCompilerTargets} from './file-record-review/src/compiler-targets.mjs';
import {createNativeSession} from './file-record-review/index.mjs';

const root = '/workspace/scratch/ec0f43e4a545/file-record-review-evidence';
const executable = '/workspace/scratch/ec0f43e4a545/crispbasic/.build/crispbasic-native';
await mkdir(root, {recursive: true});
const results = {snapshot: '83788066f68e7531bdf2204ea539b6c32c5202f3 plus numeric handle-lookup ordering patch',
    original: 'd5097e679e1d7d2334334fd8aa7f4b05ad32622a', probes: [], ownership: [], boundaries: []};
results.runtimeSha256 = createHash('sha256').update(await readFile('./file-record-review/src/compiler/runtime.mjs')).digest('hex');
const checkedRun = (bin, cwd) => {
    const r = spawnSync(bin, [], {cwd, encoding: 'utf8', timeout: 5000});
    assert.ifError(r.error);
    return {status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr};
};
async function build(compiler, source, directory, profile, instrument = '') {
    let c = compiler(source, {allowFileIO: true, numericProfile: profile}).c;
    if (instrument) c = c.replace('static unsigned long cb_line;', instrument + '\nstatic unsigned long cb_line;')
        .replace('int main(void) {', 'int main(void) { atexit(allocation_report);');
    const cPath = join(directory, 'program.c'), binary = join(directory, 'program');
    await writeFile(cPath, c);
    execFileSync('gcc', ['-std=c99', '-pedantic-errors', '-O1', cPath, '-lm', '-o', binary], {timeout: 30000});
    return binary;
}
const probes = [
    {name: 'legacy integer records', seed: Buffer.from('0100000000ffffffff0000000080007b', 'hex'),
        source: 'f%=OPENIN("data.bin")\nINPUT#f%,a%,b%,c%,d%\nPRINT ;a%;":";b%;":";c%;":";d%;":";PTR#f%\nCLOSE#f%\nEND\n'},
    {name: 'binary64 narrowing before halfway rounding',
        source: 'f%=OPENOUT("data.bin")\nPRINT#f%,1+2^-32-2^-60,-(1+2^-32-2^-60),2-2^-32-2^-60\nCLOSE#f%\nEND\n'},
    {name: 'encoding overflow before invalid channel',
        source: 'ON ERROR PRINT ;ERR;":";REPORT$:END\nPRINT#5,2^128\nEND\n'}
];
for (let i = 0; i < probes.length; ++i) {
    const probe = probes[i], trial = {name: probe.name, runs: {}};
    for (const [label, compiler, profile] of [['original', previous, 'native-bbcsdl'], ['reconciled', current, 'native-bbcsdl'], ['binary64', current, 'binary64'], ['oracle', null, null]]) {
        const directory = join(root, `probe-${i}-${label}`);
        await mkdir(directory, {recursive: true});
        if (probe.seed) await writeFile(join(directory, 'data.bin'), probe.seed);
        if (compiler) trial.runs[label] = checkedRun(await build(compiler, probe.source, directory, profile), directory);
        else {
            const session = createNativeSession({executable, timeoutMs: 5000});
            try {
                const r = await session.run(probe.source, {cwd: directory});
                assert.equal(r.status, 'completed', JSON.stringify(r));
                trial.runs[label] = {stdout: Buffer.from(r.output).toString('utf8')};
            } finally { await session.dispose(); }
        }
        try { trial.runs[label].fileHex = (await readFile(join(directory, 'data.bin'))).toString('hex'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    for (const label of ['reconciled', 'binary64']) {
        assert.equal(trial.runs[label].status, 0, JSON.stringify(trial));
        assert.equal(trial.runs[label].stdout, trial.runs.oracle.stdout, JSON.stringify(trial));
        assert.equal(trial.runs[label].fileHex, trial.runs.oracle.fileHex, JSON.stringify(trial));
    }
    assert.ok(trial.runs.original.stdout !== trial.runs.oracle.stdout || trial.runs.original.fileHex !== trial.runs.oracle.fileHex,
        'expected original PR57 regression: ' + JSON.stringify(trial));
    results.probes.push(trial);
}

const unsafe = [
    {name: 'slice RHS string mutation through INPUT#', expected: 'reentrant-slice',
        source: 's$="abc"\nLEFT$(s$,1)=FNrhs$\nEND\nDEF FNrhs$\nINPUT#5,s$\n="x"\n'},
    {name: 'RETURN formal string mutation through INPUT#', expected: 'unsupported-return-string-side-effect',
        source: 'out$="abc"\nPROCp(out$,FNrhs$)\nEND\nDEF PROCp(RETURN out$,text$)\nENDPROC\nDEF FNrhs$\nINPUT#5,text$\n="x"\n'}
];
for (const item of unsafe) {
    assert.doesNotThrow(() => previous(item.source, {allowFileIO: true}));
    let refusal;
    try { current(item.source, {allowFileIO: true}); } catch (error) { refusal = {code: error.code, line: error.line, column: error.column}; }
    assert.equal(refusal?.code, item.expected, item.name);
    results.boundaries.push({name: item.name, originalAccepted: true, reconciledRefusal: refusal});
}
let refused = 0, accepted = 0;
for (const target of listCompilerTargets()) for (const statement of ['PRINT#5,42', 'INPUT#5,n%']) for (const allowFileIO of [false, true]) {
    if (target.id === 'native' && allowFileIO) {
        assert.ok(current(statement, {target: target.id, allowFileIO}).c); ++accepted;
    } else {
        assert.throws(() => current(statement, {target: target.id, allowFileIO}), error => error.code === 'unsupported-file-io'); ++refused;
    }
}
for (const statement of ['PRINT#5,42', 'INPUT#5,n%']) {
    assert.throws(() => current(statement, {allowFileIO: true, numericProfile: 'portable-integer'}), error => error.code === 'unsupported-file-io'); ++refused;
}
results.targetBoundaryCounts = {refused, accepted};

const counters = `#include <stdlib.h>
#include <stdio.h>
static size_t live_allocations;
static void *tracked_malloc(size_t n) { void *p=malloc(n); if(p)++live_allocations; return p; }
static void *tracked_realloc(void *p,size_t n) {
    int existed=p!=NULL;
    void *q=realloc(p,n);
    if(q&&!existed)++live_allocations;
    else if(existed&&!n&&!q)--live_allocations;
    return q;
}
static void tracked_free(void *p) { if(p)--live_allocations; free(p); }
static void allocation_report(void) { fprintf(stderr,"LIVE_ALLOCATIONS=%zu\\n",live_allocations); }
#define malloc tracked_malloc
#define realloc tracked_realloc
#define free tracked_free
`;
const bodies = [
    'PRINT#5,STRING$(1000,"x")',
    'f%=OPENIN("readonly.bin")\nPRINT#f%,STRING$(1024,"x")',
    'f%=OPENIN("readonly.bin")\nPRINT#f%,"x"\nINPUT#f%,s$',
    'f%=OPENIN("numeric.bin")\nINPUT#f%,n%'
];
for (const profile of ['native-bbcsdl', 'binary64']) for (let i = 0; i < bodies.length; ++i) {
    const counts = [];
    for (const iterations of [1, 200]) {
        const directory = join(root, `ownership-${profile}-${i}-${iterations}`);
        await mkdir(directory, {recursive: true});
        await writeFile(join(directory, 'readonly.bin'), Buffer.alloc(1024, 120));
        await writeFile(join(directory, 'numeric.bin'), Buffer.from('00000040ff', 'hex'));
        const source = `FOR i%=1 TO ${iterations}:PROCbad:NEXT\nEND\nDEF PROCbad\nLOCAL f%,s$,n%\nf%=0\n` +
            'ON ERROR LOCAL CLOSE#f%:ENDPROC\n' + bodies[i] + '\nCLOSE#f%\nENDPROC\n';
        const run = checkedRun(await build(current, source, directory, profile, counters), directory);
        assert.equal(run.status, 0, JSON.stringify(run));
        assert.equal(run.stdout, '', JSON.stringify(run));
        const match = /^LIVE_ALLOCATIONS=(\d+)\r?\n$/.exec(run.stderr);
        assert.ok(match, JSON.stringify(run));
        counts.push(Number(match[1]));
    }
    assert.deepEqual(counts, [1, 1], profile + ': ' + bodies[i]);
    results.ownership.push({profile, body: bodies[i], counts, iterations: [1, 200]});
}
await writeFile(join(root, 'review.json'), JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify({probes: results.probes, boundaries: results.boundaries, targetBoundaryCounts: results.targetBoundaryCounts, ownership: results.ownership}, null, 2));
