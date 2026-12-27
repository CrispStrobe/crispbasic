// SPDX-License-Identifier: BSD-3-Clause
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {crisplibRuntimeNotices} from '../../src/crisplib-json-package.mjs';

const root = new URL('../../', import.meta.url);
const wasmDir = new URL('.build/wasm/', root);
const workerPath = fileURLToPath(new URL('src/wasm-worker.mjs', root));
const moduleURL = bytes => 'data:text/javascript;base64,' + Buffer.from(bytes).toString('base64');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function buildRuntime() {
    const files = ['build.json', 'crispbasic.mjs', 'crispbasic.wasm'].map(name => new URL(name, wasmDir));
    const [receiptBytes, glue, wasm] = await Promise.all(files.map(file => readFile(file))).catch(error => {
        if (error.code === 'ENOENT') throw new Error('Missing hosted WASM build. Run npm run build:wasm.', {cause: error});
        throw error;
    });
    const receipt = JSON.parse(receiptBytes);
    if (sha256(glue) !== receipt.moduleSha256 || sha256(wasm) !== receipt.wasmSha256 || !WebAssembly.validate(wasm) ||
            !receipt.settings?.includes('-sFILESYSTEM=0') || !receipt.settings?.includes('-sDYNAMIC_EXECUTION=0')) {
        throw new Error('Hosted WASM runtime and its restricted build receipt must match. Run npm run build:wasm.');
    }
    const {outputFiles, metafile} = await build({
        absWorkingDir: fileURLToPath(root), entryPoints: [workerPath], bundle: true, minify: true,
        write: false, platform: 'browser', format: 'esm', external: ['node:worker_threads'],
        define: {process: 'undefined'}, metafile: true
    });
    // As in the offline Electron Starter, pass the bytes to Emscripten so
    // neither the module import nor WASM instantiation needs a server.
    const factory = 'import create from ' + JSON.stringify(moduleURL(glue)) + ';\n' +
        'const wasmBinary=Uint8Array.from(atob(' + JSON.stringify(wasm.toString('base64')) + '),c=>c.charCodeAt(0));\n' +
        'export default options=>create({...options,wasmBinary,locateFile:path=>path});';
    const runtime = {workerURL: moduleURL(outputFiles[0].contents), moduleURL: moduleURL(factory)};
    const notices = crisplibRuntimeNotices(wasm, receipt, fileURLToPath(wasmDir));
    const legal = notices.map(({name, bytes}) => `/*! ${name}\n${bytes.toString().replaceAll('*/', '* /')}\n*/`).join('\n');
    return {
        contents: legal + '\nexport default ' + JSON.stringify(runtime),
        watchFiles: [...files.map(file => fileURLToPath(file)), ...notices.map(notice => notice.sourcePath),
            ...Object.keys(metafile.inputs).map(path => fileURLToPath(new URL(path, root)))]
    };
}

export const hostedPlugin = {
    name: 'offline-crispbasic-hosted',
    setup(builder) {
        // The shared session selects the browser Worker before this import is needed.
        builder.onResolve({filter: /^node:worker_threads$/}, ({path}) => ({path, external: true}));
        builder.onResolve({filter: /^crispbasic-hosted:runtime$/}, ({path}) => ({path, namespace: 'hosted'}));
        builder.onLoad({filter: /.*/, namespace: 'hosted'}, buildRuntime);
    }
};
