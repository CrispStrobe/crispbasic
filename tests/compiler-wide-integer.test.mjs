// SPDX-License-Identifier: BSD-3-Clause
// Native-profile compiled C against the native console reference.
import {createNativeSession} from '../index.mjs';
import {nativeOptions, target} from './native-test-target.mjs';
import {registerWideIntegerParity, restoredBindingCases, wideIntegerCases} from './compiler-wide-integer-cases.mjs';
// The fixed anchors were observed on binary64 hosts (WASM, native ARM64).
// An x87 host keeps the parity check against its own reference only.
registerWideIntegerParity({name: 'native', createSession: () => createNativeSession(nativeOptions()),
    fixtures: [...wideIntegerCases, ...restoredBindingCases], anchored: target.architecture !== 'x64'});
