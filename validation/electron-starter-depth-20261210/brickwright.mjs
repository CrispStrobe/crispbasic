// SPDX-License-Identifier: BSD-3-Clause
// Optional external consumer test. Compile the actual runner and React canvas
// from a local Brickwright checkout, supplying this PR's browser assets.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {monitorAudio} from '../../tests/helpers/electron-starter-browser.mjs';

export async function checkConsumer(page, origin) {
    const root = resolve(process.env.CRISP_BASIC_BRICKWRIGHT);
    const gui = resolve(root, 'overlay/scratch-gui/src');
    const {outputFiles} = await build({
        stdin: {resolveDir: gui, loader: 'jsx', contents: `
            import React from 'react';
            import {createRoot} from 'react-dom/client';
            import {createCrispBasicRunner} from './lib/crispbasic-runner.js';
            import VduTerminal from './components/tw-pseudocode/vdu-terminal.jsx';
            const root = createRoot(document.body.appendChild(document.createElement('div')));
            window.runActivity = source => {
                window.meters.length = 0;
                const alternate = document.createElement('canvas');
                alternate.width = 640;
                alternate.height = 512;
                window.starter = window.createScreen(alternate);
                window.alternate = alternate;
                window.notes = [];
                window.view = {};
                window.result = null;
                window.runner = createCrispBasicRunner({assetBaseURL: location.origin + '/', onEvent(event) {
                    if (event.type === 'output') window.starter.write(event.bytes);
                    if (event.type === 'sound') window.notes.push(event.sound);
                    if (event.type === 'view') {
                        window.view = event;
                        root.render(<VduTerminal output={event.rawOutput} resetKey={event.runId}/>);
                    }
                }});
                window.done = window.runner.run(source, {interactive:true}).then(r => {
                    window.result = {status:r.status, error:r.error};
                });
            };
        `},
        nodePaths: [resolve(root, 'node_modules'), resolve('node_modules')],
        alias: process.env.CRISP_BASIC_BOARD ? {'bw-board': resolve(process.env.CRISP_BASIC_BOARD, 'src')} : {},
        define: {'process.env.NODE_ENV': '"production"'}, bundle: true, write: false, format: 'esm'
    });
    await page.addInitScript(monitorAudio);
    await page.goto(origin);
    await page.route('**/wasm/crispbasic.*', async route => {
        const file = new URL(route.request().url()).pathname.split('/').at(-1);
        await route.fulfill({response: await route.fetch({url: origin + '/.build/wasm/' + file})});
    });
    await page.evaluate(async () => {
        ({createScreen: window.createScreen} = await import('/examples/electron-starter/web/screen.mjs'));
    });
    await page.addScriptTag({type: 'module', content: outputFiles[0].text});
    await page.waitForFunction(() => window.runActivity);
    await page.mouse.click(20, 20);
    for (const [id, keys, pitches] of [['piano', 'as', [53,61]], ['bugzap', '  ', [176]], ['gomoku', 'tvh ', [140]]]) {
        await page.evaluate(async id => {
            const base = '/examples/electron-starter/';
            const {germanStarterSource} = await import('/scripts/electron-starter-locale.mjs');
            const [source, dictionary] = await Promise.all([fetch(base + id + '.bas').then(r => r.text()),
                fetch(base + 'de/' + id + '.json').then(r => r.json())]);
            window.runActivity(germanStarterSource(source, id, dictionary));
        }, id);
        const ready = () => page.waitForFunction(() => window.result || window.view.inputMethod === 'key');
        await ready();
        assert.equal(await page.evaluate(() => window.result), null);
        if (id === 'piano') assert.match(await page.evaluate(() => window.view.output), /Rücktaste löscht/);
        for (const key of keys) {
            await page.evaluate(key => window.runner.writeInput(key), key);
            await ready();
        }
        await page.waitForFunction(() => window.peak() > 0.005);
        const report = await page.evaluate(() => {
            const canvas = document.querySelector('canvas');
            const ctx = canvas.getContext('2d');
            const pixels = new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer);
            const allRows = window.alternate.getContext('2d').getImageData(0, 256, 640, 256);
            return {lowerColours: new Set(new Uint32Array(allRows.data.buffer)).size,
                unsupported: [...window.starter.unsupported], pitches: window.notes.filter(n => n.action === 'note').map(n => n.pitch),
                colours: new Set(pixels).size, warnings: document.querySelector('[role=status]')?.textContent};
        });
        assert.deepEqual(report.pitches.slice(0, pitches.length), pitches);
        assert.ok(report.colours > 1, id + ' canvas was blank');
        assert.ok(report.lowerColours > 1, id + ' lower 16 rows were blank');
        assert.deepEqual(report.unsupported, []);
        console.log(id, report);
        const result = await page.evaluate(async () => {
            window.runner.writeInput('q');
            await window.done;
            await window.runner.dispose();
            return window.result;
        });
        assert.equal(result.status, 'completed', JSON.stringify(result));
    }
}
