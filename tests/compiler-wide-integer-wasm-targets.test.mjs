// SPDX-License-Identifier: BSD-3-Clause
// Real wasm32-wasi and wasm32-brickwright builds of the %% storage,
// restored-binding and string descriptor fixtures.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {describe, test} from 'node:test';
import {createWasmSession} from '../index.mjs';
import {compileSource} from '../src/compiler/index.mjs';
import {buildExtendedCompiledC} from '../src/compiler-extended-targets.mjs';
import {resolveToolCommand} from '../src/toolchain-command.mjs';
import {runCompiledWasm} from '../src/compiled-wasm.mjs';
import {restoredBindingCases, wideIntegerBinary64Cases, wideIntegerCases} from './compiler-wide-integer-cases.mjs';

const compiler = process.env.WASI_CC || (process.env.WASI_SDK_PATH && path.join(process.env.WASI_SDK_PATH, 'bin', 'clang')) || process.env.EMCC || 'emcc';
const available = (() => {
    try {
        const command = resolveToolCommand(compiler, ['--version']);
        return spawnSync(command.executable, command.args, {timeout: 10000}).status === 0;
    } catch { return false; }
})();
const options = {skip: !available && process.env.CRISPBASIC_REQUIRE_WASM_TOOLCHAIN !== '1' && 'WASI compiler unavailable'};
const fixtures = [...wideIntegerCases, ...wideIntegerBinary64Cases, ...restoredBindingCases];
const descriptorOracle = JSON.parse(await readFile(new URL(
    '../validation/ide-memory-20261204/oracles/reference-crisp-darwin-arm64.json', import.meta.url), 'utf8'));
const descriptorMoves = descriptorOracle.results.filter(fixture => fixture.id.startsWith('descriptor-shift-'));

async function run(t, target, fixture) {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'crispbasic-wide-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const sourcePath = path.join(directory, 'program.c'), output = path.join(directory, 'program.wasm');
    await writeFile(sourcePath, compileSource(fixture.source, {target, filename: `${fixture.id}.bas`}).c);
    await buildExtendedCompiledC({sourcePath, target, output, cc: compiler});
    const result = await runCompiledWasm(await readFile(output));
    assert.equal(result.exitCode, 0, Buffer.from(result.stderr ?? []).toString());
    return Buffer.from(result.stdout);
}

for (const target of ['wasm32-wasi', 'wasm32-brickwright']) {
    describe(`${target}: %% storage and restored bindings`, {...options, concurrency: 4}, () => {
        for (const fixture of fixtures) {
            test(`${target}: ${fixture.id}`, async t => {
                const session = createWasmSession();
                t.after(() => session.dispose());
                const reference = await session.run(fixture.source, {filename: `${fixture.id}.bas`});
                assert.equal(reference.status, 'completed', JSON.stringify(reference));
                assert.deepEqual(Buffer.from(reference.output), Buffer.from(fixture.output, 'latin1'));
                assert.deepEqual(await run(t, target, fixture), Buffer.from(reference.output));
            });
        }
    });

    describe(`${target}: logical string array descriptors`, options, () => {
        for (const fixture of descriptorMoves) {
            test(`${target}: ${fixture.id}`, async t => {
                assert.equal((await run(t, target, fixture)).toString('latin1').replaceAll('\r\n', '\n'), fixture.output);
            });
        }
        test(`${target}: descriptor aliases, length overrides and stale addresses`, async t => {
            const source = `DIM a$(2,2)
a$(1,2)="LONG"
PROCmove(a$())
PRINT a$(1,1);":";LEN(a$(1,2))
PRINT SUM(a$());":";SUMLEN(a$())
a$(1,1)="replaced"
PRINT ;LEN(a$(1,1));":";LEN(a$(1,2))
DIM s$(1)
s$(0)="Z" : s$(1)="AB"
r%%=^s$(0) : r%%!4=0
C%=2 : CALL @fn%(14), s$(0)
PRINT ;LEN(s$(0));":";s$(1)
ON ERROR PRINT ;ERR;":";REPORT$ : END
a%%=^a$(0,0)
PRINT old%%!4
END
DEF PROCmove(v$())
LOCAL b$()
DIM b$(0)
old%%=^b$(0)
p%%=^v$(1,1)
q%%=^v$(1,2)
p%%!0=q%%!0 : p%%!4=2
q%%!0=0 : q%%!4=0
ENDPROC
`;
            const result = await run(t, target, {id: 'descriptor-lifetime', source});
            assert.equal(result.toString('latin1'), 'LO:0\r\nLO:2\r\n8:0\r\n0:AB\r\n8:Address out of range\r\n');
        });
    });
}
