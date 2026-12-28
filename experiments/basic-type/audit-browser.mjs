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
        for (const {row, program, text, colours} of cases) {
            const actual = await render(program, true);
            row.pixelsMatch = actual.equals(await render(colours ? displayVDU(colours).runs : text, false));
        }
        return browser.version();
    } finally { await browser.close(); }
}
