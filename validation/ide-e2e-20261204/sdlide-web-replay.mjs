// SPDX-License-Identifier: BSD-3-Clause
// Headless replay of a prebuilt SDLIDE WASM binary using a pinned SDL web pack.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {isAbsolute, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const [application, runtimeDirectory, checkout] = process.argv.slice(2);
assert.ok(application && runtimeDirectory && checkout,
    'Usage: node sdlide-web-replay.mjs SDLIDE.wasm SDL_WEB_PACK BBCSDL_CHECKOUT');
const root = fileURLToPath(new URL('../..', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const lock = JSON.parse(await readFile(join(root, 'ide/upstream.lock.json'), 'utf8'));
const receipt = JSON.parse(await readFile(join(runtimeDirectory, 'build.json'), 'utf8'));
assert.equal(receipt.upstreamCommit, lock.bbcSDL.commit);
assert.ok(receipt.capabilities.compiledGraphics.revision >= 25);
const app = await readFile(application);
const routes = new Map([['/ide.wasm', ['application/wasm', app]]]);
for (const [file, route, type] of [
    [receipt.module, '/runtime.js', 'text/javascript'], [receipt.wasm, '/runtime.wasm', 'application/wasm']
]) {
    const bytes = await readFile(join(runtimeDirectory, file));
    assert.equal(sha256(bytes), receipt.files.find(entry => entry.path === file).sha256);
    routes.set(route, [type, bytes]);
}
for (const [folder, files] of [
    ['lib', ['DejaVuSans.ttf', 'DejaVuSansMono.ttf']],
    ['examples/tools', ['SDLIDE.bmp', 'SDLIDEdark.bmp']]
]) {
    for (const name of files) {
        const bytes = execFileSync('git', ['-C', checkout, 'show', `${lock.bbcSDL.commit}:${folder}/${name}`]);
        routes.set('/' + name, ['application/octet-stream', bytes]);
    }
}
const child = `<!doctype html><link rel="icon" href="data:,"><canvas id="canvas"></canvas>
<script src="/runtime.js"></script><script>
let runtime;
window.runBasic = async ({path, program, workspace}) => {
    runtime = await createCrispBasicSDL({
        canvas, arguments: [path], mainScriptUrlOrBlob: location.origin + '/runtime.js',
        locateFile: () => '/runtime.wasm',
        preRun: [module => {
            for (const [name, bytes] of [...Object.entries(workspace).map(([name, data]) =>
                ['/workspace/' + name, data]), [path, program]]) {
                module.FS.mkdirTree(name.slice(0, name.lastIndexOf('/')));
                module.FS.writeFile(name, bytes);
            }
            module.FS.writeFile('/program.bas', new TextEncoder().encode('10 CHAIN "' + path + '"\\r'));
            Object.assign(module.ENV, {
                CRISP_BASIC_SOURCE: '/program.bas', CRISP_BASIC_PROGRAM_PATH: path,
                CRISP_BASIC_CWD: '/workspace', CRISP_BASIC_BATCH: '1', CRISP_BASIC_CAPTURE_VDU: '1'
            });
        }]
    });
};
window.result = () => {
    if (!runtime?._crisp_sdl_finished()) return null;
    const start = runtime._crisp_sdl_output();
    const length = runtime._crisp_sdl_output_length();
    return {exitCode: runtime._crisp_sdl_exit_code(),
        output: new TextDecoder().decode(runtime.HEAPU8.slice(start, start + length))};
};
window.dispose = () => {
    if (!runtime) return;
    runtime._crisp_sdl_stop();
    runtime._crisp_sdl_dispose();
    runtime.PThread.terminateAllThreads();
};
</script>`;
const editor = `<!doctype html><link rel="icon" href="data:,"><canvas id="canvas" tabindex="0"></canvas>
<script src="/runtime.js"></script><script type="module">
import {createSDLStream} from '/src/sdl-stream.mjs';
import {createCompiledWasmSession} from '/src/compiled-wasm-session.mjs';
import {GRAPHICS_OPERATIONS} from '/src/graphics-protocol.mjs';
const binary = async path => new Uint8Array(await (await fetch(path)).arrayBuffer());
window.start = async ({saved, useChooser}) => {
    const workspace = {'demo.bbc': Uint8Array.from(saved)};
    for (const name of ['SDLIDE.bmp', 'SDLIDEdark.bmp']) workspace[name] = await binary('/' + name);
    const fonts = await Promise.all(['DejaVuSans.ttf', 'DejaVuSansMono.ttf'].map(async name =>
        [name, await binary('/' + name)]));
    let frame;
    const stream = await createSDLStream({
        canvas, workspace, commandLine: useChooser ? '' : 'demo.bbc',
        mainScriptUrlOrBlob: location.origin + '/runtime.js',
        locateFile: () => '/runtime.wasm',
        createModule: options => createCrispBasicSDL({...options, preRun: [...options.preRun, module => {
            module.FS.mkdirTree('/lib');
            for (const [name, bytes] of fonts) module.FS.writeFile('/lib/' + name, bytes);
        }]}),
        async onRun(program) {
            window.saved = [...program.workspace['demo.bbc']];
            frame = document.createElement('iframe');
            const loaded = new Promise(resolve => frame.addEventListener('load', resolve, {once: true}));
            frame.src = '/child';
            document.body.append(frame);
            await loaded;
            await frame.contentWindow.runBasic(program);
        }
    });
    const session = createCompiledWasmSession({timeoutMs: 120000});
    window.waits = 0;
    window.keys = [];
    window.chooserReady = false;
    let tail = '', listed = false;
    window.childResult = () => frame?.contentWindow.result?.();
    window.stop = async () => {
        try { await session.dispose(); }
        finally {
            try { frame?.contentWindow.dispose?.(); }
            finally { await stream.dispose(); }
        }
    };
    session.run(await binary('/ide.wasm'), {
        workspace,
        onStdout(bytes) {
            if (useChooser && !listed) {
                tail += new TextDecoder('latin1').decode(bytes);
                // The list box draws the name followed by CR/LF. The
                // spooled *DIR entry instead pads the name with spaces.
                listed = tail.includes('demo.bbc\\r\\n');
                tail = tail.slice(-'demo.bbc\\r\\n'.length);
            }
            return stream.write(bytes);
        },
        async onGraphics(operation, args, options) {
            const reply = await stream.request(operation, args, options);
            if (operation === GRAPHICS_OPERATIONS.WAIT) window.waits++;
            if (operation === GRAPHICS_OPERATIONS.INKEY && args[0] >= 0) {
                if (args[0] === 5 && listed) window.chooserReady = true;
                if (reply[0] >= 0) window.keys.push([reply[0], window.waits]);
            }
            return reply;
        }
    }).then(result => { window.failure = 'Editor exited with status ' + result.exitCode; })
        .catch(error => { window.failure = error.message; });
};
</script>`;
routes.set('/', ['text/html', editor]);
routes.set('/child', ['text/html', child]);

const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    let entry = routes.get(path);
    if (!entry && /^\/src\/(?:[\w-]+\/)*[\w-]+\.m?js$/.test(path)) {
        const module = join(root, path.slice(1));
        try { entry = ['text/javascript', await readFile(module)]; }
        catch (error) { if (error.code !== 'ENOENT') return response.writeHead(500).end(); }
    }
    response.writeHead(entry ? 200 : 404, {
        'Content-Type': entry?.[0] ?? 'text/plain', 'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin'
    });
    response.end(entry?.[1]);
});
const playwright = process.env.CRISP_BASIC_PLAYWRIGHT;
const {chromium} = await import(playwright && isAbsolute(playwright) ?
    pathToFileURL(playwright).href : playwright || 'playwright');
const executablePath = process.env.CRISP_BASIC_CHROMIUM || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const browser = await chromium.launch({headless: true, executablePath,
    args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
function program(text) {
    const line = Buffer.from(' "' + text + '"', 'ascii');
    return [...Buffer.concat([Buffer.of(line.length + 5, 10, 0, 0xf1), line,
        Buffer.of(13, 5, 20, 0, 0xe0, 13, 0, 255, 255)])];
}
async function replay(seed, key, keyCode, expected, useChooser = false) {
    const page = await browser.newPage({viewport: {width: 1100, height: 840}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
        if (response.status() >= 400) errors.push(`HTTP ${response.status()} for ${response.url()}`);
    });
    try {
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => typeof window.start === 'function', undefined, {timeout: 10000});
        await page.evaluate(options => window.start(options), {saved: seed, useChooser});
        const ready = async predicate => {
            await page.waitForFunction(predicate, undefined, {timeout: 30000});
            assert.equal(await page.evaluate(() => window.failure), undefined);
        };
        await ready(() => window.failure || window.waits >= 4);
        await page.locator('#canvas').focus();
        async function input(key, code, idle = true) {
            const start = await page.evaluate(() => window.keys.length);
            await page.keyboard.press(key, {delay: 100});
            await page.waitForFunction(({start, code, idle}) => {
                const seen = window.keys.slice(start).find(([value]) => value === code);
                return window.failure || seen && (!idle || window.waits >= seen[1] + 4);
            }, {start, code, idle}, {timeout: 30000});
            assert.equal(await page.evaluate(() => window.failure), undefined);
        }
        if (useChooser) {
            await input('Control+l', 12, false);
            await ready(() => window.failure || window.chooserReady);
            for (const char of 'demo.bbc') {
                await input(char === '.' ? 'Period' : char, char.charCodeAt(0), false);
            }
            await input('Enter', 13);
        }
        // SDLIDE drains the keyboard queue after cursor movement. Wait for
        // actual idle passes after each key before submitting the next input.
        await input('End', 131);
        await input('ArrowLeft', 136);
        await input(key, keyCode);
        await input('Control+s', 19);
        await input('F9', 153, false);
        await ready(() => window.failure || window.childResult());
        const {saved, child} = await page.evaluate(() => ({saved: window.saved, child: window.childResult()}));
        assert.deepEqual(saved, program(expected), 'saved tokenized bytes passed to the Run host');
        assert.deepEqual(child, {exitCode: 0, output: expected + '\r\n'});
        assert.deepEqual(errors, [], 'no browser page errors');
        return saved;
    } catch (error) {
        if (errors.length) throw new Error(errors.join('\n'), {cause: error});
        throw error;
    } finally {
        try { await page.evaluate(() => window.stop?.()); }
        finally { await page.close(); }
    }
}
try {
    await new Promise((ok, fail) => {
        server.once('error', fail);
        server.listen(0, '127.0.0.1', ok);
    });
    const initial = 'SDLIDE RUN OK';
    const inserted = await replay(program(initial), 'x', 120, initial + 'x');
    await replay(inserted, 'Backspace', 8, initial, true);
    console.log(JSON.stringify({browser: browser.version(), applicationSha256: sha256(app),
        runtimeSha256: receipt.files.find(file => file.path === receipt.wasm).sha256,
        verified: ['insert, save and Run', 'list and reopen saved file in Load dialog, Backspace, save and Run']}, null, 2));
} finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
}
