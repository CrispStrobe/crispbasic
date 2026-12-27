import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import wawoff from 'wawoff2';
import { Shaper } from './.build/src/shape.ts';

const dir = new URL('../../.build/crispbasic-font/', import.meta.url);
const names = JSON.parse(readFileSync(new URL('.build/names.json', import.meta.url)));
const ttf = new Shaper({ names, bytes: readFileSync(new URL('CrispBASIC.ttf', dir)) });
const woff = new Shaper({ names, bytes: await wawoff.decompress(readFileSync(new URL('CrispBASIC.woff2', dir))) });
const html = readFileSync(new URL('index.html', dir), 'utf8');
const demos = [...html.matchAll(/<pre [^>]*>([^<]*)<\/pre>/g)].map(match => match[1]);
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1) + '\n').join('');

const programs = [
  [demos[0], rows(8, i => `${i} x ${i} = ${i * i}`)],
  [demos[1], rows(8, i => '* '.repeat(i))],
  [demos[2], '0\n1\n1\n2\n3\n5\n8\n13\n21\n34\n'],
  [demos[3], 'Even\n'],
  [demos[4], 'Hello, CrispBASIC!\n'],
  ['PRINT ;6*7', '42\n'],
  ['PRINT ;(2+7)*4-3', '33\n'],
  ['PRINT ;23 DIV 5;":";23 MOD 5', '4:3\n'],
  ['LET n%=8:PRINT "n=";n%:REM ignore PRINT 0', 'n=8\n'],
  ['PRINT "REM: PRINT ; C:\\test"', 'REM: PRINT ; C:\\test\n'],
  ['PRINT ;LEN("hello");" ";ABS(-8)', '5 8\n'],
  ['FOR I%=5 TO 1 STEP -2:PRINT ;I%;:NEXT I%', '531'],
  ['I=0:WHILE I<3:I=I+1:PRINT ;I:ENDWHILE', '1\n2\n3\n'],
  ['I=3:REPEAT:PRINT ;I:I=I-1:UNTIL I=0', '3\n2\n1\n'],
  ['IF 0 THEN PRINT "bad" ELSE PRINT "ok"', 'ok\n'],
  ['IF 3<>4 THEN PRINT "yes"', 'yes\n'],
  ['N=17:IF N MOD 2=0 THEN PRINT "Even" ELSE PRINT "Odd"', 'Odd\n'],
  ['PRINT "done":END:PRINT "bad"', 'done\n'],
];

test('the offline page has five editable programs and no script', () => {
  assert.equal(demos.length, 5);
  assert.doesNotMatch(html, /<script/i);
});

for (const [source, output] of programs) {
  test(source, () => {
    for (const font of [ttf, woff]) assert.deepEqual(font.run(source), { source, output });
  });
}

test('errors and subsequent edits use fresh state', () => {
  for (const font of [ttf, woff]) {
    assert.match(font.run('PRINT 1 DIV 0').error, /zero/);
    assert.equal(font.run('PRINT 1 DIV 2').output, '0\n');
  }
});

test('native CrispBASIC agrees on the same one-liners', { skip: !process.env.CRISP_FONT_NATIVE }, t => {
  const temp = mkdtempSync(join(tmpdir(), 'crispbasic-font-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const file = join(temp, 'line.bas');
  for (const [source] of programs) {
    writeFileSync(file, source + '\n');
    const native = execFileSync(process.execPath, ['bin/crispbasic.mjs', file], {
      cwd: new URL('../../', import.meta.url),
      encoding: 'latin1',
    });
    assert.equal(ttf.run(source).output, native.replaceAll('\r\n', '\n'), source);
  }
});
