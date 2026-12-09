// What the screen, graphics, sound and clock keywords do on the CPC firmware:
// the firmware-hosted build (build.sh cpc-fw) booted on Open CPC firmware,
// typed on the emulated keyboard, checked through screen RAM (bank 3), the
// rendered frame, the audio samples and the output stream.
//   BW_CHIPS=... CPC_FIRMWARE=.../cpc-firmware.rom CPC_FONT=.../charset.bin \
//     node compact/tests/fw-keywords.mjs compact/build/cpc-fw
import { boot, loadFwImage } from '../harness/cpc-fw.mjs';

const dir = process.argv[2] || new URL('../build/cpc-fw', import.meta.url).pathname;
const img = loadFwImage(dir);
let fails = 0, n = 0;
const ok = (cond, what) => { n++; if (cond) console.log(`ok   ${dir}: ${what}`); else { fails++; console.log(`FAIL ${dir}: ${what}`); } };

// a fresh machine at the Ready prompt; `cmd` types one line, waits for the
// prompt and returns the output after the line's echo
function machine() {
  const m = boot(img);
  if (!m.untilWaiting(500)) throw new Error('no Ready prompt');
  m.cmd = (line) => { const s = m.out.length; m.type(line + '\n'); m.untilWaiting(); return Buffer.from(m.out.slice(s)).toString('latin1').replace(/\r/g, '').replace(/^[^\n]*\n/, ''); };
  return m;
}

{ // MODE clears; PLOT and DRAW set mode 1 pixels in user coordinates 640x400
  const m = machine();
  m.cmd('PRINT "JUNK"');
  m.cmd('MODE 1:PLOT 0,0,1:PLOT 100,100,2:MOVE 0,200:DRAW 638,0,3');
  ok(m.pixel(0, 0) === 1, 'PLOT 0,0,1 sets pixel (0,0) to pen 1');
  ok(m.pixel(50, 50) === 2, 'PLOT 100,100,2 sets pixel (50,50) to pen 2');
  ok(m.pixel(0, 100) === 3 && m.pixel(319, 0) === 3, 'DRAW from (0,200) to (638,0) in pen 3: both ends');
  ok([49, 50, 51].some(y => m.pixel(160, y) === 3), 'DRAW: the middle of the line');
  ok(m.pixel(1, 1) === 0 && m.pixel(200, 150) === 0, 'other pixels stay paper');
  ok(!m.screenText().includes('JUNK'), 'MODE cleared the screen');
  m.cmd('DRAW 0,0');      // the graphics pen stays 3, from the last point (638,0)
  ok(m.pixel(100, 0) === 3, 'DRAW without a pen keeps the last pen and starts at the last point');
  m.destroy();
}

{ // LOCATE moves the text cursor; PRINT's comma zones follow it
  const m = machine();
  m.cmd('CLS:LOCATE 10,5:PRINT "X","Y"');
  ok(m.cellChar(9, 4) === 'X', 'LOCATE 10,5 puts the next character at column 10, row 5');
  ok(m.cellChar(13, 4) === 'Y', 'the comma zone after LOCATE counts from the new column');
  ok(m.screenText().split('\n')[0] === '', 'CLS cleared the top row');
  m.destroy();
}

{ // PEN and PAPER colour text
  const m = machine();
  m.cmd('CLS:PEN 2:PAPER 3:LOCATE 1,10:PRINT "P";:PEN 1:PAPER 0');
  const pens = m.cellPens(0, 9).flat();
  ok(m.cellChar(0, 9) === 'P', 'the character is there');
  ok(pens.every(p => p === 2 || p === 3) && pens.includes(2) && pens.includes(3), 'PEN 2 / PAPER 3: glyph in pen 2 on pen 3');
  const after = m.cellPens(0, 10).flat();   // "Ready" in pen 1 on paper 0 on the next row
  ok(after.every(p => p === 0 || p === 1) && after.includes(1), 'PEN 1 / PAPER 0 restored');
  m.destroy();
}

{ // BORDER and INK change the colours on the rendered frame
  const m = machine();
  m.run(2);
  const before = m.rgbaAt(4, 4).join();
  m.cmd('BORDER 6');
  m.run(2);
  const red = m.rgbaAt(4, 4).join();
  ok(red !== before, 'BORDER 6 changed the border colour');
  const w = m.M._bw_screen_width(m.h), hgt = m.M._bw_screen_height(m.h);
  const mid = () => m.rgbaAt(w >> 1, hgt >> 1).join();   // paper (ink 0) in the middle
  const paper = mid();
  m.cmd('INK 0,6');
  m.run(2);
  ok(paper !== red && mid() === red, 'INK 0,6 shows the paper in the border\'s colour 6');
  m.destroy();
}

{ // INKEY$ returns "" at once, and a key once one is pressed
  const m = machine();
  m.cmd('10 N=0');
  m.cmd('20 A$=INKEY$:N=N+1:IF A$="" THEN 20');
  m.cmd('30 PRINT "KEY ";A$;N>1');
  const s = m.out.length;
  m.type('RUN\n');
  m.run(20);
  ok(!m.waiting(), 'the INKEY$ loop runs without waiting for a key');
  m.press('q'.charCodeAt(0));
  m.untilWaiting();
  ok(Buffer.from(m.out.slice(s)).toString('latin1').includes('KEY q-1'), 'INKEY$ returned the key after polling ""');
  m.destroy();
}

{ // SOUND plays a tone for its duration; a busy channel makes SOUND wait
  const m = machine();
  m.cmd('SOUND 1,142,50,15');
  m.audioLevel();
  m.run(5);
  ok(m.audioLevel() > 0.01, 'SOUND 1,142,50,15: a tone while the note lasts');
  m.run(40);
  m.audioLevel();
  m.run(5);
  ok(m.audioLevel() < 0.001, 'silent after 0.5 s');
  // the firmware queues four sounds behind the one playing: the sixth waits
  const out = m.cmd('T=TIME:FOR I=1 TO 6:SOUND 1,142,30,15:NEXT:PRINT TIME-T>=80');
  ok(out.split('\n')[0].trim() === '-1', 'the sixth SOUND on channel A waited for the first to end (0.3 s)');
  const quick = m.cmd('SOUND 2,142,100,15:T=TIME:SOUND 2,200,100,15:PRINT TIME-T<10');
  ok(quick.split('\n')[0].trim() === '-1', 'a second SOUND on a busy channel is queued at once');
  m.destroy();
}

{ // ENV: a volume envelope; duration 0 = as long as the envelope
  const m = machine();
  m.cmd('ENV 1,15,-1,2');
  m.audio();
  m.type('SOUND 1,142,0,15,1\n');
  m.run(1);
  m.audio();
  m.run(4);
  const early = m.audioLevel();
  m.run(6);
  const late = m.audioLevel();
  m.run(15);
  m.audio();
  m.run(5);
  const after = m.audioLevel();
  ok(early > 0.01 && late > 0.0005 && late < early * 0.7, `the volume falls along the envelope (${early.toFixed(4)} -> ${late.toFixed(4)})`);
  ok(after < 0.001, 'the sound ends with the envelope (0.3 s)');
  m.destroy();
}

{ // ENT: a tone envelope moves the pitch; noise; LIST shows ENV and ENT
  const m = machine();
  const crossings = (s) => { let mean = 0; for (const v of s) mean += v; mean /= s.length || 1; let c = 0; for (let i = 1; i < s.length; i++) if ((s[i - 1] - mean) * (s[i] - mean) < 0) c++; return c / (s.length || 1); };
  m.cmd('ENT 1,20,20,2');
  m.audio();
  m.type('SOUND 1,100,80,15,0,1\n');
  m.run(2);
  m.audio();
  m.run(2);
  const hi = crossings(m.audio());
  m.run(18);
  m.audio();
  m.run(4);
  const lo = crossings(m.audio());
  ok(hi > 0 && lo > 0 && hi / lo > 2, `ENT 1,20,20,2 lowers the pitch: period 100 -> 500 (${(hi / lo).toFixed(2)}x)`);
  m.untilWaiting();
  m.run(40);
  m.cmd('SOUND 1,0,30,15');
  m.audio();
  m.run(5);
  const none = m.audioLevel();
  m.run(15);
  m.cmd('SOUND 1,0,30,15,0,0,15');
  m.audio();
  m.run(5);
  const noise = m.audioLevel();
  ok(none < 0.001 && noise > 0.01, `noise period 15 sounds with tone period 0 (${none.toFixed(4)} -> ${noise.toFixed(4)})`);
  m.cmd('10 ENV 1,15,-1,2,=9,500:ENT -2,5,20,1,=300,4');
  const list = m.cmd('LIST');
  ok(list.split('\n')[0] === '10 ENV 1,15,-1,2,=9,500:ENT -2,5,20,1,=300,4', `LIST: ${list.split('\n')[0]}`);
  ok(m.cmd('ENV 1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1').startsWith('Improper argument'), 'ENV takes at most 5 sections');
  ok(m.cmd('ENT 0,1,1,1').startsWith('Improper argument'), 'ENT 0 is refused');
  ok(m.cmd('SOUND 1,100,-2,15,1').startsWith('Ready'), 'a negative duration repeats the envelope');
  m.destroy();
}

{ // ESC stops a running program
  const m = machine();
  m.cmd('10 GOTO 10');
  m.cmd('20 REM');
  let s = m.out.length;
  m.type('RUN\n');
  m.run(20);
  ok(!m.waiting(), 'the endless loop runs');
  m.press(3);                               // chips: ESC is key code 3
  m.untilWaiting(200);
  ok(m.waiting() && Buffer.from(m.out.slice(s)).toString('latin1').includes('Break in 10'), 'ESC: "Break in 10"');
  m.cmd('NEW');
  m.cmd('10 FOR I=1 TO 30000:A$=INKEY$:NEXT');
  s = m.out.length;
  m.type('RUN\n');
  m.run(20);
  m.press(3);
  m.untilWaiting(200);
  ok(Buffer.from(m.out.slice(s)).toString('latin1').includes('Break in 10'), 'ESC breaks an INKEY$ loop too (INKEY$ does not return ESC)');
  ok(m.cmd('PRINT 1+1') === ' 2 \nReady\n', 'the prompt works after the break');
  m.destroy();
}

{ // MODE 0 and MODE 2 with LOCATE, PLOT and DRAW
  const m = machine();
  m.cmd('MODE 0:LOCATE 3,2:PRINT "A";:PLOT 0,0,15:DRAW 639,0,9');
  ok(m.cellChar(2, 1, 0) === 'A', 'MODE 0: LOCATE 3,2 in 20 columns');
  ok(m.pixel(0, 0, 0) === 9 && m.pixel(159, 0, 0) === 9 && m.pixel(80, 0, 0) === 9, 'MODE 0: DRAW in pen 9 across 160 pixels');
  m.cmd('PLOT 4,2,15');
  ok(m.pixel(1, 1, 0) === 15 && m.pixel(0, 1, 0) === 0 && m.pixel(2, 1, 0) === 0, 'MODE 0: PLOT 4,2 is pixel (1,1), pen 15 of 16');
  m.cmd('MODE 2:LOCATE 80,1:PRINT "Z";:PLOT 639,0,1:PLOT 1,0,1');
  ok(m.cellChar(79, 0, 2) === 'Z', 'MODE 2: LOCATE 80,1 in 80 columns');
  ok(m.cellChar(0, 1, 2) === 'R', 'MODE 2: a character in the last column, then a new line: no empty line');
  ok(m.pixel(639, 0, 2) === 1 && m.pixel(1, 0, 2) === 1 && m.pixel(0, 0, 2) === 0 && m.pixel(638, 0, 2) === 0, 'MODE 2: PLOT 639,0 and 1,0 are single pixels of 640');
  m.cmd('MODE 1');
  ok(m.cellChar(0, 0) === 'R', 'MODE 1 again: 40 columns');
  m.destroy();
}

{ // the cursor blob shows where the next character goes while BASIC waits
  const m = machine();
  m.cmd('CLS');
  const solid = (c, r) => m.cellPens(c, r).flat().every(p => p === 1);
  ok(m.cellChar(0, 0) === 'R' && solid(0, 1), 'the blob below Ready');
  m.type('AB');
  m.run(3);
  ok(m.cellChar(0, 1) === 'A' && m.cellChar(1, 1) === 'B' && solid(2, 1) && !solid(0, 1), 'the blob moves on as keys are typed');
  m.type('\n');
  m.untilWaiting();
  ok(!m.cellPens(2, 1).flat().some(p => p === 1), 'no blob left behind');
  m.destroy();
}

{ // TIME counts 1/300 s
  const m = machine();
  const t1 = parseFloat(m.cmd('PRINT TIME')), f1 = m.frames();
  m.run(150);
  const t2 = parseFloat(m.cmd('PRINT TIME')), f2 = m.frames();
  const ratio = (t2 - t1) / ((f2 - f1) * 6);   // 6 ticks per 20 ms frame
  ok(t1 > 0 && Math.abs(ratio - 1) < 0.05, `TIME advances 300 per second (${t2 - t1} ticks in ${f2 - f1} frames)`);
  const loop = m.cmd('T=TIME:FOR I=1 TO 300:NEXT:PRINT TIME-T');
  ok(parseFloat(loop) > 0, 'TIME advances while a program runs');
  m.destroy();
}

{ // DEL edits the line being typed
  const m = machine();
  const s = m.out.length;
  m.type('PRINT 12\x7f3\n');
  m.untilWaiting();
  ok(Buffer.from(m.out.slice(s)).toString('latin1') === 'PRINT 12\b \b3\r\n 13 \r\nReady\r\n', 'DEL removes the last character typed');
  m.destroy();
}

console.log(`${n - fails}/${n} passed`);
process.exit(fails ? 1 : 0);
