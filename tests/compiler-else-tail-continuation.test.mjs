// SPDX-License-Identifier: BSD-3-Clause
import {createNativeSession} from '../index.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {registerCompilerElseTailContinuation} from './compiler-else-tail-continuation-cases.mjs';
registerCompilerElseTailContinuation({name: 'native', createSession: () => createNativeSession(nativeOptions())});
