// cpc-fw.mjs -- run the firmware-hosted CrispBASIC Compact build (build.sh
// cpc-fw) on the floooh/chips CPC 6128 core (bw-chips Wasm) with a CPC
// firmware in the lower ROM: Open CPC firmware (CrispStrobe/open-cpc-firmware,
// BSD-3), never an Amstrad ROM. ROM 1 goes in upper slot 0, ROM 2 in slot 1,
// ROM 3 in slot 2.
//
// Input is typed on the emulated keyboard, so it goes through the firmware's
// keyboard scan and KM WAIT CHAR like a user's. Output is collected exactly
// with a breakpoint on hal_putc (every character the interpreter sends to
// TXT OUTPUT); the screen can also be read back, as text with the firmware
// font or as raw pixels (mode 0, 1 or 2) from RAM bank 3.
//
//   BW_CHIPS     directory with bw-chips.mjs (CrispStrobe/chips, bw-web, dist/web)
//   CPC_FIRMWARE the firmware ROM (open-cpc-firmware build/cpc-firmware.rom)
//   CPC_FONT     its font (open-cpc-firmware font/charset.bin), for screen text
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

for (const v of ['BW_CHIPS', 'CPC_FIRMWARE']) {
  if (!process.env[v]) {
    console.error(`compact/harness/cpc-fw.mjs: set ${v} (BW_CHIPS = dir with bw-chips.mjs, CPC_FIRMWARE = firmware ROM)`);
    process.exit(2);
  }
}
const { default: createBwChips } = await import(pathToFileURL(path.resolve(process.env.BW_CHIPS, 'bw-chips.mjs')).href);
const M = await createBwChips();
const FIRMWARE = new Uint8Array(fs.readFileSync(process.env.CPC_FIRMWARE));
const FONT = process.env.CPC_FONT ? new Uint8Array(fs.readFileSync(process.env.CPC_FONT)) : null;

const FRAME_US = 20000, STEP_US = 250;

export function isFwBuild(dir) {
  return fs.existsSync(path.join(dir, 'banks.json')) && fs.existsSync(path.join(dir, 'slot0.rom')) &&
    !fs.existsSync(path.join(dir, 'lower.rom'));
}

export function loadFwImage(dir) {
  const map = fs.readFileSync(path.join(dir, 'cbasic.map'), 'utf8');
  const sym = (n) => { const m = map.match(new RegExp('([0-9A-F]{8})\\s+' + n + '\\s')); if (!m) throw new Error(`${n} not in map`); return parseInt(m[1], 16); };
  const rom = (n) => new Uint8Array(fs.readFileSync(path.join(dir, n)));
  return { slot0: rom('slot0.rom'), slot1: rom('slot1.rom'), slot2: rom('slot2.rom'),
    putc: sym('_hal_putc'), waiting: sym('_hal_waiting'), mark: sym('_hal_mark') };
}

function toHeap(b) { const p = M._malloc(b.length || 1); M.HEAPU8.set(b, p); return p; }

// A booted machine. All time is emulated; nothing depends on the host's speed.
export function boot(img) {
  const pf = toHeap(FIRMWARE), pz = toHeap(new Uint8Array(16384));
  const h = M._bw_create(1, pf, FIRMWARE.length, pz, 16384, 0, 0, 44100);
  M._free(pf); M._free(pz);
  if (!h) throw new Error('bw_create failed: ' + M.UTF8ToString(M._bw_last_error()));
  const roms = [img.slot0, img.slot1, img.slot2].map(toHeap);
  const ok = roms.every((p, slot) => M._bw_cpc_set_upper_rom(h, slot, p, 16384));
  roms.forEach(p => M._free(p));
  if (!ok) throw new Error('bw_cpc_set_upper_rom failed');
  M._bw_set_breakpoint(h, img.putc);
  const out = [];
  let frames = 0;

  // one 20 ms frame, run in 250 us steps; every stop at hal_putc records the
  // character in A. (cpc_exec reports a full step even when it stops early,
  // so a stop shortens the frame by less than one step.)
  let cas = null;   // mountFiles(): the cassette entries served from here
  function frame() {
    for (let i = 0; i < FRAME_US / STEP_US; i++) {
      M._bw_exec(h, STEP_US);
      if (M._bw_stopped(h)) out.push((M._bw_cpu_reg(h, 2) >> 8) & 255);
      if (cas && ram()[MB + 10]) casServe();
    }
    frames++;
  }

  // A test double for the cassette/disc entries Open CPC firmware lacks:
  // CAS IN OPEN .. CAS CATALOG (&BC77-&BC9B) become CALL &3F00, a stub in
  // RAM below &4000, which Compact leaves alone and which BASIC's ROMs see
  // (the firmware enters them with the lower ROM off). The stub leaves the
  // registers in a mailbox at &3FE0 and spins until the harness has served
  // the call between two steps; the harness reads and writes the mailbox in
  // RAM bank 0 directly, whatever the ROM state. `files` maps names to strings
  // (ASCII files) or { type, addr, data } (binary, type 2); written files
  // appear in it. Name matching ignores case and a leading '!'.
  const MB = 0x3FE0, STUB = 0x3F00;
  function mountFiles(files = {}) {
    // ld (MB),hl / ld (MB+2),de / ld (MB+4),bc / push af / pop hl / ld (MB+6),hl /
    // pop hl / ld (MB+8),hl (the entry's return address) / ld a,1 / ld (MB+10),a /
    // 1$: ld a,(MB+10) / or a / jr nz,1$ / ld hl,(MB+6) / push hl / ld bc,(MB+4) /
    // ld de,(MB+2) / ld hl,(MB) / pop af / ret
    const H = MB >> 8, L = MB & 255;
    const stub = [0x22, L, H, 0xED, 0x53, L + 2, H, 0xED, 0x43, L + 4, H, 0xF5, 0xE1, 0x22, L + 6, H,
      0xE1, 0x22, L + 8, H, 0x3E, 0x01, 0x32, L + 10, H, 0x3A, L + 10, H, 0xB7, 0x20, 0xFA, 0x2A, L + 6, H,
      0xE5, 0xED, 0x4B, L + 4, H, 0xED, 0x5B, L + 2, H, 0x2A, L, H, 0xF1, 0xC9];
    ram().set(stub, STUB);
    ram()[MB + 10] = 0;
    for (let e = 0xBC77; e <= 0xBC9B; e += 3) [0xCD, STUB & 255, STUB >> 8].forEach((b, i) => M._bw_mem_write(h, e + i, b));
    cas = { files, in: null, out: null, calls: [] };
    return files;
  }
  const casName = (a, n) => Array.from({ length: n }, (_, i) => String.fromCharCode(M._bw_mem_read(h, a + i)))
    .join('').replace(/^!/, '').trim().toUpperCase();
  function casServe() {
    const r = ram(), w = (a) => r[a] | (r[a + 1] << 8);
    let hl = w(MB), de = w(MB + 2), bc = w(MB + 4), af = w(MB + 6);
    const entry = w(MB + 8) - 3;
    let ok = false;
    const find = (n) => Object.keys(cas.files).find(k => k.toUpperCase().replace(/^!/, '') === n);
    cas.calls.push(entry);
    switch (entry) {
      case 0xBC77: {                                  // CAS IN OPEN
        const k = find(casName(hl, bc >> 8));
        if (k == null || cas.in) break;
        const f = cas.files[k];
        const data = typeof f === 'string' ? Buffer.from(f.split('\x1a')[0], 'latin1') : Buffer.from(f.data);   // &1A ends an ASCII file
        cas.in = { data, pos: 0 };
        af = ((typeof f === 'string' ? 0x16 : f.type) << 8) | (af & 0xFF);
        hl = MB; de = typeof f === 'string' ? 0 : f.addr; bc = data.length; ok = true;
        break;
      }
      case 0xBC7A: case 0xBC7D: ok = !!cas.in; cas.in = null; break;      // CAS IN CLOSE / ABANDON
      case 0xBC80:                                      // CAS IN CHAR
        if (cas.in && cas.in.pos < cas.in.data.length) { af = (cas.in.data[cas.in.pos++] << 8) | (af & 0xFF); ok = true; }
        break;
      case 0xBC83:                                      // CAS IN DIRECT
        if (!cas.in) break;
        cas.in.data.forEach((b, i) => M._bw_mem_write(h, (hl + i) & 0xFFFF, b));
        cas.in.pos = cas.in.data.length; ok = true;
        break;
      case 0xBC86: if (cas.in && cas.in.pos) { cas.in.pos--; ok = true; } break;   // CAS RETURN
      case 0xBC89: ok = !!cas.in && cas.in.pos < cas.in.data.length; break;       // CAS TEST EOF
      case 0xBC8C:                                      // CAS OUT OPEN
        if (cas.out) break;
        cas.out = { name: casName(hl, bc >> 8), data: [] }; hl = MB; ok = true;
        break;
      case 0xBC8F:                                      // CAS OUT CLOSE
        if (!cas.out) break;
        if (!cas.out.direct) cas.files[cas.out.name] = Buffer.from(cas.out.data).toString('latin1');
        cas.out = null; ok = true;
        break;
      case 0xBC92: ok = !!cas.out; cas.out = null; break;                 // CAS OUT ABANDON
      case 0xBC95: if (cas.out) { cas.out.data.push(af >> 8); ok = true; } break;   // CAS OUT CHAR
      case 0xBC98:                                      // CAS OUT DIRECT
        if (!cas.out) break;
        cas.files[cas.out.name] = { type: af >> 8, addr: hl, entry: bc,
          data: Uint8Array.from({ length: de }, (_, i) => M._bw_mem_read(h, (hl + i) & 0xFFFF)) };
        cas.out.direct = true; ok = true;
        break;
      case 0xBC9B: ok = true; break;                    // CAS CATALOG: nothing listed
    }
    af = (af & 0xFF00) | (ok ? 0x01 : 0x00);          // carry = done; Z clear (no ESC)
    [hl, de, bc, af].forEach((v, i) => { ram()[MB + 2 * i] = v & 255; ram()[MB + 2 * i + 1] = v >> 8; });
    ram()[MB + 10] = 0;
  }
  const run = (n) => { for (let i = 0; i < n; i++) frame(); };
  const waiting = () => M._bw_mem_read(h, img.waiting) === 1;
  // run until the interpreter waits for a key (or maxFrames pass)
  function untilWaiting(maxFrames = 50 * 600) {
    for (let i = 0; i < maxFrames; i++) { if (waiting()) return true; frame(); }
    return waiting();
  }
  // chips key codes: ASCII; capitals and shifted symbols press Shift too.
  // One frame down is enough; the release needs two (chips holds a key at
  // least one 60 Hz frame), else a doubled letter is read once.
  function press(code, down = 1, up = 2) {
    M._bw_key_down(h, code); run(down);
    M._bw_key_up(h, code); run(up);
  }
  const KEY = { '\n': 13, '\x7f': 1 };
  function type(text) { for (const ch of text) press(KEY[ch] ?? ch.charCodeAt(0)); }

  const ram = () => M.HEAPU8.subarray(M._bw_ram_ptr(h), M._bw_ram_ptr(h) + 8 * 16384);
  // screen RAM (bank 3), read raw: the CPU sees the upper ROM at &C000
  const screenByte = (a) => ram()[3 * 16384 + (a - 0xC000)];
  // pixel x, y 0..199 from the bottom -> pen, in screen mode `mode` (x up to
  // 159, 319, 639), by the published layout: mode 2 pixel i = bit 7-i;
  // mode 1 pen bits 0,1 = bits 7-i, 3-i; mode 0 (i = 0 left, 1 right) pen
  // bits 0..3 = bits 7-i, 3-i, 5-i, 1-i
  function pixel(x, y, mode = 1) {
    const row = 199 - y;
    const base = 0xC000 + (row & 7) * 0x800 + (row >> 3) * 80;
    if (mode === 2) return (screenByte(base + (x >> 3)) >> (7 - (x & 7))) & 1;
    if (mode === 1) {
      const b = screenByte(base + (x >> 2)), i = x & 3;
      return ((b >> (7 - i)) & 1) | (((b >> (3 - i)) & 1) << 1);
    }
    const b = screenByte(base + (x >> 1)), i = x & 1;
    return ((b >> (7 - i)) & 1) | (((b >> (3 - i)) & 1) << 1) | (((b >> (5 - i)) & 1) << 2) | (((b >> (1 - i)) & 1) << 3);
  }
  // the 8x8 cell at text column col, row row (0-based) -> 8 rows of 8 pens
  // (a character cell is 8 pixels wide in every mode)
  const cellPens = (col, row, mode = 1) => Array.from({ length: 8 }, (_, l) =>
    Array.from({ length: 8 }, (_, i) => pixel(col * 8 + i, 199 - (row * 8 + l), mode)));
  // screen as text: a cell is the glyph whose set pixels are the cell's
  // pixels that differ from its first pixel's pen (any pen, any paper)
  let byRows = null;
  function cellChar(col, row, mode = 1) {
    if (!FONT) throw new Error('set CPC_FONT to read the screen as text');
    if (!byRows) {
      byRows = new Map();
      for (let c = 32; c < 127; c++) {
        const key = Array.from(FONT.slice(c * 8, c * 8 + 8)).join(',');
        if (!byRows.has(key)) byRows.set(key, String.fromCharCode(c));
      }
    }
    const pens = cellPens(col, row, mode);
    const count = new Array(16).fill(0);
    for (const p of pens.flat()) count[p]++;
    const paper = count.indexOf(Math.max(...count));   // the most common pen
    const key = pens.map(r => r.reduce((v, p, i) => v | (p !== paper ? 0x80 >> i : 0), 0)).join(',');
    return byRows.get(key) ?? '?';
  }
  const screenText = () => Array.from({ length: 25 }, (_, r) =>
    Array.from({ length: 40 }, (_, c) => cellChar(c, r)).join('').replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');
  // the audio samples produced since the last call (the buffer holds about
  // 0.18 s)
  function audio() {
    const n = M._bw_audio_count(h), p = M._bw_audio_ptr(h) >> 2;
    const s = Float32Array.from(M.HEAPF32.subarray(p, p + n));
    M._bw_audio_clear(h);
    return s;
  }
  // standard deviation of the audio produced since the last call
  function audioLevel() {
    const n = M._bw_audio_count(h), p = M._bw_audio_ptr(h) >> 2;
    const s = M.HEAPF32.subarray(p, p + n);
    let mean = 0; for (const v of s) mean += v; mean /= Math.max(n, 1);
    let sq = 0; for (const v of s) sq += (v - mean) ** 2;
    M._bw_audio_clear(h);
    return Math.sqrt(sq / Math.max(n, 1));
  }
  // the RGBA colour of the visible screen at (x, y) (768x272 frame)
  function rgbaAt(x, y) {
    const p = M._bw_rgba(h), w = M._bw_screen_width(h);
    const o = p + (y * w + x) * 4;
    return [M.HEAPU8[o], M.HEAPU8[o + 1], M.HEAPU8[o + 2]];
  }
  const text = () => Buffer.from(out).toString('latin1');
  return { M, h, run, frame, untilWaiting, waiting, press, type, pixel, cellPens, cellChar, screenText,
    audio, audioLevel, rgbaAt, out, text, frames: () => frames, mountFiles, casCalls: () => cas && cas.calls,
    destroy: () => M._bw_destroy(h) };
}

// Types `text` line by line, each when the interpreter waits for input, and
// returns the output with the echo of lines typed at the start of a screen
// line (REPL commands and program lines) removed. INPUT answers, typed after
// a prompt, keep their echo, as they would on screen.
export function runBasic(img, text, { maxSeconds = 900 } = {}) {
  const m = boot(img);
  try {
    const budget = maxSeconds * 50;
    const lines = text.replace(/\r?\n$/, '').split(/\r?\n/);
    if (!m.untilWaiting(budget)) return m.text() + '\n<<TIMEOUT>>\n';
    const cut = [];
    for (const line of lines) {
      const start = m.out.length;
      const atLineStart = start === 0 || m.out[start - 1] === 10;
      m.type(line + '\n');
      if (!m.untilWaiting(budget)) { m.out.push(...Buffer.from('\n<<TIMEOUT>>\n')); break; }
      const echo = Buffer.from(line + '\r\n', 'latin1');
      const got = Buffer.from(m.out.slice(start, start + echo.length));
      if (atLineStart && got.equals(echo)) cut.push([start, echo.length]);
    }
    let out = m.out.slice();
    for (const [s, n] of cut.reverse()) out.splice(s, n);
    return Buffer.from(out).toString('latin1').replace(/\r/g, '');
  } finally { m.destroy(); }
}
