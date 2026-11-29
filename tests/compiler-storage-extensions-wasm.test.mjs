// SPDX-License-Identifier: BSD-3-Clause
import {createWasmSession} from '../index.mjs';
import {registerCompilerStorage} from './compiler-storage-cases.mjs';
import {registerCompilerStringArguments} from './compiler-string-arguments.mjs';
registerCompilerStorage({name:'binary64 storage extensions', numericProfile:'binary64', createSession: () => createWasmSession()});
registerCompilerStringArguments({name: 'WASM', numericProfile: 'binary64', createSession: () => createWasmSession()});
