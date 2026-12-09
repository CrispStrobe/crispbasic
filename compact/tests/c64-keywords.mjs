// What the screen, graphics, sound and clock keywords do on the C64 build:
// compact/build/c64/cbasic.prg on the floooh/chips C64 core (Pascual's KERNAL),
// typed through the KERNAL keyboard buffer, checked through RAM (the bitmap
// under the KERNAL ROM, its colour matrix under the I/O area), colour RAM,
// screen RAM, the rendered frame (VIC-II registers are not readable through
// the core) and the SID's audio samples.
//   BW_CHIPS=... C64_ROMS=... node compact/tests/c64-keywords.mjs [compact/build/c64]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as c64 from '../harness/c64.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2] || path.join(here, '..', 'build', 'c64');
const img = c64.loadImage(dir);
let fails = 0, n = 0;
const ok = (cond, what) => { n++; if (cond) console.log(`ok   c64: ${what}`); else { fails++; console.log(`FAIL c64: ${what}`); } };

function machine() {
  const m = c64.machine(img);
  if (!m.untilWaiting()) throw new Error('no Ready prompt');
  return m;
}
// bitmap pixel (C64 coordinates) and the colour matrix cell holding it
const BM = 0xE000, BMCOL = 0xD000;
const pixel = (m, x, y) => (m.ram(BM + (y >> 3) * 320 + (x & ~7) + (y & 7)) >> (7 - (x & 7))) & 1;
const cell = (m, x, y) => m.ram(BMCOL + (y >> 3) * 40 + (x >> 3));
// the display window starts at (32, 36) of bw_rgba's 392x272 visible area
const DX = 32, DY = 36;

{ // MODE 2, PLOT, DRAW on the hires bitmap; 640x400 logical coordinates halved
  const m = machine();
  m.cmd('10 MODE 2:PLOT 0,0,1:PLOT 100,100,2:MOVE 0,200:DRAW 638,0,3');
  m.cmd('20 GOTO 20');
  m.type('RUN\n');
  m.run(150);
  ok(pixel(m, 0, 199) === 1 && cell(m, 0, 199) >> 4 === 7, 'PLOT 0,0,1: pixel (0,199) set, cell in pen 1 (yellow)');
  ok(pixel(m, 50, 149) === 1 && cell(m, 50, 149) >> 4 === 3, 'PLOT 100,100,2: pixel (50,149) set in pen 2 (cyan)');
  ok(pixel(m, 0, 99) === 1 && pixel(m, 319, 199) === 1, 'DRAW from (0,200) to (638,0): both ends');
  ok([129, 130, 131].some(y => pixel(m, 100, y)) && pixel(m, 100, 120) === 0, 'DRAW: a point in the middle of the line, nothing beside it');
  ok((cell(m, 160, 50) & 15) === 6 && pixel(m, 160, 50) === 0, 'the rest of the bitmap is paper (pen 0, blue)');
  ok(m.colourAt(DX, DY + 199) === 7 && m.colourAt(DX + 50, DY + 149) === 3 && m.colourAt(DX + 1, DY + 198) === 6,
    'the VIC-II shows the bitmap (bank 3, matrix $D000, bitmap $E000)');
  M_stop(m);
  const out = m.untilWaiting() && m.text();
  ok(/Break in 20\n$/.test(out), 'RUN/STOP stops the program' + (/Break in 20\n$/.test(out) ? '' : ': ' + JSON.stringify(m.text().slice(-60))));
  m.run(2);
  ok(m.colourAt(DX, DY + 199) === 6 && m.screen().some(l => l === 'Break in 20'), 'back to the text screen at Ready');
  m.cmd('DRAW 0,0');                 // from the last point (638,0), pen 3 kept; enters the bitmap again, cleared
  ok(pixel(m, 100, 199) === 1 && pixel(m, 50, 149) === 0, 'DRAW in text mode: a fresh bitmap, the last pen and position');
  m.destroy();
}
function M_stop(m) {
  m.M._bw_key_down(m.h, 0x03); m.run(5); m.M._bw_key_up(m.h, 0x03);
}

{ // pen 0 (the paper's colour) clears pixels; INK recolours bitmap cells
  const m = machine();
  m.cmd('10 MODE 2:MOVE 0,398:DRAW 100,398,1:PLOT 20,398,0:INK 1,6:INK 0,0');
  m.cmd('20 GOTO 20');
  m.type('RUN\n');
  m.run(150);
  ok(pixel(m, 5, 0) === 1 && pixel(m, 10, 0) === 0, 'PLOT in the paper pen clears the pixel');
  ok(cell(m, 5, 0) === 0x20, 'INK 1,6 / INK 0,0: the cell is red (CPC 6) on black (CPC 0)');
  M_stop(m); m.untilWaiting();
  m.destroy();
}

{ // LOCATE moves the text cursor; PRINT's comma zones follow it; CLS clears
  const m = machine();
  m.cmd('PRINT "JUNK"');
  m.cmd('CLS:LOCATE 10,5:PRINT "X","Y"');
  const s = m.screen();
  ok(s[4][9] === 'X', 'LOCATE 10,5 puts the next character at column 10, row 5');
  ok(s[4][13] === 'Y', 'the comma zone after LOCATE counts from the new column');
  ok(!s.some(l => l.includes('JUNK')) && s[0] === '', 'CLS cleared the screen');
  m.destroy();
}

{ // PEN colours text (colour RAM), PAPER the background, BORDER the border
  const m = machine();
  m.cmd('CLS:PEN 2:LOCATE 1,10:PRINT "P";:PEN 1');
  ok(m.mem(0xD800 + 9 * 40) === 3, 'PEN 2: the character in pen 2 (cyan) in colour RAM');
  ok(m.mem(0xD800 + 10 * 40) === 7, 'PEN 1: "Ready" in pen 1 (yellow)');
  m.cmd('BORDER 6:PAPER 3');
  m.run(2);
  const W = m.width(), H = m.height();
  ok(m.colourAt(4, 4) === 2, 'BORDER 6: the border is red');
  ok(m.colourAt(W >> 1, H >> 1) === 2, 'PAPER 3 (pen 3, red): the background is red');
  m.cmd('INK 3,20');
  m.run(2);
  ok(m.colourAt(W >> 1, H >> 1) === 3, 'INK 3,20 recolours the paper pen: background cyan');
  m.cmd('INK 2,24');
  ok(m.mem(0xD800 + 9 * 40) === 7, 'INK 2,24: text drawn in pen 2 becomes yellow');
  ok(/Improper argument/.test(m.cmd('BORDER 27')), 'BORDER 27: Improper argument');
  m.destroy();
}

{ // INKEY$ returns "" at once, and a key once one is pressed
  const m = machine();
  m.cmd('10 N=0');
  m.cmd('20 A$=INKEY$:N=N+1:IF A$="" THEN 20');
  m.cmd('30 PRINT "KEY ";A$;N>1');
  const s = m.out.length;
  m.type('RUN\n');
  m.run(30);
  ok(!/KEY/.test(Buffer.from(m.out.slice(s)).toString('latin1')), 'the INKEY$ loop runs without waiting for a key');
  m.key('q');
  m.untilWaiting();
  ok(Buffer.from(m.out.slice(s)).toString('latin1').includes('KEY q-1'), 'INKEY$ returned the key after polling ""');
  m.destroy();
}

{ // TIME counts 1/300 s
  const m = machine();
  const t1 = parseFloat(m.cmd('PRINT TIME')), s1 = m.slices();
  m.run(150);
  const t2 = parseFloat(m.cmd('PRINT TIME')), s2 = m.slices();
  const ratio = (t2 - t1) / ((s2 - s1) * 6);     // 6 ticks per 20 ms slice
  ok(t1 > 0 && Math.abs(ratio - 1) < 0.05, `TIME advances 300 per second (${t2 - t1} ticks in ${s2 - s1} slices)`);
  ok(parseFloat(m.cmd('T=TIME:FOR I=1 TO 300:NEXT:PRINT TIME-T')) > 0, 'TIME advances while a program runs');
  m.destroy();
}

{ // SOUND plays a SID tone for its duration; a busy voice makes SOUND wait
  const m = machine();
  m.cmd('SOUND 1,142,50,15');
  m.audioLevel();
  m.run(5);
  ok(m.audioLevel() > 0.01, 'SOUND 1,142,50,15: a tone while the note lasts');
  m.run(40);
  m.audioLevel();
  m.run(5);
  ok(m.audioLevel() < 0.001, 'silent after 0.5 s');
  m.cmd('SOUND 2,142,50,0');
  m.audioLevel(); m.run(5);
  ok(m.audioLevel() < 0.001, 'volume 0 is silent');
  m.run(30);
  const out = m.cmd('T=TIME:SOUND 4,142,30,15:SOUND 4,200,30,15:PRINT TIME-T>=80');
  ok(out.split('\n')[0].trim() === '-1', 'the second SOUND on channel C waited for the first (0.3 s)');
  const both = m.cmd('T=TIME:SOUND 1,142,30,15:SOUND 2,200,30,15:PRINT TIME-T<30');
  ok(both.split('\n')[0].trim() === '-1', 'SOUND on channel B does not wait for channel A');
  m.destroy();
}

// The SID frequency for a CPC tone period: register value and pitch
{
  const m = machine();
  m.cmd('10 SOUND 1,142,100,15');
  m.cmd('20 GOTO 20');
  m.type('RUN\n');
  m.run(10);
  m.audioLevel(); m.run(25);
  // count rising zero crossings over 0.5 s: 62500/142 = 440 Hz -> ~220
  const nS = m.M._bw_audio_count(m.h), p = m.M._bw_audio_ptr(m.h) >> 2;
  const a = Array.from(m.M.HEAPF32.subarray(p, p + nS));
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  let x = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < mean && a[i] >= mean) x++;
  const hz = x / (a.length / 44100);
  ok(Math.abs(hz - 440) < 10, `SOUND 1,142: 440 Hz (measured ${hz.toFixed(1)} Hz)`);
  M_stop(m); m.untilWaiting();
  m.destroy();
}

console.log(`${n - fails}/${n} passed`);
process.exit(fails ? 1 : 0);
