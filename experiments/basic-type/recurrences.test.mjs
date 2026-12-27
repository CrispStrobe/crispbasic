// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as hb from 'harfbuzzjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileRecurrences} from './recurrences.mjs';

const fib = `@%=5
DIM terms%(2)
terms%()=2,3,7
FOR count%=1 TO 4
  PRINT terms%(0);
  PROCshift(terms%())
NEXT
PRINT " done"
END
DEF PROCshift(window%())
LOCAL slot%,total%
total%=SUM(window%())
FOR slot%=1 TO DIM(window%(),1)
  window%(slot%-1)=window%(slot%)
NEXT
window%(slot%-1)=total%
ENDPROC`;

const ratio = `height%=4
field%=4
@%=field%
FOR row%=1 TO height%
  PRINT SPC(field%*(height%-row%)/2);
  term%=1
  FOR element%=1 TO row%
    PRINT term%;
    term%=term%*(row%-element%)/element%+0.5
  NEXT
  PRINT
NEXT`;

const tables = `height%=3
DIM earlier%(height%),later%(height%)
later%()=0
later%(0)=2
FOR row%=0 TO height%-1
  PRINT TAB(8-2*row%);later%(0);
  IF row%>0 THEN
    FOR element%=1 TO row%
      later%(element%)=earlier%(element%)+earlier%(element%-1)
      PRINT RIGHT$("     "+STR$(later%(element%)),6);
    NEXT
  ENDIF
  PRINT
  earlier%()=later%()
NEXT
END`;

const compile = s => compileRecurrences(parseCompilerSource(s), 'recurrence.bas');

test('emits bounded WIDE recurrence and fixed-field operations', () => {
    const fibOps = compile(fib);
    const alternate = compile(fib.replace('terms%()=2,3,7', 'terms%()=5,9,13'));
    assert.equal(fibOps.wide, true);
    assert.match(fibOps.program, /MA=A↵A=3↵MB=A/);
    assert.match(fibOps.program, /A=MA↵PRINT #5A;↵A=0↵A=A\+MA↵A=A\+MB↵A=A\+MC↵MA=A/);
    assert.equal(fibOps.program.split('↵').slice(6).join('↵'), alternate.program.split('↵').slice(6).join('↵'));
    assert.match(compile(ratio).program, /A=MD↵A=A\+MC↵MD=A↵A=MC↵A=A\+MB↵MC=A/);
    assert.match(compile(ratio).program, /PRINT #4A;/);
    assert.match(compile(tables).program, /A=MA↵PRINT ;A;↵A=MB↵PRINT #6A;/);
    for (const program of [fib, ratio, tables]) assert.ok(compile(program).lines.length <= 2048);
});

test('refuses changes to recurrence, array shape, print fields and formatting', () => {
    for (const program of [
        fib.replace('@%=5', '@%=3'),
        fib.replace('PRINT terms%(0);', 'PRINT terms%(1);'),
        fib.replace('slot%-1)=window%', 'slot%)=window%'),
        fib.replace('total%=SUM', 'total%=-SUM'),
        fib.replace('TO 4', 'TO 200'),
        ratio.replace('+0.5', '+1'),
        ratio.replace('row%-element%', 'row%+element%'),
        ratio.replace('height%=4', 'height%=17'),
        tables.replace('earlier%(element%-1)', 'earlier%(element%)'),
        tables.replace('DIM earlier%(height%),later%(height%)', 'DIM earlier%(height%),other%(height%)'),
        tables.replace('STR$(later%', 'STR$~(later%')
    ]) assert.equal(compile(program), undefined);
});

function render(compiled, font) {
    const buffer = new hb.Buffer();
    buffer.addText(compiled.program);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer, []);
    const glyphs = buffer.getGlyphInfosAndPositions().map(glyph => font.glyphName(glyph.codepoint));
    const tail = glyphs.indexOf('tail');
    assert.ok(tail >= 0, 'standalone shaping should finish');
    const output = [];
    for (const glyph of glyphs.slice(0, tail)) {
        if (glyph === 'erased') continue;
        const cell = /^R\d+C(\d+)$/.exec(glyph);
        if (cell) output.push(Number(cell[1]));
        else if (/^cr\d+$/.test(glyph)) output.push(13, 10);
        else assert.fail('Unexpected output glyph ' + glyph);
    }
    return Buffer.from(output);
}

test('WIDE scratch and formatting shape variant outputs byte for byte', () => {
    const bytes = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
    const font = new hb.Font(new hb.Face(new hb.Blob(Uint8Array.from(bytes).buffer)));
    for (const [source, expected] of [
        [fib, '    2    3    7   12 done\r\n'],
        [ratio, '         1\r\n       1   1\r\n     1   2   1\r\n   1   3   3   1\r\n'],
        [tables, '        2\r\n      2     2\r\n    2     4     2\r\n']
    ]) assert.deepEqual(render(compile(source), font), Buffer.from(expected));
});
