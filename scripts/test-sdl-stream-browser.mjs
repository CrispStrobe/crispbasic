#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Actual full SDL canvas, independent BASIC source, and compiled WASM producers.
import assert from 'node:assert/strict';
import test, {before, after} from 'node:test';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {dirname, isAbsolute, join, relative, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {compileSource} from '../src/compiler/index.mjs';
import {buildCompiledC} from '../src/compiler-targets.mjs';
import {prepareSource} from '../src/source.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pack = resolve(process.env.CRISP_BASIC_SDL_WEB_PACK || join(root, '.build/sdl-web'));
const artifacts = join(root, '.build/sdl-live-applications');
const engine = process.env.CRISPBASIC_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox', 'webkit'].includes(engine));
const headless = process.env.CRISPBASIC_BROWSER_HEADLESS ?? '1';
assert.ok(['0', '1'].includes(headless), 'CRISPBASIC_BROWSER_HEADLESS must be 0 or 1');
const digest = value => createHash('sha256').update(value).digest('hex');
const source = await readFile(join(root, 'examples/compiler/live-graphics.bas'), 'utf8');
const loopingSource = source.replace(/END\s*$/, 'PRINT ""\nREPEAT\nUNTIL FALSE\n');
const sourcePaths = ['scripts/test-sdl-stream-browser.mjs', 'examples/compiler/live-graphics.bas',
    'src/sdl-stream.mjs', 'src/compiled-wasm.mjs', 'src/compiled-wasm-worker.mjs',
    'src/compiled-wasm-session.mjs', 'sdl/vdu-stream.h', 'sdl/web-host.c', 'sdl/patch-web.mjs'];
const fingerprints = async () => Promise.all(sourcePaths.map(async path => {
    const bytes = await readFile(join(root, path)); return {path, bytes: bytes.length, sha256: digest(bytes)};
}));
const report = {schemaVersion: 1, suite: 'live-sdl-compiled-wasm', engine,
    node: process.version, startedAt: new Date().toISOString(), sourceInputs: await fingerprints(), tests: []};
let browser, server, origin, runtime, runtimeJS, runtimeWasm;
const records = [];
const headers = {'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Resource-Policy': 'same-origin'};
const anchors = [[500, 100], [80, 470], [300, 421], [450, 421]];
const anchorPixels = [[0, 0, 0, 255], [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]];

function verify(name, run) {
    records.push(name);
    test(`${engine}: ${name}`, {timeout: 60000}, async t => {
        const record = {name, status: 'running'};
        report.tests.push(record);
        try { await run(record, t); record.status = 'passed'; }
        catch (failure) { record.status = 'failed'; record.error = String(failure); throw failure; }
    });
}

async function buildApplications() {
    await mkdir(artifacts, {recursive: true});
    const fixtures = [];
    for (const target of ['wasm32-wasi', 'wasm32-brickwright']) {
        for (const [name, program] of [['graphics', source], ['looping', loopingSource]]) {
            const id = target + '-' + name;
            const generated = compileSource(program, {target, filename: 'live-graphics.bas'}).c;
            const paths = {source: join(artifacts, id + '.bas'), c: join(artifacts, id + '.c'),
                wasm: join(artifacts, id + '.wasm'), build: join(artifacts, id + '.build.json')};
            let reusable = false, wasm;
            try {
                const old = JSON.parse(await readFile(join(artifacts, id + '.identity.json'), 'utf8'));
                wasm = await readFile(paths.wasm);
                reusable = old.sourceSha256 === digest(program) && old.cSha256 === digest(generated) &&
                    old.wasmSha256 === digest(wasm) && await readFile(paths.c, 'utf8') === generated &&
                    await readFile(paths.source, 'utf8') === program;
            } catch (failure) { if (failure.code !== 'ENOENT') throw failure; }
            if (!reusable) {
                await writeFile(paths.source, program); await writeFile(paths.c, generated);
                const receipt = await buildCompiledC({target, sourcePath: paths.c, output: paths.wasm});
                await writeFile(paths.build, JSON.stringify(receipt, null, 2) + '\n');
                wasm = await readFile(paths.wasm);
            }
            const identity = {id, target, sourceSha256: digest(program), cSha256: digest(generated),
                wasmSha256: digest(wasm), wasmBytes: wasm.length};
            await writeFile(join(artifacts, id + '.identity.json'), JSON.stringify(identity, null, 2) + '\n');
            fixtures.push({...identity, paths});
        }
    }
    return fixtures;
}

const pageSource = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><button id="start">Start</button><canvas id="canvas" width="640" height="500"></canvas>
<script src="/runtime.js"></script><script type="module">
import {createSDLStream} from '/src/sdl-stream.mjs';
import {CompiledWasmSession} from '/src/compiled-wasm-session.mjs';
window.startLive=async options=>{
 window.stream=await createSDLStream({createModule:createCrispBasicSDL,canvas:document.getElementById('canvas'),
  mainScriptUrlOrBlob:location.origin+'/runtime.js',locateFile:()=>location.origin+'/runtime.wasm',capture:true,...options});
 return stream.state;
};
window.startCompiled=async(target,name='graphics')=>{
 window.session=new CompiledWasmSession({timeoutMs:15000}); window.outputCallbacks=0;window.producerDone=false;
 const wasm=new Uint8Array(await(await fetch('/'+target+'-'+name+'.wasm')).arrayBuffer());
 window.producer=session.run(wasm,{onStdout:async bytes=>{await stream.write(bytes);window.outputCallbacks++;}})
 .then(result=>{window.producerDone=true;return result;});
 window.producer.catch(()=>{});
};
document.getElementById('start').onclick=()=>startLive().catch(error=>{window.initializationError=String(error);});
window.ready=true;
</script>`;
const referencePage = `<!doctype html><link rel="icon" href="data:,"><button id="start">Start</button><canvas id="canvas" width="640" height="500"></canvas><script src="/runtime.js"></script><script>
document.getElementById('start').onclick=async()=>{
 try {
  const program=new Uint8Array(await(await fetch('/reference.bas')).arrayBuffer());
  const m=await createCrispBasicSDL({canvas:document.getElementById('canvas'),arguments:['/program.bas'],
   mainScriptUrlOrBlob:location.origin+'/runtime.js',locateFile:()=>location.origin+'/runtime.wasm',print:()=>{},printErr:()=>{},
   preRun:[m=>{m.FS.mkdirTree('/lib');m.FS.writeFile('/program.bas',program);
    m.ENV.CRISP_BASIC_SOURCE='/program.bas';m.ENV.CRISP_BASIC_BATCH='1';m.ENV.CRISP_BASIC_CAPTURE_VDU='1';}]});
  if(m._crisp_sdl_startup_failed())throw Error('reference initialization failed');
  const timer=setInterval(()=>{if(!m._crisp_sdl_finished())return;clearInterval(timer);
   const p=m._crisp_sdl_output(),n=m._crisp_sdl_output_length();
   window.reference={exitCode:m._crisp_sdl_exit_code(),output:Array.from(m.HEAPU8.slice(p,p+n))};},8);
 }catch(error){window.reference={error:String(error)};}
};</script>`;

before(async () => {
    const fixtures = await buildApplications();
    report.applications = fixtures.map(({paths, ...identity}) => identity);
    const receiptBytes = await readFile(join(pack, 'build.json'));
    runtime = JSON.parse(receiptBytes);
    assert.equal(runtime.capabilities.vduStream.version, 1);
    runtimeJS = await readFile(join(pack, runtime.module));
    runtimeWasm = await readFile(join(pack, runtime.wasm));
    for (const [name, bytes] of [[runtime.module, runtimeJS], [runtime.wasm, runtimeWasm]]) {
        const file = runtime.files.find(file => file.path === name);
        assert.equal(digest(bytes), file.sha256); assert.equal(bytes.length, file.bytes);
    }
    report.runtime = {upstreamCommit: runtime.upstreamCommit, compiler: runtime.compiler,
        receiptSha256: digest(receiptBytes), moduleSha256: digest(runtimeJS), wasmSha256: digest(runtimeWasm)};
    const routes = new Map([
        ['/', [Buffer.from(pageSource), 'text/html']], ['/reference', [Buffer.from(referencePage), 'text/html']],
        ['/reference.bas', [Buffer.from(prepareSource(source).numberedSource, 'latin1'), 'application/octet-stream']],
        ['/runtime.js', [runtimeJS, 'text/javascript']], ['/runtime.wasm', [runtimeWasm, 'application/wasm']]
    ]);
    async function addModules(directory) {
        for (const entry of await readdir(directory, {withFileTypes: true})) {
            const path = join(directory, entry.name);
            if (entry.isDirectory()) await addModules(path);
            else if (entry.name.endsWith('.mjs')) routes.set('/' + relative(root, path).replaceAll('\\', '/'),
                [await readFile(path), 'text/javascript']);
        }
    }
    await addModules(join(root, 'src'));
    for (const fixture of fixtures) routes.set('/' + fixture.id + '.wasm',
        [await readFile(fixture.paths.wasm), 'application/wasm']);
    server = createServer((request, response) => {
        const route = routes.get(new URL(request.url, 'http://localhost').pathname);
        response.writeHead(route ? 200 : 404, {...headers, 'Content-Type': route?.[1] || 'text/plain'});
        response.end(route?.[0] || 'Not found');
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    origin = `http://127.0.0.1:${server.address().port}`;
    const override = process.env.CRISP_BASIC_PLAYWRIGHT;
    const engines = await import(override && isAbsolute(override) ? pathToFileURL(override).href : override || 'playwright');
    const executablePath = process.env['CRISP_BASIC_' + engine.toUpperCase()];
    browser = await engines[engine].launch({headless: headless === '1',
        ...(executablePath ? {executablePath} : {}),
        ...(engine === 'chromium' ? {args: ['--no-sandbox', '--disable-dev-shm-usage',
            '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']} : {})});
    report.browserVersion = browser.version();
}, {timeout: 180000});

after(async () => {
    await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
    report.sourceInputsUnchanged = JSON.stringify(report.sourceInputs) === JSON.stringify(await fingerprints());
    report.expectedTests = records.length;
    report.completedAt = new Date().toISOString();
    report.passed = report.sourceInputsUnchanged && report.tests.length === records.length &&
        report.tests.every(record => record.status === 'passed');
    await mkdir(join(root, '.build'), {recursive: true});
    await writeFile(join(root, `.build/sdl-stream-${engine}.json`), JSON.stringify(report, null, 2) + '\n');
    assert.equal(report.passed, true, 'all live SDL tests must actually pass');
});

async function open(t, reference = false) {
    const context = await browser.newContext({viewport: {width: 1280, height: 1000}, deviceScaleFactor: 1});
    t.after(() => context.close());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', failure => errors.push(failure.message));
    await page.goto(origin + (reference ? '/reference' : '/'));
    if (!reference) await page.waitForFunction(() => window.ready);
    assert.equal(await page.evaluate(() => crossOriginIsolated), true);
    await page.locator('#start').click();
    await page.waitForFunction(reference ? () => window.reference : () => window.stream || window.initializationError);
    assert.equal(await page.evaluate(() => window.initializationError || window.reference?.error), undefined);
    t.after(() => assert.deepEqual(errors, [], 'no browser page errors'));
    return page;
}

async function pixelSnapshot(page, name) {
    await page.locator('#canvas').evaluate(canvas => Object.assign(canvas.style, {
        width: `${canvas.width}px`, height: `${canvas.height}px`, maxWidth: 'none', border: 'none',
        outline: 'none', padding: '0', margin: '0', display: 'block', position: 'fixed',
        left: '0', top: '0', boxSizing: 'content-box'}));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const png = await page.locator('#canvas').screenshot({animations: 'disabled'});
    await writeFile(join(artifacts, `${engine}-${name}.png`), png);
    return page.evaluate(async ({image, anchors}) => {
        const decoded = new Image(); decoded.src = 'data:image/png;base64,' + image; await decoded.decode();
        const surface = document.createElement('canvas'); surface.width = decoded.naturalWidth; surface.height = decoded.naturalHeight;
        const context = surface.getContext('2d'); context.drawImage(decoded, 0, 0);
        const rgba = context.getImageData(0, 0, surface.width, surface.height).data;
        return {width: surface.width, height: surface.height,
            sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', rgba))].map(x => x.toString(16).padStart(2, '0')).join(''),
            pixels: anchors.map(([x, y]) => [...rgba.slice((y * surface.width + x) * 4, (y * surface.width + x) * 4 + 4)])};
    }, {image: png.toString('base64'), anchors});
}

async function pixels(page, name) {
    // Byte consumption and browser presentation are separate events. Wait for
    // the real surface under a fixed deadline; all anchor and full-image
    // comparisons remain exact, including for a still-running producer.
    const deadline = Date.now() + 3000;
    let actual;
    do {
        actual = await pixelSnapshot(page, name);
        if (JSON.stringify(actual.pixels) === JSON.stringify(anchorPixels)) return actual;
        await page.waitForTimeout(30);
    } while (Date.now() < deadline);
    assert.deepEqual(actual.pixels, anchorPixels, 'SDL must actually present the expected colours');
    return actual;
}

for (const target of ['wasm32-wasi', 'wasm32-brickwright']) {
    verify(`${target} streams through SDL with exact source pixels and bytes`, async (record, t) => {
        const reference = await open(t, true);
        const expected = await reference.evaluate(() => window.reference);
        assert.equal(expected.exitCode, 0);
        const expectedPixels = await pixels(reference, target + '-reference');
        assert.deepEqual(expectedPixels.pixels, anchorPixels);
        assert.deepEqual([expectedPixels.width, expectedPixels.height], [640, 512]);
        const page = await open(t);
        await page.evaluate(target => startCompiled(target), target);
        const result = await page.evaluate(async () => {
            const application = await producer, display = await stream.close();
            await session.dispose();
            return {applicationExit: application.exitCode, stdout: [...application.stdout], stderr: [...application.stderr],
                displayExit: display.exitCode, displayed: [...display.output], callbacks: outputCallbacks, state: stream.state};
        });
        assert.equal(result.applicationExit, 0); assert.equal(result.displayExit, 0);
        assert.equal(result.state, 'completed'); assert.ok(result.callbacks > 0);
        assert.deepEqual(result.stderr, []);
        assert.deepEqual(result.stdout, expected.output); assert.deepEqual(result.displayed, expected.output);
        const actualPixels = await pixels(page, target + '-live');
        assert.deepEqual(actualPixels, expectedPixels);
        record.outputBytes = result.stdout.length; record.outputSha256 = digest(Buffer.from(result.stdout));
        record.canvas = actualPixels; record.callbacks = result.callbacks;
        await page.evaluate(() => stream.dispose());
    });
    verify(`${target} paints before a nonterminating producer finishes`, async (record, t) => {
        const page = await open(t);
        await page.evaluate(target => startCompiled(target, 'looping'), target);
        await page.waitForFunction(() => outputCallbacks > 0 && stream.output.length > 100, undefined, {timeout: 10000});
        assert.equal(await page.evaluate(() => producerDone), false);
        assert.equal(await page.evaluate(() => session.state), 'running');
        const snapshot = await pixels(page, target + '-before-producer-exit');
        assert.deepEqual(snapshot.pixels, anchorPixels);
        const cancelled = await page.evaluate(async () => {
            session.cancel(); let code;
            try { await producer; } catch (error) { code = error.code; }
            const result = await stream.close(); await session.dispose(); await stream.dispose();
            return {code, output: [...result.output], exitCode: result.exitCode, state: session.state};
        });
        assert.equal(cancelled.code, 'cancelled'); assert.equal(cancelled.exitCode, 0);
        assert.equal(cancelled.state, 'disposed');
        record.outputBytes = cancelled.output.length; record.canvasBeforeCompletion = snapshot;
    });
}

verify('binary fragments, all byte values, multiple ring wraps and owned snapshots', async (record, t) => {
    const page = await open(t);
    const result = await page.evaluate(async () => {
        const bytes = new Uint8Array(160000 + 256 * 6);
        for (let value = 0; value < 256; value++) bytes.set([19, 1, 16, value, 255 - value, value], 160000 + value * 6);
        let offset = 0;
        for (const length of [1, 2, 3, 5, 65531, 65535, bytes.length]) {
            const part = bytes.slice(offset, Math.min(bytes.length, offset + length));
            const pending = stream.write(part); part.fill(99); await pending; offset += part.length;
            if (offset === bytes.length) break;
        }
        const final = await stream.close();
        const equal = final.output.length === bytes.length && final.output.every((value, index) => value === bytes[index]);
        await stream.dispose();
        return {equal, bytes: final.bytesWritten, queue: stream.queuedBytes, state: stream.state,
            sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', final.output))].map(x => x.toString(16).padStart(2, '0')).join('')};
    });
    assert.equal(result.equal, true); assert.equal(result.bytes, 161536); assert.equal(result.queue, 0);
    assert.equal(result.state, 'disposed'); Object.assign(record, result);
});

verify('empty EOF and cancellation retain no decoder or producer activity', async (record, t) => {
    const page = await open(t);
    const result = await page.evaluate(async () => {
        const empty = await stream.close(); await stream.dispose();
        const canvas = document.createElement('canvas'); document.body.appendChild(canvas);
        const controller = new AbortController();
        const second = await startLive({canvas, signal: controller.signal});
        controller.abort(); let code;
        try { await stream.closed; } catch (error) { code = error.code; }
        await stream.dispose();
        return {empty: [...empty.output], emptyExit: empty.exitCode, second, code, final: stream.state};
    });
    assert.deepEqual(result.empty, []); assert.equal(result.emptyExit, 0);
    assert.equal(result.second, 'open'); assert.equal(result.code, 'cancelled'); assert.equal(result.final, 'disposed');
    Object.assign(record, result);
});
