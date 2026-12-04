// SPDX-License-Identifier: BSD-3-Clause
import {createHash} from 'node:crypto';

// BBCSDL builds its AArch64 debugger timer on the BASIC heap. Darwin's ARM
// kernel allows an RW page to become RX, while the BASIC heap must stay RW.
// Move the position-independent callback to its own mapping before scheduling
// it. The debugger still reads and writes the original interpreter state.
export function macOSArm64Debugger(bytes) {
    if (createHash('sha256').update(bytes).digest('hex') !==
        '2f77d6ad515de67021bdbc9aa3c5875d6effbc8e327e81cde8e04c943a0d534c')
        throw new Error('The pinned BBCSDL debugger module has changed');

    const line = text => Buffer.concat([Buffer.from([text.length + 4, 0, 0]), Buffer.from(text, 'latin1'), Buffer.from([13])]);
    const relocate = [
        // macOS platform ID. The module retains the original x86 paths.
        '\xe7 (@platform% \x80 &F)=2 \x8c', // IF ... AND ... THEN
        'crispbytes%%=]^P%-flag',
        '\x09 "mmap",0,crispbytes%%,3,&1002,-1,0 \xb8 crispcode%%', // SYS ... TO
        '\xe7 crispcode%%=-1 \x85 0,"Could not allocate debugger code"',
        '\x09 "memcpy",crispcode%%,flag,crispbytes%%',
        '\x09 "sys_icache_invalidate",crispcode%%,crispbytes%%',
        '\x09 "mprotect",crispcode%%,crispbytes%%,5 \xb8 crisprc%',
        '\xe7 crisprc%<>0 \x85 0,"Could not seal debugger code"',
        'debug%%+=crispcode%%-flag',
        '\xe7 profiling% profile%%+=crispcode%%-flag',
        '\xcd' // ENDIF
    ].map(line);
    const records = [];
    let previous = '', stackByte = false, callback = false;
    for (let offset = 0; bytes[offset]; offset += bytes[offset]) {
        const record = bytes.subarray(offset, offset + bytes[offset]);
        const text = record.subarray(3, -1).toString('latin1');
        if (previous === 'orr w0, w0, w2' && text === 'strb w0, [x1]') {
            // SDL_RWwrite needs a pointer to the computed flag byte. Use an
            // unused stack slot during this call instead of editing RX data.
            records.push(line('add x1, sp, #104'));
            stackByte = true;
        }
        if (text === '\xf4 Timer(s):') {
            records.push(...relocate);
            callback = true;
        }
        records.push(record);
        previous = text;
    }
    if (!stackByte || !callback) throw new Error('BBCSDL debugger callback layout has changed');
    return Buffer.concat([...records, Buffer.from([0, 255, 255])]);
}
