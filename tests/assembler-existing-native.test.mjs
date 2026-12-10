// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createNativeSession} from '../index.mjs';
import {nativeOptions, target} from './native-test-target.mjs';

// Only execute an explicitly matched Linux listing. The macOS SDL suite
// uses a separate mapping and executable-page transition on Apple Silicon.
if (target.platform === 'linux') {
    for (const [n, result] of [[6, 42], [9, 63]]) {
        test(`${target.name} native two-pass assembly and USR with n%=${n}`, async t => {
            const file = new URL(`../examples/assembler/native/${target.name}.bas`, import.meta.url);
            const source = (await readFile(file, 'utf8')).replace('n%=6', 'n%=' + n);
            const session = createNativeSession(nativeOptions());
            t.after(() => session.dispose());
            const actual = await session.run(source, {timeoutMs: 10_000});
            assert.equal(actual.status, 'completed', JSON.stringify(actual.error));
            assert.equal(actual.text.trim(), String(result));
        });
    }
}
