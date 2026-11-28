// SPDX-License-Identifier: BSD-3-Clause
import {createNativeSession} from '../index.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {registerParserSyntax} from './parser-syntax-cases.mjs';
registerParserSyntax({name: 'native parser', createSession: () => createNativeSession(nativeOptions())});
