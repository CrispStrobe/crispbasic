// SPDX-License-Identifier: BSD-3-Clause
import test from 'node:test';
import {discoverEmCorpus} from './fixtures/em-repository-corpus.mjs';

test('the EM22 repository admissions have fixed anchors and the refusals have source positions', async () => {
    await discoverEmCorpus('em22');
});
