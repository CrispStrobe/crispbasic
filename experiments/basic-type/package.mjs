// SPDX-License-Identifier: BSD-3-Clause
import {hostedPlugin} from './hosted-build.mjs';
import {build} from 'esbuild';
import {copyFileSync, cpSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

process.chdir(import.meta.dirname);
const dist = '../../.build/basic-type';
const hb = fileURLToPath(import.meta.resolve('harfbuzzjs'));
const shaperBuild = {
    bundle: true, format: 'esm', platform: 'browser',
    write: false, minify: true, external: ['module'],
    loader: {'.bas': 'text', '.ttf': 'binary', '.wasm': 'binary'},
    // Pass the bundled shaper to Emscripten so file:// works without fetch.
    plugins: [hostedPlugin, {
        name: 'offline-harfbuzz',
        setup(builder) {
            builder.onLoad({filter: /index\.mjs$/}, ({path}) => {
                if (path !== hb) return;
                const src = readFileSync(path, 'utf8');
                const init = 'init(await createHarfBuzz());';
                if (!src.includes(init)) throw new Error('Review harfbuzzjs initialization');
                return {contents: `import wasmBinary from './harfbuzz.wasm';\n`
                    + src.replace(init, 'init(await createHarfBuzz({wasmBinary}));')};
            });
        }
    }]
};
const {outputFiles} = await build({...shaperBuild, entryPoints: ['editor.mjs']});
const preview = await build({...shaperBuild, entryPoints: ['preview.mjs']});
writeFileSync(join(dist, 'preview.js'), preview.outputFiles[0].text);
const template = readFileSync('run.html', 'utf8')
    .replace('OUTPUT_ALPHABET', readFileSync(join(dist, 'output.woff2')).toString('base64'));
writeFileSync(join(dist, 'run.html'), template.replace('/* bundle */', () => outputFiles[0].text));
copyFileSync(join(dirname(hb), '../LICENSE'), join(dist, 'harfbuzzjs-LICENSE.txt'));
copyFileSync('HarfBuzz-LICENSE.txt', join(dist, 'HarfBuzz-LICENSE.txt'));
for (const name of ['index.html', 'standalone.html', 'cells.html', 'playground.js']) copyFileSync(name, join(dist, name));
const courier = await build({entryPoints: ['courier.mjs'], bundle: true, format: 'esm',
    platform: 'browser', write: false, minify: true});
writeFileSync(join(dist, 'courier.html'),
    readFileSync('courier.html', 'utf8').replace('/* bundle */', () => courier.outputFiles[0].text));
cpSync('examples', join(dist, 'examples'), {recursive: true});
copyFileSync('../../native/BBCSDL-LICENSE.txt', join(dist, 'BBCSDL-LICENSE.txt'));
cpSync('../../wasm/licenses', join(dist, 'wasm-licenses'), {recursive: true});

// The optional macOS command uses the same restricted runtime as the editor.
// Keep it local to the offline archive, independent of the installed font.
const runtimeDir = join(dist, 'runtime');
await build({
    entryPoints: {selection: 'selection.mjs', worker: '../../src/wasm-worker.mjs'},
    bundle: true, minify: true, platform: 'node', target: 'node22', format: 'esm',
    outdir: runtimeDir, outExtension: {'.js': '.mjs'}
});
for (const name of ['crispbasic.mjs', 'crispbasic.wasm'])
    copyFileSync(join('../../.build/wasm', name), join(runtimeDir, name));
