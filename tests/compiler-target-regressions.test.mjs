import {createNativeSession} from '../index.mjs';
import {nativeOptions} from './native-test-target.mjs';
import {registerCompilerTargetRegressions} from './compiler-target-regressions.mjs';
registerCompilerTargetRegressions({name: 'native', createSession: () => createNativeSession(nativeOptions())});
