// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {chromium} from 'playwright-core';

test('offline Run returns copyable text and clears stale results', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Exercise Copy without modifying the developer's clipboard.
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copied = text; }}});
    });
    await page.goto(new URL('../../.build/basic-type/run.html', import.meta.url).href);
    await page.waitForFunction(() => !document.querySelector('#run').disabled);
    assert.equal(await page.locator('h1').textContent(), 'CrispBASIC Font');
    const result = page.locator('#result');
    assert.match(await result.textContent(), /Total = 15\n$/);
    const source = page.locator('#source');
    await source.fill('10 A=6\n20 B=7\n30 PRINT "Answer = ";A*B');
    assert.equal(await result.textContent(), '');
    await source.press('Control+Enter');
    const expected = 'Answer = 42\n';
    assert.equal(await result.textContent(), expected);
    await page.click('#copy');
    assert.equal(await page.evaluate(() => window.copied), expected);
    await page.click('#encode');
    assert.equal(await page.evaluate(() => window.copied), 'A=6↵B=7↵PRINT "Answer = ";A*B');
    const download = page.waitForEvent('download');
    await page.click('#download');
    assert.equal(readFileSync(await (await download).path(), 'utf8'), expected);
    await page.selectOption('#engine', 'specialized');
    await source.fill('PRINT ;6*7');
    await page.click('#run');
    assert.equal(await result.textContent(), '42\n');
    assert.match(await page.locator('#status').textContent(), /Precomputed layout/);
    await page.click('#encode');
    assert.equal(await page.evaluate(() => window.copied), 'PRINT 42');
    await page.selectOption('#engine', 'font');
    assert.equal(await result.textContent(), '');
    await page.click('#run');
    await page.click('#encode');
    assert.equal(await page.evaluate(() => window.copied), 'PRINT 6*7');
    await source.fill('FOR I=1 TO 5\nNEXT J');
    await page.click('#run');
    assert.match(await page.locator('#status').textContent(), /:2:.*NEXT must match/);
    assert.equal(await result.textContent(), '');
    assert.equal(await page.locator('#copy').isDisabled(), true);
    await page.locator('#file').setInputFiles(join(import.meta.dirname, 'examples/fibonacci.bas'));
    await page.waitForFunction(() => document.querySelector('#name').textContent === 'fibonacci.bas');
    await page.click('#run');
    assert.equal(await result.textContent(), '0\n1\n1\n2\n3\n5\n8\n');
    await page.selectOption('#example', 'screen');
    await page.click('#run');
    assert.equal(await result.textContent(), '  GRID\n *   *\n  * *\n   O\n  * *\n *   *');
    await page.click('#copy');
    assert.equal(await page.evaluate(() => window.copied), await result.textContent());
    await page.click('#encode');
    assert.match(await page.locator('#status').textContent(), /need the runner/);
    assert.equal(await page.evaluate(() => window.copied), await result.textContent());
    const standalone = await browser.newPage({offline: true, javaScriptEnabled: false});
    await standalone.goto(new URL('../../.build/basic-type/standalone.html', import.meta.url).href);
    const display = standalone.locator('pre');
    for (const [example, base, expected] of [
        ['sets', 0xf0203, 'Warm: red/gold\nCool: green/blue\nTogether: red/green/blue/gold\nNo overlap\n'],
        ['switches', 0xf0200, 'Lamp 2\nLamp 3\nLamp 4\nLamp 8\nLamp 9\nLamp 10\n'],
        ['sort', 0xf0000, [-7, -7, 0, 4, 28, 105].map(n => String(n).padStart(10)).join('') + '\n']
    ]) {
        await page.selectOption('#example', example);
        await page.click('#run');
        assert.equal(await result.textContent(), expected);
        await page.click('#encode');
        const line = await page.evaluate(() => window.copied);
        assert.equal(line.codePointAt(0), base);
        await display.click();
        await display.fill(line);
        await display.press('Tab');
        const actual = await display.screenshot();
        await display.evaluate((el, text) => {
            el.style.fontFeatureSettings = '"rlig" 0, "kern" 0';
            el.textContent = text;
        }, expected);
        assert.ok(actual.equals(await display.screenshot()), example + ' export should reproduce the editor screen');
        await display.evaluate(el => el.style.removeProperty('font-feature-settings'));
    }
    await page.selectOption('#example', 'sequence');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#result').textContent.includes('274'));
    assert.equal(await result.textContent(), '    1    2    4    7   13   24   44   81  149  274\n');
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /^WIDE:A=1↵MA=A↵A=2↵MB=A/);
    await page.selectOption('#example', 'balance');
    assert.match(await page.locator('#limits').textContent(), /WIDE.*4096/);
    await page.click('#run');
    assert.equal(await result.textContent(), '-2500\n10001\n');
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /^WIDE:A=-12500↵FOR I=1 TO 10000/);
    await page.selectOption('#example', 'ledger');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#result').textContent.includes('Paid'));
    assert.equal(await result.textContent(), 'Owed: -275\nOwed: -25\nPaid: 225\n');
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /FOR J=1 TO 2.*IF A<0 THEN.*Owed:/);
    await page.selectOption('#example', 'polynomial');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#result').textContent.includes('Value = 45'));
    assert.match(await page.locator('#limits').textContent(), /WIDE/);
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /^WIDE:.*PRINT "Value = ";/);
    await page.selectOption('#example', 'stock');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#result').textContent.includes('Total: 29'));
    assert.equal(await result.textContent(), 'New stock\n         6         9        14\nTotal: 29\n');
    await page.selectOption('#example', 'alphabet');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#result').textContent.includes('ABCDEF'));
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /CHR\$65\+A/);
    await page.selectOption('#example', 'diamond');
    // Stop immediately after the first batch, before the next timer fires.
    const stopped = await page.evaluate(() => {
        const run = document.querySelector('#run');
        run.click();
        const progress = document.querySelector('#status').textContent;
        run.click();
        return [progress, document.querySelector('#status').textContent];
    });
    assert.match(stopped[0], /64 steps completed/);
    assert.match(stopped[1], /Stopped/);
    assert.equal(await result.textContent(), '');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Finished in'));
    assert.equal(await result.textContent(), '    *\n   ***\n  *****\n *******\n*********\n *******\n  *****\n   ***\n    *\n');
    assert.equal(await page.locator('#encode').isDisabled(), true);
    await page.click('#copy');
    assert.equal(await page.evaluate(() => window.copied), await result.textContent());
    // Compare the actual WOFF2 projection with plain, unshaped text
    // rendered in the same alphabet, one em per line.
    await page.selectOption('#example', 'triangle');
    await page.click('#run');
    await page.click('#encode');
    await page.waitForFunction(() => window.copied?.startsWith('FOR A=1 TO 4↵'));
    const proof = page.locator('#result');
    await proof.evaluate(element => {
        // Compare glyph pixels without overlay scrollbars or scanline
        // rounding differences between Chromium compositor layers.
        element.style.overflow = 'hidden';
        element.style.backgroundImage = 'none';
        element.style.lineHeight = '1';
        element.style.fontFamily = '"CrispBASIC Font"';
        element.style.fontFeatureSettings = '"rlig" 1, "kern" 1';
        element.textContent = window.copied;
    });
    await page.evaluate(() => document.fonts.ready);
    // Capture only settled frames. Headless Chromium can still be
    // compositing the old frame just after toggling font features.
    async function settledPixels() {
        let last = await proof.screenshot();
        for (let i = 0; i < 4; i++) {
            const next = await proof.screenshot();
            if (next.equals(last)) return next;
            last = next;
        }
        throw new Error('Editor output did not settle');
    }
    const shaped = await settledPixels();
    await proof.evaluate(element => {
        element.style.removeProperty('font-family');
        element.textContent = '*\n**\n***\n****';
    });
    assert.ok(shaped.equals(await settledPixels()), 'the standalone font should draw the same triangle');
    assert.deepEqual(errors, []);
});

test('standalone layout runs edited source with JavaScript disabled', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true, javaScriptEnabled: false, viewport: {width: 1280, height: 1500}});
    await page.goto(new URL('../../.build/basic-type/standalone.html', import.meta.url).href);
    const screen = page.locator('pre');
    await page.evaluate(() => document.fonts.ready);
    const first = await screen.screenshot();
    const source = (await screen.textContent()).replace('TO 4', 'TO 6');
    await screen.click();
    await screen.fill(source);
    await screen.press('Tab');
    const second = await screen.screenshot();
    assert.equal(await screen.textContent(), source);
    const calculations = [];
    for (const [program, expected] of [
        ['FOR I=1 TO 48:PRINT ;I:NEXT I', Array.from({length: 48}, (_, i) => i + 1).join('\n')],
        ['FOR I=1 TO 9:S=S+I:NEXT I:PRINT ;S', '45'],
        ['FOR I=1 TO 9:S=S+I:NEXT I:PRINT;S', '45'],
        ['A=255:B=7:PRINT ;A DIV B;",";A MOD B', '36,3'],
    ]) {
        await screen.click();
        await screen.fill(program);
        await screen.press('Tab');
        calculations.push([program, expected, await screen.screenshot()]);
    }
    const longRuns = [];
    for (const sep of [':', '↵', '␤', '␊', '⏎']) {
        await screen.click();
        await screen.fill(['FOR I=1 TO 119', 'A=I', 'NEXT I', 'PRINT ;A'].join(sep));
        await screen.press('Tab');
        longRuns.push([sep, await screen.screenshot()]);
    }
    await screen.click();
    await screen.fill('WIDE:A=-12500:FOR I=1 TO 10000:A=A+1:NEXT I:PRINT ;A:PRINT ;I');
    await screen.press('Tab');
    const signed = await screen.screenshot();
    await screen.click();
    await screen.fill('A$="":FOR I=0 TO 5:A$+=CHR$65+I:NEXT I:PRINT A$;":";LEN(A$)');
    await screen.press('Tab');
    const word = await screen.screenshot();
    const contour = await page.locator('#contour').textContent();
    const contours = [];
    for (const cutoff of [5, 2]) {
        await screen.click();
        await screen.fill(contour.replace('A<5', 'A<' + cutoff));
        await screen.press('Tab');
        contours.push(await screen.screenshot());
    }
    await screen.evaluate(element => {
        element.style.fontFeatureSettings = '"rlig" 0, "kern" 0';
        element.textContent = '1\n3\n6\n10';
    });
    assert.ok(first.equals(await screen.screenshot()));
    await screen.evaluate(element => { element.textContent += '\n15\n21'; });
    assert.ok(second.equals(await screen.screenshot()));
    for (const [program, expected, pixels] of calculations) {
        await screen.evaluate((element, text) => { element.textContent = text; }, expected);
        assert.ok(pixels.equals(await screen.screenshot()), program);
    }
    await screen.evaluate(element => { element.textContent = '119'; });
    const expected = await screen.screenshot();
    await screen.evaluate(element => { element.textContent = '-2500\n10001'; });
    assert.ok(signed.equals(await screen.screenshot()), 'a signed 10,000-iteration loop should render both values');
    await screen.evaluate(element => { element.textContent = 'ABCDEF:6'; });
    assert.ok(word.equals(await screen.screenshot()), 'a string built in a loop should render its value and length');
    for (const [sep, pixels] of longRuns)
        assert.ok(pixels.equals(expected), `240 steps with ${sep} should print 119`);
    for (const [i, text] of ['..#..\n.###.\n#####\n.###.\n..#..', '.....\n..#..\n.###.\n..#..\n.....'].entries()) {
        await screen.evaluate((element, output) => { element.textContent = output; }, text);
        assert.ok(contours[i].equals(await screen.screenshot()), 'the contour should respond to changing the cutoff');
    }
});

test('the cellular automaton encodes inputs and draws with JavaScript disabled', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const url = new URL('../../.build/basic-type/cells.html', import.meta.url).href;
    const page = await browser.newPage({offline: true});
    await page.goto(url);
    await page.locator('#rule').fill('90');
    await page.locator('#seed').fill('0001000');
    await page.locator('#rows').fill('5');
    await page.getByRole('button', {name: 'Draw'}).click();
    const stream = await page.locator('pre').textContent();
    assert.equal(stream.codePointAt(0), 0xf2006 + 90);

    const standalone = await browser.newPage({offline: true, javaScriptEnabled: false});
    await standalone.goto(url);
    await standalone.evaluate(() => document.fonts.ready);
    const screen = standalone.locator('pre');
    await screen.evaluate((el, text) => { el.textContent = text; }, stream);
    const actual = await screen.screenshot();
    await screen.evaluate(el => {
        el.style.fontFeatureSettings = '"rlig" 0, "kern" 0';
        el.textContent = '...#...\n..#.#..\n.#...#.\n#.#.#.#\n.......';
    });
    assert.ok(actual.equals(await screen.screenshot()));
});

test('Courier replays a blocked move, pickup and delivery in the font', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true});
    await page.goto(new URL('../../.build/basic-type/courier.html', import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    const board = page.locator('pre');
    await board.evaluate(el => { el.style.overflow = 'hidden'; });
    async function move(...groups) {
        await board.evaluate((element, movements) => {
            element.focus();
            for (const [direction, steps] of movements) {
                for (let i = 0; i < steps; i++)
                    element.dispatchEvent(new KeyboardEvent('keydown', {key: 'Arrow' + direction}));
            }
        }, groups);
        await board.evaluate(element => element.blur());
    }
    async function checkBoard(expected) {
        const source = await board.textContent();
        const actual = await board.screenshot();
        await board.evaluate((el, text) => {
            el.style.fontFeatureSettings = '"rlig" 0, "kern" 0';
            el.textContent = text;
        }, expected);
        assert.ok(actual.equals(await board.screenshot()), expected);
        await board.evaluate((el, text) => {
            el.style.removeProperty('font-feature-settings');
            el.textContent = text;
        }, source);
    }
    await move(['Right', 2], ['Down', 1]);
    await checkBoard('D.@..\n..#..\n..#..\n..#..\n....P');
    await page.getByRole('button', {name: 'Reset'}).click();
    await move(['Down', 4], ['Right', 4]);
    await checkBoard('D....\n..#..\n..#..\n..#..\n....@\nRETURN TO DOCK');
    await move(['Up', 4], ['Left', 4]);
    await checkBoard('@....\n..#..\n..#..\n..#..\n....P\nDELIVERED');
    await page.locator('#perspective').check();
    await checkBoard('###############\n'.repeat(7) + 'DELIVERED');
});

test('offline interpreter handles input, VDU downloads, graphics, cancellation and errors', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('../../.build/basic-type/run.html', import.meta.url).href);
    const source = page.locator('#source'), status = page.locator('#status');
    const run = async () => {
        await page.click('#run');
        await page.waitForFunction(() => document.getElementById('run').textContent.includes('Run'));
    };
    assert.equal(await page.inputValue('#engine'), 'font');
    await page.selectOption('#engine', 'interpreter');
    assert.equal(await page.isVisible('#encode'), false);
    await source.fill('INPUT name$\nPRINT "Hi ";name$');
    await page.click('#inputArea summary');
    await page.fill('#input', 'Ada');
    await run();
    assert.match(await page.textContent('#result'), /Hi Ada\n$/);
    await source.fill('PRINT STRING$(70,"X")');
    await run();
    assert.equal(await page.textContent('#result'), 'X'.repeat(70) + '\n');
    const pending = page.waitForEvent('download');
    await page.click('#vdu');
    assert.deepEqual(readFileSync(await (await pending).path()), Buffer.from('X'.repeat(70) + '\r\n'));
    await source.fill('REPEAT\nUNTIL FALSE');
    await page.click('#run');
    assert.match(await status.textContent(), /Running/);
    await page.click('#run');
    assert.match(await status.textContent(), /Stopped/);
    assert.equal(await page.isDisabled('#vdu'), true);
    await source.fill('ERROR 42,"test error"');
    await run();
    assert.match(await status.textContent(), /test error/);
    assert.equal(await page.textContent('#result'), '');
    await page.locator('#file').setInputFiles({name: 'hi.bbc', mimeType: 'application/octet-stream',
        buffer: Buffer.from([10,10,0,0xf1,32,34,72,73,34,13,0,255,255])});
    await page.waitForFunction(() => document.getElementById('name').textContent === 'hi.bas');
    await run();
    assert.equal(await page.textContent('#result'), 'HI\n');
    await page.selectOption('#example', 'curves');
    await run();
    assert.equal(await page.isVisible('#graphics'), true);
    assert.ok(await page.locator('#graphics').evaluate(el =>
        el.getContext('2d').getImageData(0,0,el.width,el.height).data.some((n,i) => i%4 !== 3 && n)));
    await page.selectOption('#example', 'total');
    assert.equal(await page.inputValue('#engine'), 'interpreter');
    assert.equal(await page.isVisible('#graphics'), false);
    assert.deepEqual(errors, []);
});

test('live playground shapes the source and desktop expressions in the browser', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 960}});
    await page.goto(new URL('../../.build/basic-type/index.html', import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    const screen = page.locator('#screen');
    const answer = page.locator('#answer');
    assert.equal(await page.locator('.brand').textContent(), 'CrispBASIC Font');
    assert.doesNotMatch(await page.locator('body').innerText(), /\bWord\b|Microsoft/i);
    assert.equal(await page.locator('#download a').first().getAttribute('href'), 'CrispBASICFont.ttf');
    const check = async (target, plain) => {
        // Keep Chromium's fractional scanline gradient and fading overlay
        // scrollbars out of the glyph comparison.
        await target.evaluate(el => {
            el.style.overflow = 'hidden';
            el.style.backgroundImage = 'none';
        });
        const rendered = await target.screenshot();
        await target.evaluate((el, text) => {
            el.style.fontFeatureSettings = '"rlig" 0, "kern" 0';
            el.textContent = text;
        }, plain);
        assert.ok(rendered.equals(await target.screenshot()), 'Rendered text should match ' + plain);
        await target.evaluate(el => el.style.removeProperty('font-feature-settings'));
    };
    await page.fill('#source', 'A=6\nB=7\nPRINT ;A*B');
    assert.equal(await screen.textContent(), 'A=6↵B=7↵PRINT ;A*B');
    await check(screen, '42');
    await page.click('#reset');
    assert.match(await screen.textContent(), /FOR I=1 TO 6/);
    await page.fill('#formula', 'print ; ( 2 + 3 ) * ( 4 - 1 )');
    assert.equal(await answer.textContent(), 'print ; ( 2 + 3 ) * ( 4 - 1 )');
    await check(answer, '15');
    await page.fill('#formula', 'FOR I=1 TO 119:A=I:NEXT I:PRINT ;A');
    await check(answer, '119');
    await page.setViewportSize({width: 375, height: 820});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
});

test('offline selection runner accepts document paragraphs and interactive input', async () => {
    const {runSelection} = await import('../../.build/basic-type/runtime/selection.mjs');
    const text = async (...args) => Buffer.from(await runSelection(...args)).toString('latin1');
    assert.equal(await text('FOR I=1 TO 3\r  PRINT ;I*I\rNEXT\vPRINT “Done”\r'), '1\r\n4\r\n9\r\nDone\r\n');
    const prompts = [];
    assert.equal(await text('INPUT A%\rPRINT;A%+2', {ask(prompt, type) {
        prompts.push([prompt, type]);
        return '40';
    }}), '? \r\n42\r\n');
    assert.deepEqual(prompts, [['?', 'line']]);
    await assert.rejects(runSelection(' \r'), /Select one or more lines/);
    await assert.rejects(runSelection('ERROR 42,"bad"'), /bad/);
});

test('standalone colour and cursor instructions react to changed operands with scripting off', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {default: target} = await import('./target.json', {with: {type: 'json'}});
    const {program} = compileGrid('COLOUR 128:COLOUR 1:PRINT "ABC":COLOUR 143:PRINT "C"');
    const cp = String.fromCodePoint;
    const cases = [1, 4].map(ink => ({row: {}, program: program.replace(cp(target.colourBase + 1), cp(target.colourBase + ink)),
        colours: Buffer.from([17, 128, 17, ink, 65, 66, 67, 13, 10, 17, 143, 67, 13, 10])}));
    const swatches = compileGrid('MODE 8:COLOUR 144:PRINT "AB":COLOUR 255:PRINT "CD"');
    for (const paper of [144, 208, 254]) {
        cases.push({row: {}, program: swatches.program.replace(cp(target.paletteBase + 1),
            cp(target.paletteBase + 1 + paper - 144)),
            colours: Buffer.from([22, 8, 17, paper, 65, 66, 13, 10, 17, 255, 67, 68, 13, 10])});
    }
    // The second unit move changes the position of both subsequent fields.
    const c = target.cursorBase, end = cp(target.packedPrintBase + 96);
    const field = (dx, dy, value) => cp(c + 1 + dx, c + 6, c + 4 + dy, c + 10 + value, c + 8);
    for (const [dx, dy, text] of [[1, 0, ' 1 2\n   3'], [0, 1, ' 1\n 2\n 3']]) {
        cases.push({row: {}, program: field(0, 0, 1) + field(dx, dy, 2) + field(0, 1, 3) + end, text});
    }
    await verifyLayout(cases);
    for (const {row, text} of cases) assert.ok(row.pixelsMatch, text ?? 'colour control');
});

test('font mode exports the current numeric answers with the arithmetic intact', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true});
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard',
        {value: {writeText: async text => { window.copied = text; }}}));
    await page.goto(new URL('../../.build/basic-type/run.html#portions', import.meta.url).href);
    assert.equal(await page.inputValue('#input'), '23,5');
    assert.equal(await page.textContent('#result'), 'Items, people\nEach gets 4\nLeft over 3\n');
    await page.fill('#input', '32,6');
    assert.equal(await page.textContent('#result'), '');
    assert.equal(await page.isDisabled('#encode'), true);
    await page.click('#run');
    assert.equal(await page.textContent('#result'), 'Items, people\nEach gets 5\nLeft over 2\n');
    await page.click('#encode');
    assert.match(await page.evaluate(() => window.copied), /A=32↵B=6↵.*A DIV B.*A MOD B/);
});

test('standalone colour font paints all four bands and follows edits to exported controls', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/ramps.bas', import.meta.url), 'utf8');
    const {program} = compileGrid(source);
    const changed = [...program];
    changed[1] = changed[3];
    const cases = [source, source.replace('count%=8', 'count%=4 OR count%=8')].map((input, i) => ({
        row: {}, program: i ? changed.join('') : program,
        graphics: execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: join(import.meta.dirname, '../..'), input})
    }));
    assert.notDeepEqual(cases[0].graphics, cases[1].graphics);
    await verifyLayout(cases);
    for (const {row} of cases) assert.equal(row.pixelsMatch, true);
});

test('bitmap origin, ink and radius stay live after exporting the program', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/orbits.bas', import.meta.url), 'utf8');
    const {program} = compileGrid(source);
    const changed = [...program];
    // Shift the first centre right one pixel, change blue to red and
    // reduce its radius. Leave the other rings and all padding untouched.
    for (const [index, delta] of [[1, 1], [5, -3], [6, -17]])
        changed[index] = String.fromCodePoint(changed[index].codePointAt(0) + delta);
    const variant = source.replace('69,118,49,0,0,255', '70,118,32,255,0,0');
    const cases = [source, variant].map((input, i) => ({
        row: {}, program: i ? changed.join('') : program,
        graphics: execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: join(import.meta.dirname, '../..'), input})
    }));
    assert.notDeepEqual(cases[0].graphics, cases[1].graphics);
    await verifyLayout(cases);
    for (const {row} of cases) assert.equal(row.pixelsMatch, true);
});

test('PLOT places edited points, flips shared vertices and draws segmented lines', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const point = 'CLS:PLOT 69,62,20:END';
    const changed = [...compileGrid(point).program];
    changed[1] = String.fromCodePoint(changed[1].codePointAt(0) - 1);
    const cases = [point, point.replace('62', '60'),
        'CLS:PLOT 70,0,0:PLOT 6,60,88:PLOT 22,160,188:PLOT 70,160,188:END',
        'CLS:PLOT 4,1278,1022:PLOT 5,1234,992:PLOT 21,1234,0:END',
        readFileSync(new URL('./examples/plot.bas', import.meta.url), 'utf8')
    ].map((input, i) => ({
        row: {}, program: i === 1 ? changed.join('') : compileGrid(input).program,
        graphics: execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: join(import.meta.dirname, '../..'), input})
    }));
    await verifyLayout(cases);
    for (const [i, {row}] of cases.entries()) assert.equal(row.pixelsMatch, true, 'PLOT case ' + i);
});

test('MODE 8 draws coloured chords and odd vertices in the standalone font', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid, createRunner} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/curves.bas', import.meta.url), 'utf8');
    const run = createRunner(readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url)), {vdu: true});
    const cases = [source, source.replaceAll('3*a', '2*a').replaceAll('460', '303').replace('MOD 7', 'MOD 5'),
        'MODE 8:GCOL 0,4:MOVE 1279,1023:DRAW 0,7:GCOL 0,2:DRAW 511,1021:DRAW 511,1021'
    ].map(input => {
        const graphics = execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: join(import.meta.dirname, '../..'), input});
        assert.deepEqual(Buffer.from(run(input)), graphics);
        return {row: {}, program: compileGrid(input).program, graphics};
    });
    await verifyLayout(cases);
    for (const [i, {row}] of cases.entries()) assert.equal(row.pixelsMatch, true, 'MODE 8 case ' + i);
});

test('chart heights stay live after export and grid spacing follows the axis loop', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/chart.bas', import.meta.url), 'utf8');
    const {program} = compileGrid(source);
    // Raise every sample ten units. The relative stroke choices stay identical.
    const shifted = [...program];
    for (let j = shifted.length - 3; j > shifted.length - 25; j -= 3)
        shifted[j] = String.fromCodePoint(shifted[j].codePointAt(0) + 100);
    const cases = [source, source.replace('22,48.5,35,90,138.5,110,156,132', '32,58.5,45,100,148.5,120,166,142'),
        source.replace('30 TO 180 STEP 30', '60 TO 180 STEP 60')].map((input, i) => ({
        row: {}, program: i === 1 ? shifted.join('') : compileGrid(input).program,
        graphics: execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: join(import.meta.dirname, '../..'), input})
    }));
    assert.notDeepEqual(cases[0].graphics, cases[1].graphics);
    await verifyLayout(cases);
    for (const {row} of cases) assert.equal(row.pixelsMatch, true);
});

test('Hofstadter Q changes term and decrease count from encoded index operands alone', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {default: target} = await import('./target.json', {with: {type: 'json'}});
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/q.bas', import.meta.url), 'utf8');
    const {program} = compileGrid(source);
    const changed = [...program].map(c => c.codePointAt(0));
    const base = target.hofstadterBase;
    const slots = changed.flatMap((v, i) => v >= base && v < base + 32 ? [i] : []);
    for (const index of slots.slice(-2)) {
        changed[index] = base + 31;
        changed[index + 1] += Math.floor(99999/32) - Math.floor(12344/32);
    }
    const cases = [source, source.replace('12345', '100000')].map((input, i) => ({
        row: {}, program: i ? String.fromCodePoint(...changed) : program,
        text: execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '-'],
            {cwd: join(import.meta.dirname, '../..'), input, encoding: 'utf8'})
    }));
    assert.notEqual(cases[0].text, cases[1].text);
    await verifyLayout(cases);
    for (const {row} of cases) assert.equal(row.pixelsMatch, true);
});

test('hex word output follows table and operand edits in the exported font stream', async () => {
    const {verifyLayout} = await import('./audit-browser.mjs');
    const {compileGrid} = await import('./runner.mjs');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(new URL('./examples/mix.bas', import.meta.url), 'utf8');
    const {program} = compileGrid(source);
    const cases = [source, source.replace('0,1,2,3', '7,1,2,3'), source.replace('&00000001', '&00000002')]
        .map((input, i) => {
            const edited = [...program];
            const index = 7*18 + (i === 1 ? 2 : 1);
            if (i) edited[index] = String.fromCodePoint(edited[index].codePointAt(0) + (i === 1 ? 7 : 1));
            const text = execFileSync(process.execPath, ['experiments/basic-type/run.mjs', '--interpreter', '-'],
                {cwd: join(import.meta.dirname, '../..'), input, encoding: 'utf8'});
            return {row: {}, program: edited.join(''), text};
        });
    assert.equal(new Set(cases.map(c => c.text)).size, 3);
    await verifyLayout(cases);
    for (const {row} of cases) assert.equal(row.pixelsMatch, true);
});

test('hosted WebKit preview keeps edits current and reuses shaped examples', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.addInitScript(() => Object.defineProperty(navigator, 'vendor', {value: 'Apple Computer, Inc.'}));
    await page.route('https://preview.test/**', route => {
        const name = new URL(route.request().url()).pathname.slice(1) || 'index.html';
        if (!['index.html', 'preview.js', 'playground.js', 'CrispBASICFont.ttf'].includes(name))
            return route.abort();
        return route.fulfill({path: join(import.meta.dirname, '../../.build/basic-type', name)});
    });
    await page.goto('https://preview.test/');
    const ready = text => page.waitForFunction(text => {
        const screen = document.querySelector('#screen');
        return screen.textContent.includes(text) && !!screen.querySelector('svg path');
    }, text);
    await ready('TO 6');
    await page.getByText('Squares', {exact: true}).click();
    await ready('TO 9');
    await page.getByText('Greeting', {exact: true}).click();
    await ready('Hello, BASIC');
    const screen = page.locator('#screen');
    const greeting = await screen.innerHTML();
    // Cached switches must finish during the click, without another worker round trip.
    assert.deepEqual(await page.evaluate(() => [1, 3].map(i => {
        document.querySelectorAll('button')[i].click();
        return document.querySelectorAll('#screen path').length;
    })), [51, 48]);
    await page.fill('#source', 'PRINT;2+3');
    await page.fill('#source', 'PRINT;6*7');
    await ready('PRINT;6*7');
    await page.waitForSelector('#answer svg path');
    const paths = el => [...el.querySelectorAll('path')].map(path => path.outerHTML);
    assert.deepEqual(await screen.evaluate(paths), await page.locator('#answer').evaluate(paths));
    await page.click('#reset');
    assert.equal(await screen.innerHTML(), greeting);
});

test('editor compares every engine and example pairing with interpreter output', async t => {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    t.after(() => browser.close());
    const page = await browser.newPage({offline: true});
    await page.goto(new URL('../../.build/basic-type/run.html#q', import.meta.url).href);
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Finished'));
    assert.match(await page.textContent('#result'), /Downward steps: 6081 so far/);
    const rows = await page.evaluate(async () => {
        const id = name => document.getElementById(name);
        const change = (name, value) => {
            id(name).value = value;
            id(name).dispatchEvent(new Event('change'));
        };
        const options = name => [...id(name).options].map(o => o.value).filter(Boolean);
        const rows = [];
        for (const engine of options('engine')) {
            change('engine', engine);
            for (const name of options('example')) {
                change('example', name);
                id('run').click();
                const start = performance.now();
                while (id('run').textContent.includes('Stop')) {
                    await new Promise(resolve => setTimeout(resolve, 10));
                    if (performance.now() - start > 90000) throw Error(engine + '/' + name + ' timed out');
                }
                const canvas = id('graphics');
                rows.push({
                    engine, name, selected: id('engine').value, file: id('name').textContent,
                    error: id('status').classList.contains('error'), status: id('status').textContent,
                    output: [id('result').textContent, canvas.hidden ? null : canvas.toDataURL()]
                });
            }
        }
        return rows;
    });
    assert.equal(rows.length, 144);
    for (const {engine, name, selected, file, status, error, output} of rows) {
        const label = engine + '/' + name;
        assert.equal(selected, engine, label);
        assert.equal(file, name + '.bas', label);
        assert.equal(error, false, label + ' ' + status);
        const reference = rows.find(row => row.engine === 'interpreter' && row.name === name);
        assert.deepEqual(output, reference.output, label);
        assert.ok(output[0] || output[1], label);
    }
});
