// SPDX-License-Identifier: BSD-3-Clause
// ACK EM44 corpus: compact C89 -> exported readable EM -> linked EM44 image -> em_int.
// The same exported EM also goes through ACK's linux386 backend as a native comparison.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {stageEm44Package, verifyEm44Package} from '../src/ack-em44-package.mjs';
import {compileSource} from '../src/compiler/index.mjs';
import {discoverEmCorpus} from './fixtures/em-repository-corpus.mjs';
import {em44Corpus} from './fixtures/em44-corpus.mjs';
import {compactPlatform, isCompactTarget} from '../src/compiler/compact-platforms.mjs';
import {buildCompactC, resolveCompactCompilerTarget, validateCompactArtifact, validateExportedEm}
    from '../src/compiler-compact-targets.mjs';

const required = process.env.CRISPBASIC_REQUIRE_COMPACT_CROSS === '1';
// install-ack-em.sh provides ACK_EM_ROOT; a single ACK_ROOT with em44 also works.
const ackRoot = (process.env.ACK_EM_ROOT || process.env.ACK_ROOT) && path.resolve(process.env.ACK_EM_ROOT || process.env.ACK_ROOT);
const ack = ackRoot && path.join(ackRoot, 'bin/ack');
const interpreter = ackRoot && path.join(ackRoot, 'lib/ack/em_int');
const hasEm44 = Boolean(ackRoot && existsSync(path.join(ackRoot, 'share/ack/em44/libsys.a')) && existsSync(interpreter));
const qemu = process.env.QEMU_I386 || 'qemu-i386';
const hasLinux386 = Boolean(ackRoot && existsSync(path.join(ackRoot, 'share/ack/linux386/libsys.a')) &&
    spawnSync(qemu, ['--version'], {timeout: 10000}).status === 0);
const liveSkip = !required && !hasEm44 && 'set ACK_EM_ROOT to an ACK build with em44 and em_int';

function emHeader({magic = 0x0ead, word = 4, pointer = 4} = {}) {
    // Complete structural fixture: one text word, two BSS words and one procedure.
    // Live tests below separately establish executable instruction semantics.
    const bytes = Buffer.alloc(62);
    bytes.writeUInt16LE(magic, 0); bytes.writeUInt16LE(3, 6);
    bytes.writeUInt16LE(word, 8); bytes.writeUInt16LE(pointer, 10);
    for (const [offset, value] of [[16, 4], [20, 1], [24, 1], [32, 1], [36, 8]]) bytes.writeUInt32LE(value, offset);
    bytes.set([1, 2], 52);
    return bytes;
}

test('em44 is a compact portable-integer target with an exported-EM companion', async () => {
    const target = resolveCompactCompilerTarget('em44');
    assert.equal(target.format, 'em-load');
    assert.equal(target.extension, '.em');
    assert.deepEqual(target.artifactExtensions, ['.e']);
    assert.equal(target.numericProfile, 'portable-integer');
    assert.equal(target.backend, 'crispbasic-c89');
    assert.ok(isCompactTarget('em44'));
    const adapter = await readFile(new URL('../compiler-platforms/retro/em44.c', import.meta.url), 'utf8');
    assert.equal(compactPlatform('em44'), adapter, 'embedded adapter and compiler-platforms/retro/em44.c differ');
});

test('EM44 load images and exported EM are validated before publication', () => {
    const info = validateCompactArtifact('em44', emHeader());
    assert.equal(info.emModel, 'em44');
    assert.throws(() => validateCompactArtifact('em44', emHeader({magic: 0x0107})), /magic/);
    assert.throws(() => validateCompactArtifact('em44', emHeader({word: 2, pointer: 2})), /4-byte words/);
    assert.throws(() => validateCompactArtifact('em44', emHeader({pointer: 2})), /4-byte pointers/);
    assert.throws(() => validateCompactArtifact('em44', Buffer.from('\x7fELF')), /ELF|magic/);
    const text = Buffer.from(' mes 2,4,4\n exp $main\n pro $main,0\n loc 0\n ret 4\n end 0\n');
    assert.equal(validateExportedEm(text).emModel, 'em44');
    assert.throws(() => validateExportedEm(Buffer.from(' mes 2,2,2\n exp $main\n')), /word\/pointer/);
    assert.throws(() => validateExportedEm(Buffer.from(' exp $main\n mes 2,4,4\n')), /mes 2/);
    assert.throws(() => validateExportedEm(Buffer.from(' mes 2,4,4\n exp $other\n')), /\$main/);
});

const pilotPrograms = [
    ['arrays, signed DIV/MOD, 32-bit limits and GOSUB', `10 DIM a%(3)
20 FOR i%=0 TO 3:a%(i%)=i%*i%-5:NEXT
30 PRINT ;a%(0);",";a%(3);",";SUM a%()
40 PRINT ;-7 DIV 2;",";-7 MOD 2;",";7 DIV -2;",";7 MOD -2
50 PRINT ;~2147483647;",";~(-2147483647-1)
60 GOSUB 100
70 PRINT "back"
80 END
100 PRINT "sub"
110 RETURN
`, '-5,4,-6\r\n-3,-1,-3,1\r\n7FFFFFFF,80000000\r\nsub\r\nback\r\n', 0],
    ['checked multiplication overflow', 'a%=50000\nPRINT ;a%*a%\nEND\n', 'BASIC line 2: portable-integer overflow\r\n', 1],
    ['checked addition overflow at the boundary', 'a%=2147483647\nPRINT ;~a%\nPRINT ;a%+1\nEND\n',
        '7FFFFFFF\r\nBASIC line 3: portable-integer overflow\r\n', 1],
    ['division by zero', 'a%=0\nPRINT ;10 DIV a%\nEND\n', 'BASIC line 2: division by zero\r\n', 1],
    ['array bounds', 'DIM a%(2)\ni%=3\na%(i%)=1\nPRINT "bad"\nEND\n', 'BASIC line 3: subscript out of range\r\n', 1]
].map(([name, source, stdout, status]) => ({name, source, stdout, status, stderr: '', sourcePath: 'tests/compiler-em44.test.mjs'}));

const digest = data => createHash('sha256').update(data).digest('hex');
const hostCc = process.env.CRISP_BASIC_C99_CC || 'gcc';
const reportFile = process.env.CRISPBASIC_EM44_REPORT || (process.env.CRISPBASIC_COMPACT_REPORT &&
    path.join(path.dirname(process.env.CRISPBASIC_COMPACT_REPORT), 'em44.json'));

function runChecked(command, args, cwd, timeout = 30000, env = process.env) {
    const result = spawnSync(command, args, {cwd, timeout, env});
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr.toString());
    return result;
}

function runSuccessfully(command, args, cwd, env) {
    const result = runChecked(command, args, cwd, 60000, env);
    assert.equal(result.status, 0, result.stderr.toString());
    return result.stdout.toString();
}

function execution(result) {
    return {stdoutHex: result.stdout.toString('hex'), stderrHex: result.stderr.toString('hex'), status: result.status};
}

async function qualify(program, filename, work, provider) {
    const profile = {filename, numericProfile: 'portable-integer'};
    const emitted = compileSource(program.source, {...profile, target: 'em44'});
    const host = compileSource(program.source, {...profile, target: 'compact-host'});
    assert.deepEqual(emitted.sourceMap, host.sourceMap);

    const cfile = path.join(work, 'program.c'), image = path.join(work, 'program.em');
    const exported = path.join(work, 'program.e');
    await writeFile(cfile, emitted.c);
    const built = await buildCompactC({sourcePath: cfile, target: 'em44', output: image,
        ...(provider ? {ackEmPackage: provider.root} : {cc: ack})});
    assert.deepEqual(built.artifacts.map(item => [item.path, item.format]),
        [[image, 'em-load'], [exported, 'em-text']]);
    assert.deepEqual(built.commands.map(item => item.args.slice(0, 2)),
        [['-mem44', '-ansi'], ['-mem44', '-.c']]);
    const driver = provider ? provider.driver : ack;
    assert.deepEqual(built.commands.map(item => item.executable), [driver, driver]);
    if (provider) assert.equal(built.provider.manifestSha256, provider.manifestSha256);

    // Feed the published companion back to ACK after the build directory has been removed.
    const relinked = path.join(work, 'relinked.em');
    // ACK expands descriptor arguments itself and splits a space-containing ACKDIR.
    if (provider) await symlink(provider.root, path.join(work, 'ack-sdk'), 'dir');
    runSuccessfully(driver, ['-mem44', '-.c', 'program.e', '-o', 'relinked.em'], work,
        {...process.env, ACKDIR: provider ? './ack-sdk' : ackRoot, ACKFE: 'fe'});
    const relinkedBytes = await readFile(relinked);
    assert.deepEqual(relinkedBytes, await readFile(image), 'published .e must reproduce the .em');
    await writeFile(path.join(work, 'host.c'), host.c);
    const hostBinary = path.join(work, 'host');
    runSuccessfully(hostCc, ['-std=c89', '-pedantic-errors', '-O2', 'host.c', '-o', hostBinary], work);

    const expected = {stdoutHex: Buffer.from(program.stdout, 'latin1').toString('hex'),
        stderrHex: Buffer.from(program.stderr, 'latin1').toString('hex'), status: program.status};
    const runs = {
        hostC: execution(runChecked(hostBinary, [], work)),
        em44: execution(runChecked(provider ? provider.interpreter : interpreter, [relinked], work))
    };
    if (hasLinux386) {
        const native = path.join(work, 'program.386');
        runSuccessfully(ack, ['-mlinux386', '-.c', 'program.e', '-o', 'program.386'], work,
            {...process.env, ACKDIR: ackRoot, ACKFE: 'fe'});
        runs.linux386 = execution(runChecked(qemu, [native], work));
    }
    for (const [engine, observed] of Object.entries(runs)) assert.deepEqual(observed, expected, engine);
    return {id: program.name, filename, sourcePath: program.sourcePath ?? 'tests/fixtures/em44-corpus.mjs', sourceSha256: digest(program.source),
        sourceMap: emitted.sourceMap, cSha256: digest(emitted.c), relinkedSha256: digest(relinkedBytes), artifacts: built.artifacts.map(
            ({format, bytes, sha256}) => ({format, bytes, sha256})), expected, runs};
}

async function providerIdentity(work, provider) {
    const files = ['bin/ack', 'share/ack/descr/fe', 'share/ack/descr/em44', 'lib/ack/cpp.ansi', 'lib/ack/em_cemcom.ansi', 'lib/ack/em_opt',
        'lib/ack/em_decode', 'lib/ack/em_encode', 'lib/ack/em_ass', 'lib/ack/em_int',
        ...['c-ansi.m', 'libc.a', 'libsys.a', 'libend.a'].map(name => 'share/ack/em44/' + name)];
    if (hasLinux386) files.push('share/ack/descr/linux386', 'lib/ack/linux386/ncg', 'lib/ack/linux386/as',
        'lib/ack/em_led', 'bin/aelflod', ...['boot.o', 'c-ansi.o', 'libc.a', 'libem.a', 'libsys.a', 'libend.a']
            .map(name => 'share/ack/linux386/' + name));
    const hashes = {};
    for (const file of files) hashes[file] = digest(await readFile(path.join(ackRoot, file)));
    const provenance = path.join(ackRoot, 'toolchain-provenance.json');
    return {
        sourceInstallation: {provenance: existsSync(provenance) ? JSON.parse(await readFile(provenance, 'utf8')) : null,
            sha256: hashes},
        em44Package: provider ? {relocated: true, manifestSha256: provider.manifestSha256, manifest: provider.manifest} : null,
        hostCompiler: runSuccessfully(hostCc, ['--version'], work).split('\n')[0],
        linux386Runner: hasLinux386 ? runSuccessfully(qemu, ['--version'], work).split('\n')[0] : null};
}

test('the EM44 repository admissions have fixed anchors and the refusals have source positions', async () => {
    await discoverEmCorpus('em44');
});

test('live: EM44 repository corpus and boundary programs match fixed bytes and status', {skip: liveSkip}, async t => {
    assert.ok(hasEm44, 'ACK_EM_ROOT must provide em44 libraries and lib/ack/em_int');
    if (required) assert.ok(hasLinux386, 'ACK linux386 and qemu-i386 are required for the native comparison');
    // Raw ACK builds use their installation. Packaged builds must override conflicting defaults.
    const {ACKDIR, ACKFE} = process.env;
    t.after(() => {
        if (ACKDIR === undefined) delete process.env.ACKDIR; else process.env.ACKDIR = ACKDIR;
        if (ACKFE === undefined) delete process.env.ACKFE; else process.env.ACKFE = ACKFE;
    });
    process.env.ACKDIR = ackRoot;
    delete process.env.ACKFE;
    const {programs, refusals} = await discoverEmCorpus('em44');
    const selected = [...programs, ...pilotPrograms, ...em44Corpus];
    const parent = path.resolve('.build/em44-tests');
    await mkdir(parent, {recursive: true});
    const work = await mkdtemp(path.join(parent, 'run-'));
    t.after(() => rm(work, {recursive: true, force: true}));
    let provider;
    if (process.platform === 'linux' && process.arch === 'x64') {
        const staging = path.join(work, 'staged');
        const relocated = path.join(work, 'relocated EM44 provider');
        await stageEm44Package(ackRoot, staging);
        await rename(staging, relocated);
        provider = await verifyEm44Package(relocated);
        process.env.ACKDIR = staging; // This path disappeared in the move.
        process.env.ACKFE = 'missing-inherited-frontend';
    }
    const results = [];
    for (const [index, program] of selected.entries()) {
        await t.test(program.name, async () => {
            const subdir = path.join(work, String(index));
            await mkdir(subdir);
            results.push(await qualify(program, program.filename ?? 'boundary-' + index + '.bas', subdir, provider));
        });
    }
    if (provider) await t.test('the CLI reproduces both EM44 outputs in a second build directory', async () => {
        const sample = 'examples/compiler/targets/compact.bas';
        const original = selected.findIndex(program => program.filename === sample);
        assert.notEqual(original, -1, 'expected the compact target sample in the qualified corpus');
        const repeat = path.join(work, 'CLI repeat build');
        await mkdir(repeat);
        const cli = fileURLToPath(new URL('../bin/crispbasic.mjs', import.meta.url));
        const run = runChecked(process.execPath, [cli, 'compile', path.resolve(sample), '--target', 'em44',
            '--ack-em-package', provider.root, '--output', 'program.em', '--json'], repeat);
        assert.equal(run.status, 0, run.stderr.toString() || run.stdout.toString());
        const built = JSON.parse(run.stdout);
        assert.equal(built.provider.manifestSha256, provider.manifestSha256);
        for (const name of ['program.e', 'program.em']) {
            assert.deepEqual(await readFile(path.join(repeat, name)), await readFile(path.join(work, String(original), name)), name);
        }
    });
    if (reportFile) {
        const revision = runSuccessfully('git', ['rev-parse', 'HEAD'], parent).trim();
        const changes = runSuccessfully('git', ['status', '--porcelain', '--untracked-files=no'], parent).trim();
        const report = {schemaVersion: 2, sourceCommit: revision, trackedChanges: Boolean(changes), target: 'em44',
            numericProfile: 'portable-integer', provider: await providerIdentity(work, provider),
            repositoryAdmitted: programs.length, repositoryRefused: refusals.length,
            selected: selected.length, passed: results.length, results, refusals};
        await mkdir(path.dirname(reportFile), {recursive: true});
        await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n');
    }
});
