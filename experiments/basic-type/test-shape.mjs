// SPDX-License-Identifier: BSD-3-Clause
// Shape the actual instruction stream, including changes made after
// compilation. Do not invoke the compiler again or resume a suspended run.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as hb from 'harfbuzzjs';
import target from './target.json' with {type: 'json'};

const bytes = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const font = new hb.Font(new hb.Face(new hb.Blob(Uint8Array.from(bytes).buffer)));

export function render(program) {
    const buffer = new hb.Buffer();
    buffer.addText(program);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    let text = '', row = 0, column = 0;
    for (const {codepoint, xAdvance} of buffer.getGlyphInfosAndPositions()) {
        const name = font.glyphName(codepoint);
        if (name === 'erased' && xAdvance === 0) continue;
        if (name === 'tail') return text;
        const cell = /^R(\d+)C(\d+)$/.exec(name);
        if (cell) {
            assert.ok(row < target.rows);
            assert.equal(+cell[1], row);
            assert.equal(xAdvance, 600);
            assert.ok(++column <= target.columns);
            text += String.fromCharCode(+cell[2]);
        } else if (/^cr\d+$/.test(name)) {
            assert.equal(xAdvance, column ? -600 * column : 0);
            assert.ok(row < target.rows || (row === target.rows && !column));
            row++;
            column = 0;
            text += '\r\n';
        } else assert.fail('Unexpected standalone glyph ' + name);
    }
    assert.fail('Standalone font did not finish');
}
