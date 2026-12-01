// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const workflow=readFileSync(new URL('../workflows/sdl-macos-distribution.yml',import.meta.url),'utf8');
test('credentialed macOS distribution is a separate manual, environment-scoped artifact workflow',()=>{
    assert.match(workflow,/\bon:\s+workflow_dispatch:/);
    assert.doesNotMatch(workflow,/^  (?:push|pull_request|pull_request_target|workflow_run):/m);
    assert.match(workflow,/notarize:\s+description:[^\n]+\s+type: boolean\s+default: false/);
    assert.match(workflow,/environment: macos-distribution/);
    assert.match(workflow,/permissions:\s+contents: read/);
    assert.doesNotMatch(workflow,/contents: write|gh release|releases\/|softprops\/action-gh-release/);
    assert.match(workflow,/CRISP_BASIC_MACOS_NOTARIZE_PROFILE: ''\s+CRISP_BASIC_MACOS_NOTARIZE_KEYCHAIN: ''/);
    assert.match(workflow,/assert\.equal\(result\.distribution\.notarization\.status, 'Accepted'\)/);
    assert.match(workflow,/assert\.equal\(result\.distribution\.notarization\.stapled, true\)/);
    assert.match(workflow,/if: always\(\)\s+run: node \.github\/scripts\/configure-macos-distribution\.mjs --cleanup/);
    const uploads=workflow.slice(workflow.indexOf('name: Retain verified distribution'));
    assert.doesNotMatch(uploads,/\.p12|keychain-db|macos-signing-state|RUNNER_TEMP/);
});
