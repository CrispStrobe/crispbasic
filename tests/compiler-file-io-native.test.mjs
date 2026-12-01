// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {compileSource} from '../src/compiler/index.mjs';
import {createNativeSession} from '../src/native-session.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {workspace} from './compiler-regression-helpers.mjs';

test('completed byte-stream file I/O matches native BBCSDL under ASan/UBSan', async t => {
    const dir = await workspace(t);
    const f1 = join(dir, 'a.bin'), missing = join(dir, 'missing.bin');
    const source = [
        `f% = OPENOUT("${f1}")`,
        'BPUT#f%, 65 : BPUT#f%, "hi" : BPUT#f%, "no";',
        'PRINT ;PTR#f%;"|";EXT#f%',
        'CLOSE#f%',
        `g% = OPENIN("${f1}")`,
        'PRINT ;BGET#g%;"|";GET$#g%;"|";GET$#g%;"|";EOF#g%',
        'PTR#g% = 0',
        'PRINT ;BGET#g%;"|";EOF#g%',
        'CLOSE#0',
        `PRINT ;OPENIN("${missing}")`,
        'END'
    ].join('\n') + '\n';

    const session = createNativeSession(nativeOptions());
    t.after(() => session.dispose());
    const reference = await session.run(source, {filename: 'fio.bas'});
    assert.equal(reference.status, 'completed', JSON.stringify(reference));

    for (const numericProfile of ['native-bbcsdl', 'binary64']) {
        const cFile = join(dir, `${numericProfile}.c`), bin = join(dir, numericProfile);
        await writeFile(cFile, compileSource(source, {numericProfile, allowFileIO: true}).c);
        const built = spawnSync(process.env.CRISP_BASIC_C99_CC || 'gcc',
            ['-std=c99', '-pedantic-errors', '-O1', '-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', cFile, '-lm', '-o', bin],
            {encoding: 'utf8', timeout: 30000});
        assert.ifError(built.error);
        assert.equal(built.status, 0, built.stderr);
        const run = spawnSync(bin, [], {encoding: 'buffer', timeout: 5000, env: {...process.env, ASAN_OPTIONS: 'detect_leaks=0'}});
        assert.ifError(run.error);
        assert.equal(run.status, 0, run.stderr.toString());
        assert.deepEqual(run.stdout, Buffer.from(reference.output));
        assert.equal(run.stderr.length, 0);
    }
});
