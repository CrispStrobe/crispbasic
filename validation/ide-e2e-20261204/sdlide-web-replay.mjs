// SPDX-License-Identifier: BSD-3-Clause
// Headless replay of a prebuilt SDLIDE WASM binary using a pinned SDL web pack.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {isAbsolute, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const [application, runtimeDirectory, checkout, mode] = process.argv.slice(2);
assert.ok(application && runtimeDirectory && checkout && (!mode || mode === '--debug'),
    'Usage: node sdlide-web-replay.mjs SDLIDE.wasm SDL_WEB_PACK BBCSDL_CHECKOUT [--debug]');
const root = fileURLToPath(new URL('../..', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const lock = JSON.parse(await readFile(join(root, 'ide/upstream.lock.json'), 'utf8'));
const receipt = JSON.parse(await readFile(join(runtimeDirectory, 'build.json'), 'utf8'));
assert.equal(receipt.upstreamCommit, lock.bbcSDL.commit);
assert.ok(receipt.capabilities.compiledGraphics.revision >= 25);
if (mode) assert.equal(receipt.capabilities.interpreterDebug?.version, 3);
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
window.runBasic = async ({path, program, workspace}, environment) => {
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
            }, environment);
        }]
    });
    return runtime;
};
function output() {
    const start = runtime._crisp_sdl_output();
    const length = runtime._crisp_sdl_output_length();
    return new TextDecoder().decode(runtime.HEAPU8.slice(start, start + length));
}
window.result = () => {
    if (!runtime?._crisp_sdl_finished()) return null;
    return {exitCode: runtime._crisp_sdl_exit_code(), output: output()};
};
window.debugState = () => runtime && ({state: runtime._crisp_sdl_debug_state(),
    position: runtime._crisp_sdl_debug_position(), output: output()});
window.dispose = () => {
    if (!runtime) return;
    runtime._crisp_sdl_stop();
    runtime._crisp_sdl_dispose();
    runtime.PThread.terminateAllThreads();
};
</script>`;
const editor = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<style>
#editor { display:flex; align-items:flex-start; gap:20px }
#canvas { flex:none }
#variables { box-sizing:border-box; width:320px; font:14px system-ui,sans-serif; color:#20242a }
#variables h2 { font-size:17px; margin:0 0 12px }
#variable-scroll { max-height:560px; overflow:auto }
#variables table { border-collapse:collapse; width:100%; table-layout:fixed }
#variables th { background:#f3f5f7; position:sticky; top:0 }
#variables th:first-child { width:35% }
#variables td, #variables th { border-bottom:1px solid #dfe3e8; padding:6px; text-align:left }
#variables td { font-family:monospace; overflow-wrap:anywhere }
</style>
<main id="editor">
<canvas id="canvas" tabindex="0"></canvas>
<aside id="variables" aria-labelledby="variables-title" hidden>
  <h2 id="variables-title">Variables</h2>
  <p id="variable-status" role="status">Pause the program to inspect variables.</p>
  <div id="variable-scroll"><table id="variable-table" hidden>
    <thead><tr><th scope="col">Variable</th><th scope="col">Value</th></tr></thead>
    <tbody></tbody>
  </table></div>
</aside>
</main>
<script src="/runtime.js"></script><script type="module">
import {createSDLStream} from '/src/sdl-stream.mjs';
import {createCompiledWasmSession} from '/src/compiled-wasm-session.mjs';
import {GRAPHICS_OPERATIONS} from '/src/graphics-protocol.mjs';
import {createSDLIDEWebDebugger, prepareSDLIDEDebugProgram} from '/src/sdlide-web-debug.mjs';
const binary = async path => new Uint8Array(await (await fetch(path)).arrayBuffer());
const variableTable = document.querySelector('#variable-table');
const variableRows = variableTable.querySelector('tbody');
const variableStatus = document.querySelector('#variable-status');
function displayVariables(snapshot) {
    variableTable.hidden = !snapshot;
    variableStatus.hidden = Boolean(snapshot && !snapshot.limited);
    variableStatus.textContent = snapshot ? 'Showing a partial snapshot.' : 'Pause the program to inspect variables.';
    const isStatic = name => /^[@A-Z]%$/.test(name);
    const variables = [...(snapshot?.variables ?? [])].sort((a, b) =>
        Number(isStatic(a.name)) - Number(isStatic(b.name)) || a.name.localeCompare(b.name));
    variableRows.replaceChildren(...variables.map(({name, value}) => {
        const row = document.createElement('tr');
        row.insertCell().textContent = name;
        row.insertCell().textContent = value;
        return row;
    }));
}
window.start = async ({saved, useChooser, debug}) => {
    const workspace = {'demo.bbc': Uint8Array.from(saved)};
    for (const name of ['SDLIDE.bmp', 'SDLIDEdark.bmp']) workspace[name] = await binary('/' + name);
    const fonts = await Promise.all(['DejaVuSans.ttf', 'DejaVuSansMono.ttf'].map(async name =>
        [name, await binary('/' + name)]));
    const bridge = debug ? createSDLIDEWebDebugger({onVariables: displayVariables}) : null;
    if (bridge) document.querySelector('#variables').hidden = false;
    let frame, disconnect;
    const stream = await createSDLStream({
        canvas, workspace, commandLine: useChooser ? '' : 'demo.bbc',
        mainScriptUrlOrBlob: location.origin + '/runtime.js',
        locateFile: () => '/runtime.wasm',
        createModule: options => createCrispBasicSDL({...options, preRun: [...options.preRun, module => {
            module.FS.mkdirTree('/lib');
            for (const [name, bytes] of fonts) module.FS.writeFile('/lib/' + name, bytes);
        }]}),
        async onRun(program) {
            disconnect?.();
            frame?.contentWindow.dispose();
            frame?.remove();
            window.saved = [...program.workspace['demo.bbc']];
            const prepared = bridge && prepareSDLIDEDebugProgram(program);
            frame = document.createElement('iframe');
            const loaded = new Promise(resolve => frame.addEventListener('load', resolve, {once: true}));
            frame.src = '/child';
            document.body.append(frame);
            await loaded;
            const runtime = await frame.contentWindow.runBasic(
                prepared ? {...program, program: prepared.program} : program, prepared?.environment);
            if (prepared) disconnect = bridge.connect(runtime);
        }
    });
    const session = createCompiledWasmSession({timeoutMs: 120000});
    window.waits = 0;
    window.keys = [];
    window.menuPolls = 0;
    window.chooserReady = false;
    let tail = '', listed = false;
    window.childResult = () => frame?.contentWindow.result?.();
    window.childDebug = () => frame?.contentWindow.debugState?.();
    window.stop = async () => {
        try { await session.dispose(); }
        finally {
            try {
                disconnect?.();
                frame?.contentWindow.dispose?.();
            }
            finally { await stream.dispose(); }
        }
    };
    session.run(await binary('/ide.wasm'), {
        workspace, ...bridge?.editorOptions,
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
                if (args[0] === 4) window.menuPolls++;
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
function debugProgram(runToCursor) {
    const print = text => [0xf1, ...Buffer.from(' "' + text + '"')];
    const initial = [
        ...Buffer.from('A%=7:count%=42:wide%%=9007199254740992:wide%%+=1:speed#=3.25:label$="alpha"+'),
        0xbd, ...Buffer.from('1+"<tag>":'),
        0xde, ...Buffer.from(' samples%(2):'),
        0xde, ...Buffer.from(' record{value%}:'),
        ...print('before')
    ];
    const lines = [
        [10, initial], [20, [0xf2, ...Buffer.from('sub')]],
        [30, print('after')], [40, [0xfc, 0x88]], [50, print('unreached')], [60, [0xe0]],
        [100, [0xdd, 0xf2, ...Buffer.from('sub')]],
        [110, [...Buffer.from('count%=43:'), ...print('nested')]], [120, [0xe1]]
    ];
    return [...lines.filter(([, body]) => !runToCursor || body[0] !== 0xfc)
        .flatMap(([number, body]) => [body.length + 4, number, 0, ...body, 13]), 0, 255, 255];
}

async function replayDebugger(runToCursor = false) {
    const page = await browser.newPage({viewport: {width: 1340, height: 840}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => typeof window.start === 'function', undefined, {timeout: 10000});
        await page.evaluate(saved => window.start({saved, debug: true}), debugProgram(runToCursor));
        const canvas = page.locator('#canvas');
        const ready = async predicate => {
            await page.waitForFunction(predicate, undefined, {timeout: 30000});
            assert.equal(await page.evaluate(() => window.failure), undefined);
        };
        async function runMenu(row) {
            const {x, y} = await canvas.boundingBox();
            const polls = await page.evaluate(() => window.menuPolls);
            await page.mouse.click(x + 253, y + 14, {delay: 260});
            await page.waitForFunction(previous => window.failure || window.menuPolls > previous, polls,
                {timeout: 30000});
            await page.mouse.move(x + 284, y + row);
            await page.waitForTimeout(380);
            await page.mouse.click(x + 284, y + row, {delay: 260});
        }
        async function paused(output, previous = -1) {
            try {
                await page.waitForFunction(previous => {
                    const child = window.childDebug();
                    return window.failure || window.childResult() || child?.state === 2 && child.position > previous;
                }, previous, {timeout: 30000});
            } catch (cause) {
                const state = await page.evaluate(() => ({failure: window.failure, child: window.childDebug(),
                    result: window.childResult(), menuPolls: window.menuPolls}));
                throw new Error('Debugger did not pause. ' + JSON.stringify(state), {cause});
            }
            const state = await page.evaluate(() => ({failure: window.failure, child: window.childDebug(),
                result: window.childResult()}));
            assert.equal(state.failure, undefined);
            assert.equal(state.result, null, 'debug child should still be paused');
            assert.equal(state.child.output, output);
            // Wait for SDLIDE's timer to read the child's new status.
            const waits = await page.evaluate(() => window.waits);
            await page.waitForFunction(previous => window.failure || window.waits > previous + 4, waits,
                {timeout: 30000});
            return page.evaluate(() => window.childDebug().position);
        }
        async function variables(expected) {
            try {
                await page.waitForFunction(expected => {
                    const rows = new Map(Array.from(document.querySelectorAll('#variable-table tbody tr'),
                        row => [row.cells[0].textContent, row.cells[1].textContent]));
                    return Object.entries(expected).every(([name, value]) => rows.get(name) === value);
                }, expected, {timeout: 10000});
            } catch (cause) {
                const seen = await page.locator('#variable-table tbody').innerText();
                throw new Error('Inspector values did not match. Rows shown:\n' + seen, {cause});
            }
        }
        await ready(() => window.failure || window.waits >= 4);
        await canvas.focus();
        if (runToCursor) {
            for (let i = 0; i < 2; i++) {
                const start = await page.evaluate(() => window.keys.length);
                await page.keyboard.press('ArrowDown', {delay: 120});
                await page.waitForFunction(start => {
                    const seen = window.keys.slice(start).find(([key]) => key === 138);
                    return window.failure || seen && window.waits > seen[1] + 4;
                }, start, {timeout: 30000});
            }
            await page.keyboard.press('F6', {delay: 120});
            const position = await paused('before\r\nnested\r\n');
            await variables({'count%': '43'});
            await page.keyboard.press('F8', {delay: 120});
            await ready(() => window.failure || window.childResult());
            assert.deepEqual(await page.evaluate(() => window.childResult()),
                {exitCode: 0, output: 'before\r\nnested\r\nafter\r\nunreached\r\n'});
            assert.deepEqual(errors, [], 'no browser page errors');
            return position;
        }
        const start = await page.evaluate(() => window.keys.length);
        await page.keyboard.press('Control+b', {delay: 140});
        await page.waitForFunction(start => {
            const seen = window.keys.slice(start).find(([key]) => key === 2);
            return window.failure || seen && window.waits > seen[1] + 4;
        }, start, {timeout: 30000});
        await runMenu(60);
        const entry = await paused('before\r\n');
        await variables({'A%': '7', 'count%': '42', 'wide%%': '9007199254740993', 'speed#': '3.25',
            'label$': '"alpha\\x01<tag>"', 'samples%()': '<array>', 'record{}': '<structure>'});
        await page.keyboard.press('F5', {delay: 120});
        const over = await paused('before\r\nnested\r\n', entry);
        await variables({'count%': '43'});
        await page.keyboard.press('F7', {delay: 120});
        const into = await paused('before\r\nnested\r\nafter\r\n', over);
        await page.keyboard.press('F8', {delay: 120});
        const resumed = await paused('before\r\nnested\r\nafter\r\n', into);
        await runMenu(98);
        await ready(() => window.failure || window.childResult());
        assert.deepEqual(await page.evaluate(() => window.childResult()),
            {exitCode: 0, output: 'before\r\nnested\r\nafter\r\n'});
        await page.locator('#variable-table').waitFor({state: 'hidden'});
        assert.deepEqual(errors, [], 'no browser page errors');
        return [entry, over, into, resumed];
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
    let verified, positions;
    if (mode) {
        positions = {breakpoint: await replayDebugger(), runToCursor: await replayDebugger(true)};
        verified = ['Toggle Breakpoint, variable inspector, Step Over, Step Into, Continue and Stop',
            'Run to Cursor, variable inspector and Continue'];
    } else {
        const initial = 'SDLIDE RUN OK';
        const inserted = await replay(program(initial), 'x', 120, initial + 'x');
        await replay(inserted, 'Backspace', 8, initial, true);
        verified = ['insert, save and Run', 'list and reopen saved file in Load dialog, Backspace, save and Run'];
    }
    console.log(JSON.stringify({browser: browser.version(), applicationSha256: sha256(app),
        runtimeSha256: receipt.files.find(file => file.path === receipt.wasm).sha256,
        verified, positions}, null, 2));
} finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
}
