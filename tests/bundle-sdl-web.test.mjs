import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs, {mkdtemp, mkdir, open, readFile, readdir, rm, symlink, truncate, writeFile} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {basename, join, posix, win32} from 'node:path';
import {Script} from 'node:vm';
import {bundleSDLWeb} from '../src/bundle-sdl-web.mjs';
import {isFileWithinDirectory} from '../src/bundle-paths.mjs';
import {renderSDLWebPage, renderSDLWebPageChunks} from '../src/bundle-sdl-web-page.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('runtime containment follows POSIX and Windows drive/UNC path boundaries', () => {
    const cases = [
        [posix, '/packs/runtime', '/packs/runtime/runtime.wasm', true],
        [posix, '/packs/runtime', '/packs/runtime/..cache/runtime.wasm', true],
        [posix, '/packs/runtime', '/packs/runtime-copy/runtime.wasm', false],
        [posix, '/packs/runtime', '/packs/runtime/../runtime.wasm', false],
        [posix, '/packs/runtime', '/packs/runtime', false],
        [win32, 'C:\\packs\\runtime', 'C:\\packs\\runtime\\runtime.wasm', true],
        [win32, 'C:\\packs\\runtime', 'c:\\PACKS\\RUNTIME\\..cache\\runtime.wasm', true],
        [win32, 'C:\\packs\\runtime', 'C:\\packs\\runtime-copy\\runtime.wasm', false],
        [win32, 'C:\\packs\\runtime', 'C:\\packs\\runtime\\..\\runtime.wasm', false],
        [win32, 'C:\\packs\\runtime', 'C:\\packs\\runtime', false],
        [win32, 'C:\\packs\\runtime', 'D:\\packs\\runtime\\runtime.wasm', false],
        [win32, '\\\\server\\share\\runtime', '\\\\server\\share\\runtime\\runtime.wasm', true],
        [win32, '\\\\server\\share\\runtime', '\\\\server\\other\\runtime\\runtime.wasm', false]
    ];
    for (const [paths, directory, filename, expected] of cases)
        assert.equal(isFileWithinDirectory(directory, filename, paths), expected, filename);
});
async function setup(t) {
    const dir = await mkdtemp(join(tmpdir(), 'crisp-sdl-web-test-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const pack = join(dir, 'runtime');
    await mkdir(pack);
    const contents = new Map([
        ['runtime.js', Buffer.from('function createCrispBasicSDL(){};var mainScriptUrlOrBlob;')],
        ['runtime.wasm', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])],
        ['notice.txt', Buffer.from('BBCSDL test notice: <original> ©', 'latin1')]
    ]);
    for (const [path, bytes] of contents) await writeFile(join(pack, path), bytes);
    const receipt = {
        schemaVersion: 1, hostABI: 1, format: 'crispbasic-sdl-web-runtime', backend: 'bbcsdl-sdl-wasm',
        upstreamCommit: 'test-pin', module: 'runtime.js', wasm: 'runtime.wasm',
        files: [...contents].map(([path, bytes]) => ({path, bytes: bytes.length, sha256: sha(bytes)})),
        notices: [{name: 'BBCSDL', path: 'notice.txt'}], assets: [],
        capabilities: {graphics: true, sound: true}, limitations: ['Test runtime only']
    };
    const save = () => writeFile(join(pack, 'build.json'), JSON.stringify(receipt));
    await save();
    const filename = join(dir, 'program.bas'), output = join(dir, 'program.html');
    await writeFile(filename, 'PRINT "hello"\nEND\n');
    return {dir, pack, filename, output, contents, receipt, save};
}

test('full SDL page embeds bytes, escapes source and title, and preserves notices', async t => {
    const {dir, pack, filename, output} = await setup(t);
    const asset = join(dir, 'input.bin');
    await writeFile(asset, Buffer.from([0, 13, 10, 255]));
    const source = 'PRINT "</script><script>bad()</script>é"\nEND';
    const result = await bundleSDLWeb(source, {filename, output, runtimePack: pack,
        title: '<unsafe & "title">', assets: [{source: asset, path: 'data/input.bin'}]});
    assert.equal(result.profile, 'sdl');
    const html = await readFile(output, 'utf8');
    assert.match(html, /&lt;unsafe &amp; &quot;title&quot;&gt;/);
    assert.ok(!html.includes('<script>bad()'));
    const payload = JSON.parse(html.match(/id="crispbasic-sdl-payload">([\s\S]*?)<\/script>/)[1]);
    assert.equal(Buffer.from(payload.program, 'base64').toString('latin1'), '1 PRINT "</script><script>bad()</script>é"\n2 END\n');
    assert.deepEqual(Buffer.from(payload.resources[0].data, 'base64'), Buffer.from([0, 13, 10, 255]));
    assert.match(payload.metadata.notices[0].text, /©/);
    assert.equal(payload.metadata.execution.networkAssets, false);
    assert.equal(payload.metadata.execution.captureDefault, false);
    const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
    assert.doesNotThrow(() => new Script(script));
});

test('large SDL web assets stream in bounded chunks with the exact published digest', async t => {
    const {dir, pack, filename, output} = await setup(t);
    const bytes = Buffer.alloc(3 * 48 * 1024 + 2);
    for (let index = 0; index < bytes.length; index++) bytes[index] = index % 251;
    const asset = join(dir, 'input.bin');
    await writeFile(asset, bytes);
    const result = await bundleSDLWeb('END', {filename, output, runtimePack: pack,
        assets: [{source: asset, path: 'input.bin'}]});
    const file = await readFile(output);
    assert.equal(result.bytes, file.length);
    assert.equal(result.sha256, sha(file));
    const html = file.toString('utf8');
    const payload = JSON.parse(html.match(/id="crispbasic-sdl-payload">([\s\S]*?)<\/script>/)[1]);
    assert.equal(payload.resources[0].data, bytes.toString('base64'));

    const chunks = [...renderSDLWebPageChunks({...payload, resources: [{...payload.resources[0], data: bytes}]}, 'program.bas')];
    assert.ok(chunks.every(chunk => Buffer.byteLength(chunk) <= 64 * 1024));
    assert.ok(chunks.length <= 8, 'small inline fragments are combined before writing');
    assert.equal(chunks.join(''), html);
});

test('SDL web input limits protect existing output and reject non-regular assets', async t => {
    const {dir, pack, filename, output} = await setup(t);
    const asset = join(dir, 'input.bin');
    await writeFile(output, 'keep');
    await writeFile(asset, '');
    const options = {filename, output, runtimePack: pack, overwrite: true,
        assets: [{source: asset, path: 'input.bin'}]};
    const limit = 128 * 1024 * 1024;
    await truncate(asset, limit);
    await assert.rejects(bundleSDLWeb('END', options), /Embedded SDL web inputs exceed 128 MiB/);
    await truncate(asset, limit + 1);
    await assert.rejects(bundleSDLWeb('END', options), /Expected a regular file of at most/);
    await assert.rejects(bundleSDLWeb('END', {...options, assets: [{source: dir, path: 'input.bin'}]}),
        error => /Expected a regular file/.test(error.message) || error.code === 'EISDIR');
    assert.equal(await readFile(output, 'utf8'), 'keep');
});

test('SDL web packaging rejects an asset that changes size after its file handle is checked', async t => {
    const {dir, pack, filename, output} = await setup(t);
    const asset = join(dir, 'input.bin');
    await writeFile(asset, 'data');
    const handle = await open(asset);
    const prototype = Object.getPrototypeOf(handle);
    await handle.close();
    const read = prototype.read;
    let changedSize;
    t.mock.method(prototype, 'read', async function (buffer, offset, length, position) {
        if (buffer.length === 4 && position === 0) await truncate(asset, changedSize);
        return read.call(this, buffer, offset, length, position);
    });
    for (changedSize of [2, 6]) {
        await writeFile(asset, 'data');
        await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack,
            assets: [{source: asset, path: 'input.bin'}]}), /SDL web input changed size during read/);
        await assert.rejects(readFile(output), {code: 'ENOENT'});
    }
});

test('runtime asset aliases count separately against the SDL web embedding budget', async t => {
    const {pack, filename, output, receipt, save} = await setup(t);
    const name = 'asset.bin', bytes = Buffer.alloc(1024 * 1024, 65);
    await writeFile(join(pack, name), bytes);
    receipt.files.push({path: name, bytes: bytes.length, sha256: sha(bytes)});
    const aliases = count => Array.from({length: count}, (_, index) => ({file: name, path: 'data/copy-' + index}));
    receipt.assets = aliases(2);
    await save();
    const options = {filename, output, runtimePack: pack, overwrite: true};
    const first = await bundleSDLWeb('END', options);
    const html = await readFile(output, 'utf8');
    const payload = JSON.parse(html.match(/id="crispbasic-sdl-payload">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(payload.resources.map(asset => asset.path), ['data/copy-0', 'data/copy-1']);
    assert.ok(payload.resources.every(asset => Buffer.from(asset.data, 'base64').equals(bytes)));

    receipt.assets = aliases(128);
    await save();
    await assert.rejects(bundleSDLWeb('END', options), /Embedded SDL web inputs exceed 128 MiB/);
    assert.equal(sha(await readFile(output)), first.sha256);
});

test('runtime integrity and required BBCSDL notice are enforced', async t => {
    const {pack, filename, output, contents, receipt, save} = await setup(t);
    await writeFile(join(pack, 'runtime.wasm'), Buffer.from('corrupt'));
    await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack}), /SHA-256|size mismatch/);
    await writeFile(join(pack, 'runtime.wasm'), contents.get('runtime.wasm'));
    receipt.notices = [];
    await save();
    await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack}), /BBCSDL notice/);
});

test('virtual resource paths reject traversal, reserved roots and collisions', async t => {
    const {dir, pack, filename, output} = await setup(t);
    const asset = join(dir, 'data.bin');
    await writeFile(asset, 'data');
    for (const path of ['../escape', '/absolute', 'a//b', 'a/./b', 'a\\b', 'program.bas', 'usr/hidden']) {
        await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack,
            assets: [{source: asset, path}]}), undefined, path);
    }
    for (const paths of [['data', 'data'], ['data', 'data/nested'], ['data/nested', 'data']]) {
        await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack,
            assets: paths.map(path => ({source: asset, path}))}), /Duplicate|conflicting/);
    }
    const missing = join(dir, 'missing.bin');
    await assert.rejects(
        bundleSDLWeb('END', {filename, output, runtimePack: pack,
            assets: [{source: asset, path: 'data/nested/deeper/file'}, {source: missing, path: 'data/nested'}]}),
        /Duplicate or conflicting virtual asset path: data\/nested/
    );
    await bundleSDLWeb('END', {filename, output, runtimePack: pack,
        assets: ['data', 'data-extra/nested', 'data-extra/other'].map(path => ({source: asset, path}))});
});

test('atomic output never replaces an existing file or any aliased input accidentally', async t => {
    const {dir, pack, filename, output} = await setup(t);
    await writeFile(output, 'keep');
    await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack}), /already exists/);
    assert.equal(await readFile(output, 'utf8'), 'keep');
    const alias = join(dir, 'alias.html');
    await symlink(filename, alias);
    await assert.rejects(bundleSDLWeb('END', {filename, output: alias, runtimePack: pack, overwrite: true}), /must not overwrite/);
    await assert.rejects(bundleSDLWeb('END', {filename, output: join(pack, 'runtime.js'), runtimePack: pack, overwrite: true}), /must not overwrite/);
    assert.equal(await readFile(filename, 'utf8'), 'PRINT "hello"\nEND\n');
});

test('SDL web detects output aliases before opening payload files', async t => {
    const {dir, pack, filename} = await setup(t);
    const asset = join(dir, 'input.bin');
    await writeFile(asset, 'keep');
    await rm(join(pack, 'runtime.js'));
    for (const output of [filename, join(pack, 'build.json'), join(pack, 'notice.txt'), asset]) {
        const original = await readFile(output);
        await assert.rejects(bundleSDLWeb('END', {
            filename, output, runtimePack: pack, overwrite: true, assets: [{source: asset, path: 'input.bin'}]
        }), /must not overwrite/);
        assert.deepEqual(await readFile(output), original);
    }
});

test('SDL web rechecks output aliases after staging the HTML', {
    skip: process.platform === 'win32' ? 'POSIX symlink fixture' : false
}, async t => {
    const {dir, pack, filename, output} = await setup(t);
    const asset = join(dir, 'input.bin');
    const data = Buffer.from('retained input data');
    await writeFile(asset, data);
    const write = fs.writeFile;
    const mock = t.mock.method(fs, 'writeFile', async (path, ...args) => {
        await write(path, ...args);
        if (basename(path) === 'artifact.html') await symlink(asset, output);
    });
    syncBuiltinESMExports();
    try {
        await assert.rejects(bundleSDLWeb('END', {
            filename, output, runtimePack: pack, overwrite: true, assets: [{source: asset, path: 'input.bin'}]
        }), /must not overwrite/);
    } finally {
        mock.mock.restore();
        syncBuiltinESMExports();
    }
    assert.deepEqual(await readFile(output), data);
    assert.deepEqual(await readFile(asset), data);
    assert.ok(!(await readdir(dir)).some(path => path.startsWith('.crispbasic-sdl-web-')));
});

test('runtime receipt paths cannot escape their pack through traversal or symlinks', async t => {
    const {dir, pack, filename, output, receipt, save} = await setup(t);
    const external = join(dir, 'outside.js');
    await writeFile(external, 'function createCrispBasicSDL(){};var mainScriptUrlOrBlob;');
    await rm(join(pack, 'runtime.js'));
    await symlink(external, join(pack, 'runtime.js'));
    await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack}), /escapes/);
    receipt.files[0].path = '../outside.js';
    await save();
    await assert.rejects(bundleSDLWeb('END', {filename, output, runtimePack: pack}), /path/);
});

function audioPage({startupFailed = false, preRunFailure = false, legacy = false, finished = false,
    outputBytes = [], lifecycle = false, onFactoryReady, loadScript = true, writeKey = () => 1,
    embedded = {}, nativeDecoder = false} = {}) {
    const payload = {metadata: {limitations: [], notices: []}, module: '', wasm: '', program: '', resources: [], ...embedded};
    const events = [], contexts = [], elements = new Map(), pageEvents = new Map();
    let factoryAudio, factoryOptions, parsedPayload, threadStops = 0, initialized = false, timer, captureBroken = false;
    const signal = lifecycle ? new Int32Array(new SharedArrayBuffer(4)) : null;
    const calls = [], decodedLengths = [], urls = [], revoked = [], downloads = [];
    const blobs = new Map(), clicks = new Map();
    const mounted = new Map(), decodeCalls = [];
    const timeouts = new Map();
    let scriptsRemoved = 0, nextTimeout = 0;
    const callC = (name, value) => {
        calls.push(name);
        assert.ok(initialized, 'C exports cannot be called before runtime initialization');
        return value;
    };
    const module = {_crisp_sdl_output_length: () => {
        callC('output_length');
        if (captureBroken) throw new Error('test capture export failure');
        return outputBytes.length;
    },
        _crisp_sdl_output: () => callC('output', 0), HEAPU8: new Uint8Array(outputBytes),
        _crisp_sdl_startup_failed: () => callC('startup_failed', Number(startupFailed)),
        _crisp_sdl_exit_code: () => callC('exit_code', startupFailed ? 7 : 0),
        _crisp_sdl_output_overflow: () => callC('output_overflow', 0),
        _crisp_sdl_finished: () => callC('finished', Number(finished)),
        _crisp_sdl_write_key: byte => writeKey(byte),
        _crisp_sdl_stop: () => { callC('stop'); events.push('stop'); },
        PThread: {terminateAllThreads: () => { threadStops++; events.push('threads'); }},
        FS: {mkdirTree() {}, writeFile(path, bytes, options) {
            if (preRunFailure) throw new Error('test asset failure');
            mounted.set(path, {bytes: [...bytes], canOwn: options?.canOwn});
        }}, ENV: {}};
    if (!legacy) module._crisp_sdl_dispose = () => { callC('dispose'); events.push('dispose'); };
    if (signal) {
        module.HEAPU8 = new Uint8Array(signal.buffer);
        module._crisp_sdl_stream_lifecycle_address = () => 0;
    }
    const element = id => {
        if (!elements.has(id)) elements.set(id, {textContent: id === 'crispbasic-sdl-payload' ? JSON.stringify(payload) : '',
            get firstChild() { return {appendData: text => { this.textContent += text; }}; },
            addEventListener(type, callback) { if (type === 'click') clicks.set(id, callback); }, focus() {}});
        return elements.get(id);
    };
    class AudioContext {
        constructor() { events.push('create'); this.state = 'suspended'; contexts.push(this); }
        resume() { events.push('resume'); this.state = 'running'; return Promise.resolve(); }
        close() { events.push('close'); this.state = 'closed'; return Promise.resolve(); }
    }
    const window = {AudioContext};
    const document = {getElementById: element, createElement: tag => tag === 'a' ? {
        click() { downloads.push({name: this.download, blob: blobs.get(this.href)}); }
    } : {remove() { scriptsRemoved++; }},
        addEventListener() {}, removeEventListener() {},
        head: {appendChild(script) { if (loadScript) queueMicrotask(() => script.onload?.()); }}};
    const script = renderSDLWebPage(payload, 'Audio lifecycle').match(/<script>\n([\s\S]*?)<\/script>/)[1];
    class PageBytes extends Uint8Array {}
    PageBytes.fromBase64 = nativeDecoder ? value => {
        decodeCalls.push('native');
        return new Uint8Array(Buffer.from(value, 'base64'));
    } : undefined;
    new Script(script).runInNewContext({window, document, crossOriginIsolated: true, SharedArrayBuffer,
        JSON: {parse(text) { parsedPayload = JSON.parse(text); return parsedPayload; }},
        Uint8Array: PageBytes, Blob, atob(value) { decodeCalls.push('fallback'); return atob(value); }, URL: {
            createObjectURL(blob) { const url = 'blob:runtime-' + urls.length; urls.push(url); blobs.set(url, blob); return url; },
            revokeObjectURL(url) { revoked.push(url); blobs.delete(url); }
        },
        TextDecoder: class extends TextDecoder {
            decode(bytes) { decodedLengths.push(bytes.length); return super.decode(bytes); }
        },
        setInterval: callback => { timer = callback; return 1; }, clearInterval() {},
        setTimeout(callback) { timeouts.set(++nextTimeout, callback); return nextTimeout; },
        clearTimeout(id) { timeouts.delete(id); },
        addEventListener: (name, callback) => pageEvents.set(name, callback),
        createCrispBasicSDL: async options => {
            factoryOptions = options;
            events.push('factory'); factoryAudio = options.SDL2?.audioContext;
            for (const preRun of options.preRun) preRun(module);
            initialized = true;
            options.onRuntimeInitialized();
            if (onFactoryReady) await onFactoryReady(options);
            return module;
        }});
    return {api: window.crispbasicSDL, contexts, events, calls, pageEvents, decodedLengths, urls, revoked, tick: () => timer(),
        mounted, decodeCalls,
        get retainedPayloadFields() { return Object.keys(parsedPayload); },
        get payloadText() { return element('crispbasic-sdl-payload').textContent; },
        get runtimeOptions() { return factoryOptions; },
        getBlob(url) { return blobs.get(url); },
        download() { clicks.get('download')(); return downloads.at(-1); },
        get scriptsRemoved() { return scriptsRemoved; },
        get waitingInput() { return timeouts.size; },
        retryInput() {
            for (const [id, callback] of [...timeouts]) {
                timeouts.delete(id);
                callback();
            }
        },
        complete() {
            finished = true;
            Atomics.add(signal, 0, 1);
            return Atomics.notify(signal, 0, 1);
        },
        get polling() { return Boolean(timer); },
        get lifecycleGeneration() { return Atomics.load(signal, 0); },
        publish(bytes) { outputBytes = bytes; module.HEAPU8 = new Uint8Array(bytes); },
        get preview() { return element('output').textContent; },
        failCapture: () => { captureBroken = true; }, abort: message => factoryOptions.onAbort(message),
        get factoryAudio() { return factoryAudio; }, get threadStops() { return threadStops; }};
}

test('embedded SDL assets keep every byte with native and fallback Base64 decoding', async () => {
    const bytes = Array.from({length: 256}, (_, index) => index);
    const data = Buffer.from(bytes).toString('base64');
    const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
    for (const nativeDecoder of [true, false]) {
        const page = audioPage({embedded: {
            wasm: wasm.toString('base64'), program: data, resources: [{path: 'data/input.bin', data}]
        }, nativeDecoder});
        assert.equal(page.payloadText, '');
        const completion = page.api.run();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(page.api.status, 'running');
        assert.deepEqual(page.retainedPayloadFields, ['metadata']);
        assert.deepEqual(page.decodeCalls, Array(4).fill(nativeDecoder ? 'native' : 'fallback'));
        for (const path of ['/program.bas', '/data/input.bin']) {
            assert.deepEqual(page.mounted.get(path), {bytes, canOwn: true});
        }
        assert.ok(!Object.hasOwn(page.runtimeOptions, 'wasmBinary'), 'the factory receives only the Wasm URL');
        const blob = page.getBlob(page.runtimeOptions.locateFile('crispbasic-sdl.wasm'));
        assert.equal(blob.type, 'application/wasm');
        assert.deepEqual(Buffer.from(await blob.arrayBuffer()), wasm);
        assert.throws(() => page.runtimeOptions.locateFile('outside.js'), /Unexpected external runtime asset/);
        page.api.stop();
        assert.equal((await completion).status, 'cancelled');
    }
});

test('Start creates and resumes audio before async loading and SDL reuses that owned context', async () => {
    const page = audioPage();
    const completion = page.api.run();
    assert.deepEqual(page.events, ['create', 'resume'], 'user activation is consumed synchronously before script loading');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.api.status, 'running');
    assert.equal(page.contexts.length, 1, 'SDL receives the existing context instead of creating a second one');
    assert.equal(page.factoryAudio, page.contexts[0]);
    page.api.stop();
    assert.equal((await completion).status, 'cancelled');
    assert.equal(page.contexts[0].state, 'closed');
    assert.equal(page.threadStops, 1);
    assert.deepEqual(page.events.slice(-4), ['stop', 'dispose', 'threads', 'close'],
        'SDL joins its own threads before the remaining JS workers are terminated');
    page.api.stop();
    assert.equal(page.threadStops, 1, 'repeated cancellation releases a runtime once');
});

test('startup failure and page departure close the owned audio context and terminate SDL workers', async () => {
    const failed = audioPage({startupFailed: true});
    assert.equal((await failed.api.run()).status, 'failed');
    assert.equal(failed.contexts[0].state, 'closed');
    assert.equal(failed.threadStops, 1);
    assert.deepEqual(failed.events.slice(-4), ['stop', 'dispose', 'threads', 'close']);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(failed.revoked, failed.urls);
    const departed = audioPage();
    const completion = departed.api.run();
    await new Promise(resolve => setImmediate(resolve));
    departed.pageEvents.get('pagehide')();
    assert.equal(departed.contexts[0].state, 'closed');
    assert.equal(departed.threadStops, 1);
    departed.api.stop();
    await completion;
    assert.equal(departed.events.filter(value => value === 'close').length, 1, 'cleanup closes each owned context once');
});

test('Stop during embedded script loading closes audio and prevents a later runtime from starting', async () => {
    const page = audioPage({loadScript: false});
    const completion = page.api.run();
    page.api.stop();
    assert.equal((await completion).status, 'cancelled');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.api.status, 'cancelled');
    assert.deepEqual(page.events, ['create', 'resume', 'close']);
    assert.equal(page.threadStops, 0, 'cancellation prevents the worker pool from being created');
    assert.equal(page.contexts[0].state, 'closed');
    assert.equal(page.scriptsRemoved, 1);
    assert.equal(page.urls.length, 1, 'Stop before script load skips Wasm allocation');
    assert.deepEqual(page.retainedPayloadFields, ['metadata']);
    assert.deepEqual(page.revoked, page.urls);
    page.pageEvents.get('pagehide')();
    assert.deepEqual(page.revoked, page.urls);
});

test('Stop releases runtime URLs after an in-flight factory settles', async () => {
    const factory = Promise.withResolvers();
    const page = audioPage({onFactoryReady: () => factory.promise});
    const completion = page.api.run();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(page.events.includes('factory'));
    const input = page.api.writeInput('queued before startup');
    page.api.stop();
    assert.equal((await completion).status, 'cancelled');
    await input;
    assert.equal(page.threadStops, 1);
    assert.equal(page.urls.length, 2);
    assert.deepEqual(page.revoked, []);
    factory.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(page.revoked, page.urls);
    assert.equal(page.threadStops, 1);
});

test('queued keyboard writes remain in order under backpressure and Stop releases them', {timeout: 5000}, async () => {
    const tried = [], accepted = [];
    let blocked = true;
    const page = audioPage({writeKey(byte) {
        tried.push(byte);
        if (blocked) return 0;
        accepted.push(byte);
        return 1;
    }});
    const completion = page.api.run({input: 'A\r\nB'});
    const later = page.api.writeInput('C\ré');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(tried, [65]);
    assert.equal(page.waitingInput, 1);
    blocked = false;
    page.retryInput();
    await later;
    assert.deepEqual(accepted, [65, 13, 66, 67, 13, 233]);

    blocked = true;
    const pending = page.api.writeInput('X');
    const tail = page.api.writeInput('Y');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.waitingInput, 1);
    page.api.stop();
    await Promise.all([pending, tail]);
    assert.equal((await completion).status, 'cancelled');
    assert.equal(page.waitingInput, 0);
    assert.equal(tried.at(-1), 88);
});

test('a large keyboard write yields to Stop while SDL is accepting every byte', {timeout: 5000}, async () => {
    let written = 0, lastByte;
    const page = audioPage({writeKey(byte) {
        lastByte = byte;
        written++;
        return 1;
    }});
    const completion = page.api.run();
    const paste = page.api.writeInput('A'.repeat(65536));
    const tail = page.api.writeInput('B');
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(written > 0 && written < 65536, 'the first batch yields before the paste finishes');
    assert.equal(page.waitingInput, 1);
    const first = written;
    page.retryInput();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(written > first && written < 65536);

    page.api.stop();
    const stoppedAt = written;
    await Promise.all([paste, tail]);
    assert.equal((await completion).status, 'cancelled');
    assert.equal(page.waitingInput, 0);
    assert.equal(written, stoppedAt);
    assert.equal(lastByte, 65);
});

test('preRun failure releases preloaded workers without invoking uninitialized C exports', async () => {
    const page = audioPage({preRunFailure: true});
    const result = await page.api.run();
    assert.equal(result.status, 'failed');
    assert.match(result.error, /test asset failure/);
    assert.deepEqual(page.calls, []);
    assert.deepEqual(page.events, ['create', 'resume', 'factory', 'threads', 'close']);
    assert.equal(page.threadStops, 1);
});

test('a terminal callback before the factory resolves keeps the page settled', async () => {
    for (const [hook, argument, status, exitCode, error] of [
        ['onExit', 0, 'completed', 0, null],
        ['onExit', 7, 'failed', 7, 'Runtime exited with code 7'],
        ['onAbort', 'startup abort', 'failed', null, 'startup abort']
    ]) {
        const page = audioPage({outputBytes: [65], onFactoryReady: options => options[hook](argument)});
        const result = await page.api.run({capture: true});
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(result.status, status);
        assert.equal(result.exitCode, exitCode);
        assert.equal(result.error, error);
        assert.deepEqual([...result.output], [65]);
        assert.equal(page.api.status, status);
        assert.equal(page.polling, false);
        assert.ok(!page.calls.includes('startup_failed'));
        assert.equal(page.threadStops, status === 'completed' ? 0 : 1);
        page.pageEvents.get('pagehide')();
        assert.equal(page.threadStops, 1);
    }
});

test('normal completion retains the canvas runtime until page departure and legacy packs remain cancellable', async () => {
    const page = audioPage({finished: true});
    const completion = page.api.run();
    await new Promise(resolve => setImmediate(resolve));
    page.tick();
    assert.equal((await completion).status, 'completed');
    assert.equal(page.threadStops, 0, 'successful completion keeps the renderer active');
    assert.equal(page.contexts[0].state, 'running');
    assert.deepEqual(page.revoked, []);
    page.pageEvents.get('pagehide')();
    assert.deepEqual(page.revoked, page.urls);
    assert.deepEqual(page.events.slice(-4), ['stop', 'dispose', 'threads', 'close']);
    assert.equal(page.api.status, 'completed', 'departure does not rewrite a successful result');

    const legacy = audioPage({legacy: true});
    const cancelled = legacy.api.run();
    await new Promise(resolve => setImmediate(resolve));
    legacy.api.stop();
    assert.equal((await cancelled).status, 'cancelled');
    assert.deepEqual(legacy.events.slice(-3), ['stop', 'threads', 'close']);
});

test('capture-disabled pages wait for SDL completion and Stop releases the wait', {
    skip: typeof Atomics.waitAsync !== 'function', timeout: 5000
}, async () => {
    const page = audioPage({lifecycle: true});
    const completion = page.api.run();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.api.status, 'running');
    assert.equal(page.polling, false);
    assert.equal(page.complete(), 1);
    assert.equal((await completion).status, 'completed');
    assert.equal(page.threadStops, 0);
    page.pageEvents.get('pagehide')();

    const stopped = audioPage({lifecycle: true});
    const pending = stopped.api.run();
    await new Promise(resolve => setImmediate(resolve));
    stopped.api.stop();
    assert.equal((await pending).status, 'cancelled');
    assert.equal(stopped.lifecycleGeneration, 1);
    assert.equal(stopped.threadStops, 1);

    const captured = audioPage({lifecycle: true});
    const capturing = captured.api.run({capture: true});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(captured.polling, true);
    captured.api.stop();
    await capturing;
});

test('capture preview decodes only appended bytes and returns independent snapshots', async () => {
    const page = audioPage({outputBytes: [65, 128]});
    const completion = page.api.run({capture: true});
    await new Promise(resolve => setImmediate(resolve));
    const first = page.api.output;
    page.publish([65, 128, 0, 255, 66]);
    page.tick();
    page.publish([65, 128, 0, 255, 66, 67]);
    page.api.stop();
    const result = await completion;
    assert.deepEqual(page.decodedLengths, [2, 3, 1]);
    assert.equal(page.preview, 'A€\0ÿBC');
    assert.deepEqual([...first], [65, 128]);
    first.fill(0);
    result.output.fill(0);
    assert.deepEqual([...page.api.output], [65, 128, 0, 255, 66, 67]);
});

test('capture reads and downloads preserve the last bytes if a live refresh fails', async () => {
    const bytes = [0, 255, 13, 10];
    for (const useDownload of [true, false]) {
        const page = audioPage({outputBytes: bytes});
        const completion = page.api.run({capture: true});
        await new Promise(resolve => setImmediate(resolve));
        page.tick();
        page.failCapture();
        if (!useDownload) assert.deepEqual([...page.api.output], bytes);
        const download = page.download();
        assert.equal(download.name, 'output.bin');
        assert.deepEqual([...new Uint8Array(await download.blob.arrayBuffer())], bytes);
        const result = await completion;
        assert.equal(result.status, 'failed');
        assert.equal(result.error, 'test capture export failure');
        assert.deepEqual([...result.output], bytes);
        assert.deepEqual([...page.api.errors], ['Output capture: test capture export failure']);
        assert.equal(page.threadStops, 1);
    }
});

test('capture export failures preserve the output prefix and settle with cleanup after abort or polling', async () => {
    for (const kind of ['abort', 'polling']) {
        const page = audioPage({outputBytes: [0, 255, 65]});
        const completion = page.api.run({capture: true});
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual([...page.api.output], [0, 255, 65]);
        page.failCapture();
        if (kind === 'abort') page.abort('original runtime abort');
        else page.tick();
        const result = await completion;
        assert.equal(result.status, 'failed');
        assert.equal(result.error, kind === 'abort' ? 'original runtime abort' : 'test capture export failure');
        assert.deepEqual([...result.output], [0, 255, 65]);
        assert.deepEqual([...page.api.output], [0, 255, 65], 'failed pages return their retained snapshot');
        assert.ok(page.api.errors.some(message => message.includes('test capture export failure')));
        assert.deepEqual(page.events.slice(-4), ['stop', 'dispose', 'threads', 'close']);
        assert.equal(page.threadStops, 1);
    }
});
