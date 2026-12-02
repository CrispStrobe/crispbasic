import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const baseline = resolve(process.argv[2]);
const candidate = resolve(process.argv[3]);
const source = '10 ON ERROR GOTO 80\n20 x%=1 DIV\\\n\n70 \\0\n80 PRINT ;ERR;":";ERL\n90 END\n';
const previousExpectation = '18:70\r\n';
const results = [];
const identities = {};
const dir = await mkdtemp(join(tmpdir(), 'crispbasic-review-erl-'));
try {
    for (const [label, root] of [['baseline', baseline], ['candidate', candidate]]) {
        identities[label] = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
        const {compileSource} = await import(pathToFileURL(join(root, 'src/compiler/index.mjs')));
        for (const numericProfile of ['native-bbcsdl', 'binary64']) for (const debug of [false, true]) {
            const name = join(dir, `${label}-${numericProfile}-${debug}`);
            const c = compileSource(source, {debug, numericProfile}).c;
            await writeFile(name + '.c', c);
            execFileSync('gcc', ['-std=c99', '-O1', name + '.c', '-lm', '-o', name]);
            const stdout = execFileSync(name, {encoding: 'latin1', env: {...process.env,
                CRISPBASIC_DBG_EVT_FD: '', CRISPBASIC_DBG_CMD_FD: ''}});
            results.push({label, numericProfile, debug, stdout, cSha256: createHash('sha256').update(c).digest('hex')});
        }
    }
    for (const backend of ['native', 'wasm']) {
        const module = await import(pathToFileURL(join(candidate, `src/${backend}-session.mjs`)));
        const reference = backend === 'native' ? module.createNativeSession() : module.createWasmSession();
        try {
            const result = await reference.run(source, {filename: 'provisional-erl.bas'});
            assert.equal(result.status, 'completed', JSON.stringify(result));
            const stdout = Buffer.from(result.output).toString('latin1');
            assert.equal(stdout, previousExpectation);
            results.push({label: `pinned-${backend}-BBCSDL`, status: result.status, stdout});
        } finally {await reference.dispose();}
    }
    for (const numericProfile of ['native-bbcsdl', 'binary64']) for (const debug of [false, true]) {
        const prior = results.find(r => r.label === 'baseline' && r.numericProfile === numericProfile && r.debug === debug);
        const after = results.find(r => r.label === 'candidate' && r.numericProfile === numericProfile && r.debug === debug);
        assert.equal(after.stdout, prior.stdout);
        assert.equal(prior.stdout, '18:20\r\n');
        if (!debug) assert.equal(after.cSha256, prior.cSha256);
    }
    console.log(JSON.stringify({
        status: 'confirmed-pre-existing-divergence', identities, source, previousExpectation,
        initialFailure: 'Initial debugger review expected 18:70, but candidate produced 18:20. The debugger itself correctly stopped at physical 5 / BASIC 80, depth 0.',
        interpretation: 'Both pinned interpreters confirm the initial ERL70 expectation. Baseline a14829f and the candidate both return ERL20 with and without debugger hooks, in both C numeric profiles. This is a pre-existing compiler continuation/error-reporting divergence, not a new breakpoint regression.',
        results,
        limits: 'Linux x64 compiler execution and the locally available pinned native/WASM interpreters only. No compiler error-line fix is included in this debugger feature. The independent handler-breakpoint probe uses the separately qualified continued-FN/ERL fixture.'
    }, null, 2));
} finally {await rm(dir, {recursive: true, force: true});}
