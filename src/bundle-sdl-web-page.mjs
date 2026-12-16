const escapeHTML = text => text.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const inlineJSON = value => JSON.stringify(value).replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function* embeddedBytes(value) {
    if (typeof value === 'string') {
        yield inlineJSON(value);
        return;
    }
    // A multiple of three keeps padding at the end of the asset only.
    const chunkSize = 48 * 1024;
    yield '"';
    for (let offset = 0; offset < value.length; offset += chunkSize)
        yield value.subarray(offset, offset + chunkSize).toString('base64');
    yield '"';
}

function* renderInlinePage({metadata, program, module, wasm, resources}, title) {
    yield String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHTML(title)} — CrispBASIC</title><link rel="icon" href="data:,">
<style>
:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#101820;color:#eaf1f6}*{box-sizing:border-box}
body{margin:0 auto;padding:28px 20px 60px;max-width:1040px}h1{font-size:clamp(1.5rem,4vw,2.3rem);margin:.3em 0}
p{line-height:1.6;color:#bdcbd6}.controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:20px 0}
button{font:inherit;border:1px solid #516272;border-radius:6px;background:#263d50;color:inherit;padding:9px 16px;cursor:pointer}
button:disabled{opacity:.45;cursor:default}button:first-child{background:#265e79}label{display:flex;align-items:center;gap:7px;font-size:.9rem}
#status{margin-left:auto;font-size:.9rem;color:#9cd8b4}#status.failed{color:#ffb4a9}
canvas{display:block;max-width:100%;height:auto;background:#000;border:1px solid #405361;margin:auto;outline:none}
details{margin:20px 0;padding:15px;background:#172630;border:1px solid #2b4252;border-radius:8px}summary{cursor:pointer;font-weight:600}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.8rem;line-height:1.5;color:#c4d2dc}#output{min-height:4em}a{color:#9dd8fa}
</style></head><body>
<h1>${escapeHTML(title)}</h1><p>BBC BASIC with SDL graphics, sound and a browser-local filesystem. Start the program to enable audio and keyboard input.</p>
<div class="controls"><button id="start">Start</button><button id="stop" disabled>Stop</button><button id="restart">Restart</button>
<label><input id="capture" type="checkbox">Capture output bytes</label><span id="status" role="status">Ready</span></div>
<canvas id="canvas" width="640" height="500" tabindex="0" aria-label="BBC BASIC display"></canvas>
<details><summary>Output bytes</summary><p>Optional capture records raw VDU bytes; the canvas remains the program's display.</p>
<button id="download">Download output.bin</button><pre id="output">Byte capture is disabled by default.</pre></details>
<details><summary>Runtime capabilities and limitations</summary><pre id="limits"></pre></details>
<details><summary>Copyright and licence notices</summary><pre id="notices"></pre></details>
<script type="application/json" id="crispbasic-sdl-payload">`;
    yield '{"metadata":' + inlineJSON(metadata) + ',"program":';
    yield* embeddedBytes(program);
    yield ',"module":';
    yield* embeddedBytes(module);
    yield ',"wasm":';
    yield* embeddedBytes(wasm);
    yield ',"resources":[';
    for (const [index, {data, ...asset}] of resources.entries()) {
        if (index) yield ',';
        yield inlineJSON(asset).slice(0, -1) + ',"data":';
        yield* embeddedBytes(data);
        yield '}';
    }
    yield String.raw`]}</script>
<script>
(() => {
    'use strict';
    const payloadElement = document.getElementById('crispbasic-sdl-payload');
    const payload = JSON.parse(payloadElement.textContent);
    payloadElement.textContent = '';
    const canvas = document.getElementById('canvas');
    const status = document.getElementById('status');
    const startButton = document.getElementById('start');
    const stopButton = document.getElementById('stop');
    const captureBox = document.getElementById('capture');
    const outputElement = document.getElementById('output');
    const outputDecoder = new TextDecoder('windows-1252');
    const captureLimit = 16 * 1024 * 1024;
    const decode = text => {
        if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
        const binary = atob(text), bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        return bytes;
    };
    const takeBytes = (record, key) => {
        const text = record[key];
        delete record[key];
        return decode(text);
    };
    const urls = [], errors = [];
    let module, releasedModule, starting, completion, finish, timer, audioContext, state = 'idle', exitCode = null;
    let runtimeInitialized = false, lifecycle, cancelScriptLoad, releaseRequested = false;
    let output = new Uint8Array(), outputLength = 0, captureEnabled = false;
    let inputQueue = Promise.resolve(), resolveInputReady, wakeInput;
    const inputReady = new Promise(resolve => { resolveInputReady = resolve; });
    const setState = (next, message) => {
        state = next;
        status.textContent = message || next;
        status.className = next === 'failed' ? 'failed' : '';
    };
    const resumeAudio = () => {
        if (audioContext?.state === 'suspended') {
            audioContext.resume().catch(error => errors.push('Audio: ' + error.message));
        }
    };
    const closeAudio = () => {
        const owned = audioContext;
        audioContext = null;
        if (owned && owned.state !== 'closed') {
            try { Promise.resolve(owned.close()).catch(() => {}); } catch {}
        }
    };
    const stopWatching = () => {
        clearInterval(timer);
        if (lifecycle) {
            Atomics.add(lifecycle, 0, 1);
            Atomics.notify(lifecycle, 0, 1);
            lifecycle = undefined;
        }
    };
    const revokeRuntimeURLs = () => {
        for (const url of urls.splice(0)) URL.revokeObjectURL(url);
    };
    const releaseRuntime = () => {
        stopWatching();
        if (!releaseRequested) {
            releaseRequested = true;
            delete payload.module;
            delete payload.wasm;
            delete payload.program;
            delete payload.resources;
            cancelScriptLoad?.();
            // The factory can still be loading its Wasm or worker script.
            if (starting) starting.then(revokeRuntimeURLs);
            else revokeRuntimeURLs();
            document.removeEventListener('pointerdown', resumeAudio, {capture: true});
            document.removeEventListener('keydown', resumeAudio, {capture: true});
        }
        if (module && releasedModule !== module) {
            releasedModule = module;
            // preRun can fail before the C runtime has initialized. Its worker
            // pool already exists then, but calling C exports is unsafe.
            if (runtimeInitialized) {
                try { module._crisp_sdl_stop(); } catch {}
                // Older ABI 1 packs have no explicit SDL destructor. Current
                // packs join SDL's own threads before the JS pool is stopped.
                try { module._crisp_sdl_dispose?.(); } catch {}
            }
            try { module.PThread.terminateAllThreads(); } catch {}
        }
        closeAudio();
    };
    const refresh = () => {
        if (!module || !runtimeInitialized || ['completed', 'cancelled', 'failed'].includes(state)) return;
        const length = module._crisp_sdl_output_length();
        if (length === outputLength) return;
        const address = module._crisp_sdl_output();
        const heap = module.HEAPU8;
        if (!Number.isInteger(length) || length < outputLength || length > captureLimit ||
            !Number.isInteger(address) || address < 0 || address + length > heap.length)
            throw new Error('Invalid SDL output capture range');
        if (length > output.length) {
            const grown = new Uint8Array(Math.min(captureLimit, Math.max(length, output.length * 2)));
            grown.set(output.subarray(0, outputLength));
            output = grown;
        }
        output.set(heap.subarray(address + outputLength, address + length), outputLength);
        const text = outputDecoder.decode(output.subarray(outputLength, length));
        if (outputLength) outputElement.firstChild.appendData(text);
        else outputElement.textContent = text;
        outputLength = length;
    };
    const settle = (next, code, error, refreshCapture = true) => {
        if (['completed', 'cancelled', 'failed'].includes(state)) return;
        stopWatching();
        try { if (refreshCapture) refresh(); }
        catch (failure) {
            // Preserve the last committed output and the original abort or
            // cancellation diagnostic if capture itself is no longer usable.
            errors.push('Output capture: ' + failure.message);
            if (next === 'completed') { next = 'failed'; code = null; error = failure.message; }
        }
        exitCode = code;
        setState(next, error || (next === 'completed' ? 'Finished (exit ' + code + ')' : next));
        resolveInputReady();
        wakeInput?.();
        stopButton.disabled = true;
        if (next === 'failed' || next === 'cancelled') releaseRuntime();
        if (finish) finish({status: next, exitCode: code, output: output.slice(0, outputLength), captured: captureEnabled, error: error || null});
    };
    const refreshOutput = () => {
        try {
            refresh();
            return true;
        } catch (error) {
            errors.push('Output capture: ' + error.message);
            settle('failed', null, error.message, false);
            return false;
        }
    };
    const inspect = () => {
        if (!refreshOutput()) return;
        try {
            if (module._crisp_sdl_output_overflow()) {
                settle('failed', null, 'Optional VDU capture exceeded 16 MiB; restart with capture disabled for unbounded execution.');
            } else if (module._crisp_sdl_finished()) {
                settle('completed', module._crisp_sdl_exit_code());
            }
        } catch (error) {
            errors.push(error.message);
            settle('failed', null, error.message);
        }
    };
    async function watchLifecycle(signal) {
        while (state === 'running') {
            // Read the generation first so completion cannot race the wait.
            const generation = Atomics.load(signal, 0);
            inspect();
            if (state === 'running') await Atomics.waitAsync(signal, 0, generation).value;
        }
    }
    async function startRuntime() {
        if (!crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
            throw new Error('This SDL page needs isolation headers. Run crispbasic serve your-program.html, then open its local URL.');
        }
        const runtimeURL = URL.createObjectURL(new Blob([takeBytes(payload, 'module')], {type: 'text/javascript'}));
        urls.push(runtimeURL);
        const script = document.createElement('script');
        script.src = runtimeURL;
        try {
            await new Promise((resolve, reject) => {
                cancelScriptLoad = resolve;
                script.onload = resolve;
                script.onerror = () => reject(new Error('Unable to load the embedded SDL runtime'));
                document.head.appendChild(script);
            });
        } finally {
            cancelScriptLoad = undefined;
            script.onload = script.onerror = null;
            script.remove();
        }
        // Stop may run while the embedded script is loading. Do not start a
        // fresh runtime after cancellation has already closed its audio owner.
        if (state !== 'starting') return;
        // Let Emscripten stream compilation from the local blob when supported.
        const wasmURL = URL.createObjectURL(new Blob([takeBytes(payload, 'wasm')], {type: 'application/wasm'}));
        urls.push(wasmURL);
        module = await createCrispBasicSDL({
            canvas, mainScriptUrlOrBlob: runtimeURL,
            ...(audioContext ? {SDL2: {audioContext}} : {}),
            arguments: ['/program.bas'],
            locateFile: name => {
                if (name.endsWith('.wasm')) return wasmURL;
                throw new Error('Unexpected external runtime asset: ' + name);
            },
            print: text => errors.push(String(text)),
            printErr: text => errors.push(String(text)),
            onRuntimeInitialized: () => { runtimeInitialized = true; },
            onAbort: message => settle('failed', null, String(message)),
            onExit: code => settle(code ? 'failed' : 'completed', code, code ? 'Runtime exited with code ' + code : null),
            preRun: [runtime => {
                module = runtime;
                if (state !== 'starting') {
                    releaseRuntime();
                    throw new Error('SDL startup cancelled');
                }
                runtime.FS.mkdirTree('/lib');
                runtime.FS.writeFile('/program.bas', takeBytes(payload, 'program'), {canOwn: true});
                const resources = payload.resources;
                delete payload.resources;
                for (const asset of resources) {
                    const path = '/' + asset.path;
                    const slash = path.lastIndexOf('/');
                    if (slash > 0) runtime.FS.mkdirTree(path.slice(0, slash));
                    runtime.FS.writeFile(path, takeBytes(asset, 'data'), {canOwn: true});
                }
                runtime.ENV.CRISP_BASIC_SOURCE = '/program.bas';
                runtime.ENV.CRISP_BASIC_BATCH = '1';
                runtime.ENV.CRISP_BASIC_CAPTURE_VDU = captureEnabled ? '1' : '0';
            }]
        });
        runtimeInitialized = true;
        // Emscripten can call onExit or onAbort before the factory resolves.
        if (state !== 'starting') {
            if (state !== 'completed') releaseRuntime();
            return;
        }
        if (module._crisp_sdl_startup_failed()) {
            settle('failed', module._crisp_sdl_exit_code(), errors.at(-1) || 'SDL initialization failed');
            return;
        }
        setState('running', 'Running');
        resolveInputReady();
        canvas.focus({preventScroll: true});
        if (!captureEnabled && typeof Atomics.waitAsync === 'function' &&
            typeof module._crisp_sdl_stream_lifecycle_address === 'function') {
            const heap = module.HEAPU8;
            const offset = module._crisp_sdl_stream_lifecycle_address();
            if (heap.buffer instanceof SharedArrayBuffer && Number.isInteger(offset) && offset >= 0 &&
                offset + 4 <= heap.length && (heap.byteOffset + offset) % 4 === 0) {
                lifecycle = new Int32Array(heap.buffer, heap.byteOffset + offset, 1);
                watchLifecycle(lifecycle).catch(error => settle('failed', null, error.message));
                return;
            }
        }
        timer = setInterval(inspect, 16);
    }
    const validateInput = text => {
        if (typeof text !== 'string' || text.length > (1 << 20) || /[^\x00-\xff]/.test(text)) {
            throw new Error('Input must be a Latin-1 string of at most 1 MiB');
        }
    };
    const pauseInput = delay => new Promise(resolve => {
        const resume = () => {
            clearTimeout(retry);
            wakeInput = undefined;
            resolve();
        };
        const retry = setTimeout(resume, delay);
        wakeInput = resume;
    });
    async function writeInput(text) {
        validateInput(text);
        if (state !== 'starting' && state !== 'running') return;
        const pending = inputQueue.then(async () => {
            await inputReady;
            let sent = 0;
            for (let index = 0; state === 'running' && index < text.length; index++) {
                let byte = text.charCodeAt(index);
                if (byte === 13 && text.charCodeAt(index + 1) === 10) index++;
                if (byte === 10) byte = 13;
                while (!module._crisp_sdl_write_key(byte)) {
                    if (state !== 'running') return;
                    await pauseInput(5);
                    if (state !== 'running') return;
                    sent = 0;
                }
                // Yield even if the interpreter drains the key queue quickly.
                if (++sent === 1024 && index + 1 < text.length && state === 'running') {
                    await pauseInput(0);
                    sent = 0;
                }
            }
        });
        inputQueue = pending.catch(() => {});
        return pending;
    }
    function run({input = '', capture = false} = {}) {
        if (state !== 'idle') return completion || Promise.reject(new Error('Restart this page to run again'));
        validateInput(input);
        if (typeof capture !== 'boolean') throw new Error('capture must be a boolean');
        captureEnabled = capture;
        captureBox.checked = capture;
        captureBox.disabled = true;
        if (!capture) outputElement.textContent = 'Byte capture is disabled for this run.';
        setState('starting', 'Starting');
        startButton.disabled = true;
        stopButton.disabled = false;
        completion = new Promise(resolve => { finish = resolve; });
        // The script/WASM load is asynchronous. Creating SDL's AudioContext
        // after that load loses Firefox/WebKit's first-click user activation.
        // Keep this creation synchronous with run(), then let the pinned SDL2
        // driver reuse the context through its existing Module.SDL2 contract.
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (crossOriginIsolated && typeof Audio === 'function') {
            try { audioContext = new Audio(); resumeAudio(); }
            catch (error) { errors.push('Audio: ' + error.message); }
        }
        starting = startRuntime().catch(error => {
            errors.push(error.message);
            settle('failed', null, error.message);
        });
        if (input) writeInput(input).catch(error => settle('failed', null, error.message));
        return completion;
    }
    function stop() {
        settle('cancelled', null);
        releaseRuntime();
    }
    window.crispbasicSDL = {
        run, stop, writeInput, metadata: payload.metadata,
        get captured() { return captureEnabled; },
        get status() { return state; },
        get exitCode() { return exitCode; },
        get output() { refreshOutput(); return output.slice(0, outputLength); },
        get errors() { return errors.slice(); },
        readFile(path) {
            if (!module) throw new Error('The runtime has not started');
            return module.FS.readFile(path);
        }
    };
    startButton.addEventListener('click', () => run({capture: captureBox.checked}));
    stopButton.addEventListener('click', stop);
    document.addEventListener('pointerdown', resumeAudio, {capture: true});
    document.addEventListener('keydown', resumeAudio, {capture: true});
    document.getElementById('restart').addEventListener('click', () => location.reload());
    document.getElementById('download').addEventListener('click', () => {
        refreshOutput();
        const url = URL.createObjectURL(new Blob([output.subarray(0, outputLength)], {type: 'application/octet-stream'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'output.bin';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    document.getElementById('limits').textContent = (payload.metadata.limitations || []).join('\n\n');
    document.getElementById('notices').textContent = payload.metadata.notices.map(notice => notice.name + '\n\n' + notice.text).join('\n\n────────\n\n');
    addEventListener('pagehide', () => {
        stop();
        revokeRuntimeURLs();
    });
})();
</script></body></html>`;
}

/** Render the inline document in chunks. Binary inputs can be Buffers or Base64 strings. */
export function* renderSDLWebPageChunks(payload, title) {
    const batchSize = 64 * 1024;
    let batch = '', bytes = 0;
    for (const fragment of renderInlinePage(payload, title)) {
        const size = Buffer.byteLength(fragment);
        if (bytes && bytes + size > batchSize) {
            yield batch;
            batch = '';
            bytes = 0;
        }
        if (size >= batchSize) {
            yield fragment;
        } else {
            batch += fragment;
            bytes += size;
        }
    }
    if (bytes) yield batch;
}

export function renderSDLWebPage(payload, title) {
    return [...renderSDLWebPageChunks(payload, title)].join('');
}
