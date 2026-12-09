// Boot the Open CPC firmware with CrispBASIC CPC in upper ROM slot 0 on the
// floooh/chips CPC 6128 core and read the screen back as text.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

export async function bootCrispBasic ({chips = process.env.BW_CHIPS, firmware = process.env.CPC_FIRMWARE,
    font = process.env.CPC_FONT, rom = new URL('../build/crispbasic-cpc.rom', import.meta.url)} = {}) {
    const {default: create} = await import(pathToFileURL(path.join(chips, 'bw-chips.mjs')).href);
    const M = await create();
    const put = b => { const p = M._malloc(b.length); M.HEAPU8.set(b, p); return p; };
    const lower = new Uint8Array(await readFile(firmware));
    const basic = new Uint8Array(await readFile(rom));
    const glyphs = new Uint8Array(await readFile(font));
    const h = M._bw_create(1, put(lower), lower.length, put(new Uint8Array(0x4000)), 0x4000, 0, 0, 44100);
    if (!h) throw new Error(M.UTF8ToString(M._bw_last_error()));
    M._bw_cpc_set_upper_rom(h, 0, put(basic), basic.length);
    const run = frames => { for (let i = 0; i < frames; i++) M._bw_exec(h, 20000); };
    const screenByte = a => M.HEAPU8[M._bw_ram_ptr(h) + 3 * 0x4000 + (a - 0xC000)];
    // glyph rows (pen 1, mode 1) -> character
    const byRows = new Map();
    for (let c = 32; c < 127; c++) {
        const key = Array.from(glyphs.slice(c * 8, c * 8 + 8)).join(',');
        if (!byRows.has(key)) byRows.set(key, String.fromCharCode(c));
    }
    const text = () => Array.from({length: 25}, (_, row) => Array.from({length: 40}, (_, col) => {
        const rows = Array.from({length: 8}, (_, line) => {
            const a = 0xC000 + line * 0x800 + row * 80 + col * 2;
            return (screenByte(a) & 0xF0) | (screenByte(a + 1) >> 4);
        });
        return byRows.get(rows.join(',')) ?? '?';
    }).join('').replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');
    const press = async (code, frames = 3) => { M._bw_key_down(h, code); run(frames); M._bw_key_up(h, code); run(frames); };
    const type = async line => { for (const ch of line) await press(ch.charCodeAt(0)); await press(13); };
    return {M, h, run, text, type, press};
}
