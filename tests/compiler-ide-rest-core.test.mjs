// SPDX-License-Identifier: BSD-3-Clause
// Compile-time refusals, run-time refusals and route boundaries for
// structure-member RETURN actuals, @fn%()/CALL, the OPT/NOP assembler,
// LOCAL DATA and library DATA. Parity: tests/compiler-ide-rest.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {compileSource, CompileError} from '../src/compiler/index.mjs';
import {restCases, restCompileRefusals, restLibrary, restRuntimeRefusals} from './compiler-ide-rest-cases.mjs';
import {compiledRun} from './compiler-indirect-call-runner.mjs';

const library = (name, source) => ({[name + '.bbc']: {filename: name + '.bbc', source,
    sha256: createHash('sha256').update(source).digest('hex')}});

for (const fixture of restCompileRefusals)
    test(`ide rest / compile-time refusal: ${fixture.name}`, () => {
        const libraries = fixture.library ? library('restlib', fixture.librarySource) : undefined;
        assert.throws(() => compileSource(fixture.source, {filename: 'rest.bas', libraries}), error =>
            error instanceof CompileError && error.code === fixture.code && (fixture.line === undefined || error.line === fixture.line),
        fixture.name);
    });

for (const fixture of restRuntimeRefusals)
    test(`ide rest / run-time refusal: ${fixture.name}`, async t => {
        const result = await compiledRun(t, fixture.source);
        assert.equal(result.status, 1);
        assert.equal(result.stdout.toString('latin1'), fixture.stdout);
        if (typeof fixture.stderr === 'string') assert.equal(result.stderr.toString(), fixture.stderr);
        else assert.match(result.stderr.toString(), fixture.stderr);
    });

test('ide rest / routes without memory profile 1 refuse @fn%, CALL and the assembler', () => {
    for (const [source, line] of [['PRINT @fn%(14)\n', 1], ['DIM a%(2)\nCALL 0, a%(0)\n', 2], ['[OPT 0:nop:]\n', 1]])
        for (const options of [{numericProfile: 'binary64'}, {target: 'wasm32-wasi'}])
            assert.throws(() => compileSource(source, {filename: 'rest.bas', ...options}), error =>
                error instanceof CompileError && error.code === 'unsupported-memory-profile' && error.line === line);
});

test('ide rest / structure members given to RETURN compile on binary64 too (unbound structures)', () => {
    assert.doesNotThrow(() => compileSource('DIM s{a%}\nPROCi(s.a%)\nEND\nDEF PROCi(RETURN x%) : x% += 1 : ENDPROC\n',
        {filename: 'rest.bas', numericProfile: 'binary64'}));
});

test('ide rest / library DATA is linked only when the library restores into it', () => {
    const source = 'INSTALL "restlib"\nPROCloc(1)\n';
    const c = compileSource(source, {filename: 'rest.bas', libraries: library('restlib', restLibrary.source)}).c;
    assert.match(c, /"\\154\\061"/);
    assert.match(c, /static size_t cb_data_pos = SIZE_MAX;/);
    const quiet = compileSource('INSTALL "q"\nPROCq\nDATA 1\n', {filename: 'rest.bas',
        libraries: library('q', 'DEF PROCq : ENDPROC\nDATA "unused"\n')}).c;
    assert.doesNotMatch(quiet, /"\\165\\156\\165\\163\\145\\144"/);
    assert.match(quiet, /static size_t cb_data_pos = 0;/);
});

test('ide rest / programs without these forms carry no host-routine runtime', () => {
    assert.doesNotMatch(compileSource('PRINT 1\n').c, /cb_fn_entries|cb_shellsort/);
    assert.match(compileSource(restCases.find(c => /two-dimensional/.test(c.name)).source).c, /cb_shellsort/);
});
