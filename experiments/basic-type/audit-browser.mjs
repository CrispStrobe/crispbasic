// SPDX-License-Identifier: BSD-3-Clause
// Cross-check the WOFF2 in an offline page using the reference VDU output.
import target from './target.json' with {type: 'json'};
import {displayVDU} from './console.mjs';
import {chromium} from 'playwright-core';

export async function verifyLayout(cases) {
    const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    try {
        const page = await browser.newPage({offline: true, javaScriptEnabled: false, viewport: {width: 1900, height: 1100}});
        await page.goto(new URL('../../.build/basic-type/standalone.html', import.meta.url).href);
        const screen = page.locator('pre');
        await screen.evaluate(async (el, {columns, rows}) => {
            el.style.width = (columns * 12) + 'px';
            el.style.height = (rows * 20) + 'px';
            document.querySelector('main').style.width = (columns * 12 + 48) + 'px';
            el.style.overflow = 'hidden';
            await document.fonts.ready;
            if (!document.fonts.check('20px "CrispBASIC Font"')) throw Error('CrispBASICFont.woff2 failed to load');
        }, target);
        async function render(text, enabled) {
            await screen.evaluate((el, {text, enabled}) => {
                el.style.fontFeatureSettings = enabled ? '"rlig" 1, "kern" 1' : '"rlig" 0, "kern" 0';
                if (typeof text === 'string') el.textContent = text;
                else el.replaceChildren(...text.map(run => {
                    const span = document.createElement('span');
                    span.style.color = run.fg ?? '#fff';
                    span.style.backgroundColor = run.bg ?? '#000';
                    span.textContent = run.text;
                    return span;
                }));
            }, {text, enabled});
            return screen.screenshot();
        }
        // Replay the interpreter's VDU commands independently of font glyphs.
        // Compare the entire drawing with CSS rectangles in the same position.
        async function referenceGraphics(bytes) {
            const rectangles = [], lit = new Set();
            const context = {
                fillRect(x, y, w, h) {
                    let colour = this.fillStyle;
                    if (w === 1 && h === 1) {
                        const key = x + ',' + y;
                        if (this.globalCompositeOperation === 'difference')
                            colour = lit.has(key) ? '#000' : '#fff';
                        if (colour === '#fff') lit.add(key);
                        else lit.delete(key);
                    }
                    rectangles.push([colour, x, y, w, h]);
                },
            };
            const canvas = {getContext: () => context};
            const view = displayVDU(bytes, canvas);
            if (!view.graphics || view.unsupported.length || rectangles.length < 2)
                throw Error('Could not render the graphics reference');
            await screen.evaluate((el, {width, height, rectangles}) => {
                const picture = document.createElement('span');
                picture.style.cssText = 'display:block;position:relative;width:' + width + 'px;height:' + height + 'px';
                for (const [colour, x, y, w, h] of rectangles) {
                    const tile = document.createElement('span');
                    Object.assign(tile.style, {position: 'absolute', backgroundColor: colour,
                        left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'});
                    picture.append(tile);
                }
                el.replaceChildren(picture);
            }, {width: canvas.width, height: canvas.height, rectangles});
            return screen.screenshot();
        }
        for (const {row, program, text, colours, graphics} of cases) {
            const actual = await render(program, true);
            const reference = graphics ? await referenceGraphics(graphics) :
                await render(colours ? displayVDU(colours).runs : text, false);
            row.pixelsMatch = actual.equals(reference);
        }
        return browser.version();
    } finally { await browser.close(); }
}
