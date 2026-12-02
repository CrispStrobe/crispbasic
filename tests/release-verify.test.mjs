// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyRelease} from '../scripts/verify-release.mjs';

test('verifyRelease validates package metadata, legal docs, and npm pack tarball cleanliness', async () => {
    const report = await verifyRelease();
    assert.equal(report.status, 'passed', JSON.stringify(report.errors));
    assert.equal(report.license, 'BSD-3-Clause');
    assert.ok(report.pack && report.pack.entryCount > 20);
    assert.equal(report.errors.length, 0);
});

test('verifyRelease catches mismatched expectedVersion cleanly', async () => {
    const report = await verifyRelease({expectedVersion: '99.99.99'});
    assert.equal(report.status, 'failed');
    assert.ok(report.errors.some(e => e.includes('99.99.99')));
});
