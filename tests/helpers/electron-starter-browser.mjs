// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';

// Listen to the real master gain without replacing the Web Audio player.
export function monitorAudio() {
    const connect = AudioNode.prototype.connect;
    window.meters = [];
    AudioNode.prototype.connect = function (destination, ...args) {
        if (destination === this.context.destination) {
            const analyser = this.context.createAnalyser();
            analyser.fftSize = 8192;
            connect.call(this, analyser);
            window.meters.push(analyser);
        }
        return connect.call(this, destination, ...args);
    };
    window.peak = () => {
        const meter = window.meters.at(-1);
        if (!meter) return 0;
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.reduce((peak, s) => Math.max(peak, Math.abs(s)), 0);
    };
}

export async function playStarter(page, url) {
    await page.addInitScript(monitorAudio);
    await page.goto(url);
    page.setDefaultTimeout(8000);
    const choose = async id => {
        await page.evaluate(() => { window.meters.length = 0; });
        await page.selectOption('#activity', id);
        await page.click('#start');
        await page.waitForFunction(() => {
            const ctx = document.querySelector('canvas').getContext('2d');
            const pixels = new Uint32Array(ctx.getImageData(0, 0, 640, 512).data.buffer);
            return pixels.some(p => p !== pixels[0]);
        });
    };
    const finish = async (id, status) => {
        await page.waitForFunction(() => !document.querySelector('#start').disabled);
        assert.equal(await page.textContent('#status'), status, id);
        assert.equal(await page.textContent('#warning'), '', id);
    };
    const ids = await page.locator('#activity option').evaluateAll(options => options.map(o => o.value));
    assert.equal(new Set(ids).size, 18);
    await page.selectOption('#activity', ids[0]);
    await page.click('#prev');
    assert.equal(await page.inputValue('#activity'), ids.at(-1));
    await page.click('#next');
    assert.equal(await page.inputValue('#activity'), ids[0]);
    for (const de of [false, true]) {
        if (de) await page.click('#language');
        for (const id of ids) {
            await choose(id);
            const press = key => page.keyboard.press(key);
            if (id === 'piano') {
                if (de) assert.match(await page.inputValue('#listing'), /Rücktaste löscht/);
                // First white key. A real pointer gesture must start the audio.
                const box = await page.locator('canvas').boundingBox();
                await page.mouse.click(box.x + box.width * 0.15, box.y + box.height * 0.85);
                await page.waitForFunction(() => window.peak() > 0.005);
                await press('Tab');
                await page.locator('#pad').getByText('V', {exact: true}).click();
                await press('Space');
                await press('Enter');
                await page.waitForFunction(() => window.meters.length > 0 && window.peak() === 0);
            } else if (id === 'bugzap') {
                await press('Space');
                await press('Space');
                await page.waitForFunction(() => window.peak() > 0.005);
            } else if (id === 'gomoku') {
                await press('t'); await press('v'); await press('h'); await press('Space');
                await page.waitForFunction(() => window.peak() > 0.005);
            } else if (id === 'marslander') {
                await press('s'); await press('v');
            } else if (id === 'sketch') {
                await press('f');
                await press('ArrowRight');
                await page.waitForFunction(() => {
                    const context = document.querySelector('canvas').getContext('2d');
                    const sample = x => context.getImageData(x, 271, 1, 2).data;
                    return sample(300)[0] === 255 && sample(300)[4] === 0 && sample(20)[0] === 0;
                });
                // Undo the span, restore line mode and try the drawing lesson.
                // The interpreter streams VDU bytes, so the canvas must check
                // blank seeds and flood four independent regions itself.
                for (const k of [...'ufrrr++6tkkk', 'Enter', ...'8nn5g', 'Enter']) await press(k);
                const panes = painted => {
                    const ctx = document.querySelector('canvas').getContext('2d');
                    const rgb = (x,y) => ctx.getImageData(x,y,1,1).data.slice(0,3).join(',');
                    return rgb(320,256) === '78,222,218' && rgb(160,160) === '0,0,0' &&
                        [[300,251],[340,251],[300,291],[340,291]].every(([x,y]) =>
                            rgb(x,y) === (painted ? '238,132,229' : '0,0,0'));
                };
                await page.waitForFunction(panes, true);
                await press('u');
                await page.waitForFunction(panes, false);
                await press('y');
                await page.waitForFunction(panes, true);
            } else if (id === 'solver') {
                await press('9');
                await press('Enter');
                await page.click('#type');
                await page.fill('#entry', 'LAB');
                await press('Enter');
                await press('Space');
                await press('Enter');
            } else if (id === 'turtle') {
                for (const command of ['TO BOX REPEAT 4 [F N; R 90]', 'DO BOX 120']) {
                    await page.locator('#prompts').getByText(command, {exact: true}).click();
                    assert.equal(await page.inputValue('#entry'), command);
                    await press('Enter');
                }
                await page.waitForFunction(() => {
                    const ctx = document.querySelector('canvas').getContext('2d');
                    return [[350,223],[350,283],[320,253],[380,253]].every(([x,y]) =>
                        ctx.getImageData(x,y,1,1).data[1] === 215);
                });
            }
            if (id === 'clock' || id === 'biorhythms') {
                await page.fill('#entry', 'Q');
                await press('Enter');
            } else {
                await press('q');
                if (id === 'turtle' || id === 'greeter') await press('Enter');
            }
            await finish(id, de ? 'Fertig' : 'Finished');
        }
    }
    assert.match(await page.textContent('#progress'), /18 besucht/);
    await choose('island');
    await page.click('#stop');
    await finish('island', 'Gestoppt');

    // Edits are held per language, executed by the worker and reversible.
    const german = await page.inputValue('#listing');
    await page.click('#editor summary');
    const program = 'MODE 1\nCOLOUR 0,12,34,56\nCLS\nPRINT "Grüße"\nEND\n';
    await page.fill('#listing', program);
    await page.click('#language');
    await page.waitForFunction(() => document.querySelector('#start').disabled === false);
    assert.notEqual(await page.inputValue('#listing'), program);
    await page.click('#language');
    await page.waitForFunction(() => document.querySelector('#start').disabled === false);
    assert.equal(await page.inputValue('#listing'), program);
    await page.click('#test');
    await finish('edited island', 'Fertig');
    assert.deepEqual(await page.evaluate(() => Array.from(document.querySelector('canvas')
        .getContext('2d').getImageData(100, 100, 1, 1).data)), [12,34,56,255]);
    await page.fill('#listing', 'PRINT 1\nERROR 42,"Testing editor"\n');
    await page.click('#test');
    await page.waitForFunction(() => !document.querySelector('#start').disabled);
    assert.match(await page.textContent('#status'), /Testing editor/);
    assert.equal(await page.locator('#listing').evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)),
        'ERROR 42,"Testing editor"');
    page.once('dialog', dialog => dialog.accept());
    await page.click('#restore');
    assert.equal(await page.inputValue('#listing'), german);
}
