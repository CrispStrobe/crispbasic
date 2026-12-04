// SPDX-License-Identifier: BSD-3-Clause
import {createWasmSession} from '../index.mjs';
import {registerCompilerElseTailContinuation} from './compiler-else-tail-continuation-cases.mjs';
registerCompilerElseTailContinuation({name: 'binary64', numericProfile: 'binary64', createSession: () => createWasmSession()});
