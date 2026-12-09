// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createNativeSession} from '../src/native-session.mjs';
import {detokenizeBbc, isTokenizedBbc} from '../src/detokenize.mjs';
import {prepareSource} from '../src/source.mjs';
import {packageElectronStarter, starterSourceDirectory, tokenizeStarterSource} from '../scripts/package-electron-starter.mjs';
import {nativeOptions} from './native-test-target.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const listing = source => prepareSource(source).lines.map(line =>
    `${line.basicLine} ${line.text.replace(/^[ \t]+/, '')}`).join('\n') + '\n';

async function workspace(t) {
    const directory = await mkdtemp(join(tmpdir(), 'crisp-starter-package-test-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    return directory;
}

async function chain(t, directory, filename, input = '') {
    const session = createNativeSession(nativeOptions({cwd: directory}));
    t.after(() => session.dispose());
    // CHAIN exercises the interpreter's binary loader, bypassing JavaScript
    // detokenization. A fixed local filename keeps this BASIC string literal.
    assert.match(filename, /^[a-z][a-z0-9-]*\.bbc$/);
    const result = await session.run(`CHAIN "${filename}"\n`, {input, loadDir: directory});
    assert.equal(result.status, 'completed', JSON.stringify(result.error));
    return result;
}

test('starter tokenizer preserves explicit and implicit labels without executing source or leaking scaffolding', async t => {
    const directory = await workspace(t);
    const programs = [
        `10 REM Numeric labels and DATA survive packaging.
20 GOTO 100
30 ERROR 100,"Wrong branch"
100 READ value%
110 PRINT "VALUE ";value%
120 END
65279 DATA 42
`,
        `REM Original unnumbered source.
GOTO 5
ERROR 100,"Wrong branch"
END
PRINT "FIVE"
END
`
    ];
    for (const [index, source] of programs.entries()) {
        const bytes = await tokenizeStarterSource(source, {native: nativeOptions()});
        assert.ok(isTokenizedBbc(bytes));
        assert.deepEqual([...bytes.subarray(-3)], [0, 255, 255]);
        assert.equal(detokenizeBbc(bytes), listing(source));
        assert.equal(bytes.includes(Buffer.from('starter-tokenize.bbc')), false);
        await writeFile(join(directory, 'fixture.bbc'), bytes);
        const result = await chain(t, directory, 'fixture.bbc');
        assert.equal(result.text.replace(/\r\n/g, '\n'), index === 0 ? 'VALUE 42\n' : 'FIVE\n');
    }
    const neverRun = 'ERROR 100,"Source must not run while tokenizing"\nEND\n';
    assert.equal(detokenizeBbc(await tokenizeStarterSource(neverRun, {native: nativeOptions()})), listing(neverRun));
});

test('starter package is reproducible and every shipped byte has a verified integrity entry', async t => {
    const directory = await workspace(t);
    const sourceDir = join(directory, 'sources');
    // Both builds consume one stable snapshot, independent of concurrent work
    // on other activities in the development checkout.
    await cp(starterSourceDirectory, sourceDir, {recursive: true});
    const first = await packageElectronStarter({sourceDir, outputDir: join(directory, 'first'), native: nativeOptions()});
    const second = await packageElectronStarter({sourceDir, outputDir: join(directory, 'second'), native: nativeOptions()});
    assert.deepEqual(second.manifest, first.manifest);
    const manifest = JSON.parse(await readFile(join(sourceDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.programs.length, 18);
    assert.equal(first.manifest.entryPoint, 'intro.bbc');
    assert.equal(first.manifest.files.filter(file => file.path.endsWith('.bbc')).length, manifest.programs.length);
    const paths = first.manifest.files.map(file => file.path);
    assert.deepEqual(paths, [...new Set(paths)].sort());
    for (const path of ['LICENSE', 'README.md', 'PROVENANCE.md', 'manifest.json', 'run.mjs',
        'specs/teaching.md', 'specs/graphics.md', 'specs/games.md']) assert.ok(paths.includes(path), path);
    for (const file of first.manifest.files) {
        const one = await readFile(join(first.outputDir, file.path));
        assert.deepEqual(await readFile(join(second.outputDir, file.path)), one, file.path);
        assert.equal(one.length, file.bytes, file.path);
        assert.equal(digest(one), file.sha256, file.path);
        const details = await stat(join(first.outputDir, file.path));
        assert.equal(details.mtimeMs, 0, file.path);
        if (process.platform !== 'win32') assert.equal(details.mode & 0o777, Number.parseInt(file.mode, 8), file.path);
    }
    assert.deepEqual(await readFile(join(first.outputDir, 'package-manifest.json')),
        await readFile(join(second.outputDir, 'package-manifest.json')));
    for (const program of manifest.programs) {
        const original = await readFile(join(sourceDir, program.file));
        assert.deepEqual(await readFile(join(first.outputDir, program.file)), original);
        const tokens = await readFile(join(first.outputDir, program.id + '.bbc'));
        assert.ok(isTokenizedBbc(tokens), program.id);
        assert.equal(detokenizeBbc(tokens), listing(original.toString('utf8')), program.id);
        assert.equal(tokens.includes(Buffer.from('starter-tokenize.bbc')), false, program.id);
    }
    const actual = await chain(t, first.outputDir, 'message.bbc', 'Q');
    const reference = createNativeSession(nativeOptions());
    t.after(() => reference.dispose());
    const expected = await reference.run(await readFile(join(sourceDir, 'message.bas'), 'utf8'), {input: 'Q'});
    assert.equal(expected.status, 'completed');
    assert.deepEqual(actual.output, expected.output);
    assert.match(actual.text, /MESSAGE - turning the page/);
    assert.match(await readFile(join(first.outputDir, 'intro.bas'), 'utf8'), /CHAIN @dir\$\+name\$\+"\.bbc"/);
    assert.match(await readFile(join(first.outputDir, 'run.mjs'), 'utf8'), /scripts\/run-sdl-native\.mjs/);

    // Rebuilding an owned output replaces it deterministically.
    const rebuilt = await packageElectronStarter({sourceDir, outputDir: first.outputDir, native: nativeOptions()});
    assert.deepEqual(rebuilt.manifest, first.manifest);
    const before = await readFile(join(first.outputDir, 'package-manifest.json'));
    await writeFile(join(sourceDir, 'clock.bas'), 'REM ' + 'x'.repeat(300) + '\nEND\n');
    await assert.rejects(packageElectronStarter({sourceDir, outputDir: first.outputDir, native: nativeOptions()}),
        /native tokenization failed/);
    assert.deepEqual(await readFile(join(first.outputDir, 'package-manifest.json')), before);
    assert.equal((await readdir(directory)).some(path => path.startsWith('.electron-starter-')), false);
});

test('starter packager refuses source overlap and unowned output directories', async t => {
    const directory = await workspace(t);
    await writeFile(join(directory, 'keep.txt'), 'Keep this file.');
    await assert.rejects(packageElectronStarter({outputDir: directory, native: nativeOptions()}), /Refusing to replace/);
    assert.equal(await readFile(join(directory, 'keep.txt'), 'utf8'), 'Keep this file.');
    await assert.rejects(packageElectronStarter({sourceDir: directory, outputDir: join(directory, 'child')}), /must not overlap/);
    const sourceDir = join(directory, 'bad-source');
    await mkdir(sourceDir);
    await writeFile(join(sourceDir, 'manifest.json'), JSON.stringify({schemaVersion: 1, license: 'BSD-3-Clause',
        programs: [{id: 'intro', file: '../outside.bas', specification: 'specs/teaching.md'}]}));
    await assert.rejects(packageElectronStarter({sourceDir, outputDir: join(directory, 'bad-output')}), /unique safe ids/);
});
