// SPDX-License-Identifier: BSD-3-Clause
import * as hb from 'harfbuzzjs';

// Execute the unmodified font with the same default features as native layout.
// Send outlines so WebKit never needs to shape the program on the UI thread.
const bytes = await fetch('CrispBASICFont.ttf').then(response => {
    if (!response.ok) throw new Error(response.statusText);
    return response.arrayBuffer();
});
const face = new hb.Face(new hb.Blob(bytes));
const font = new hb.Font(face);
const {upem} = face;
const {ascender} = font.hExtents();
const paths = new Map();

self.onmessage = ({data: text}) => {
    const buffer = new hb.Buffer();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    const glyphs = [];
    let x = 0, y = ascender, width = 1, height = upem;
    for (const {codepoint, xAdvance, yAdvance, xOffset, yOffset} of buffer.getGlyphInfosAndPositions()) {
        if (!paths.has(codepoint)) paths.set(codepoint, font.glyphToPath(codepoint));
        const d = paths.get(codepoint);
        if (d) {
            glyphs.push([d, x + xOffset, y - yOffset]);
            const box = font.glyphExtents(codepoint);
            width = Math.max(width, x + xOffset + box.xBearing + box.width);
            height = Math.max(height, y - yOffset - box.yBearing - box.height);
        }
        x += xAdvance;
        y -= yAdvance;
    }
    width = Math.max(width, x);
    height = Math.ceil(height / upem) * upem;
    self.postMessage({text, glyphs, width, height, upem});
};
self.postMessage('ready');
