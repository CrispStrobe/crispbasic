// SPDX-License-Identifier: BSD-3-Clause
import {createNativeSession} from '../index.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {registerEvalParity} from './compiler-eval-cases.mjs';
await registerEvalParity({name: 'native', profile: 'native-bbcsdl', createSession: () => createNativeSession(nativeOptions())});
