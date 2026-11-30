// SPDX-License-Identifier: BSD-3-Clause
// Structural native-image checks. Passing them establishes format and host
// architecture, not execution, deployment compatibility or code authenticity.
const elfArchitectures = Object.freeze({
    ia32: [1, 3], x64: [2, 62], arm: [1, 40], arm64: [2, 183],
    ppc: [1, 20], ppc64: [2, 21], s390x: [2, 22], riscv64: [2, 243],
    loong64: [2, 258], mips: [1, 8], mipsel: [1, 8]
});

function reader(bytes, littleEndian, invalid) {
    if (!(bytes instanceof Uint8Array)) invalid();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const range = (offset, size) => {
        if (offset < 0n || size < 0n || offset > BigInt(bytes.length) ||
            size > BigInt(bytes.length) - offset) invalid();
    };
    return {
        range,
        u16: offset => view.getUint16(offset, littleEndian),
        u32: offset => view.getUint32(offset, littleEndian),
        u64: offset => view.getBigUint64(offset, littleEndian)
    };
}

export function verifyElfNativeExecutable(bytes, architecture, byteOrder = 'LE') {
    const invalid = () => { throw new Error('Native compiler did not produce a Linux ' + architecture + ' ELF executable'); };
    const expected = Object.hasOwn(elfArchitectures, architecture) && elfArchitectures[architecture];
    if (!expected || !(bytes instanceof Uint8Array) || bytes.length < (expected[0] === 2 ? 64 : 52) ||
        (byteOrder !== 'LE' && byteOrder !== 'BE')) invalid();
    const wide = expected[0] === 2, headerSize = wide ? 64 : 52, phSize = wide ? 56 : 32;
    const r = reader(bytes, byteOrder === 'LE', invalid);
    if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46 ||
        bytes[4] !== expected[0] || bytes[5] !== (byteOrder === 'LE' ? 1 : 2) ||
        bytes[6] !== 1 || ![0, 3].includes(bytes[7]) || r.u16(18) !== expected[1] ||
        r.u32(20) !== 1 || r.u16(wide ? 52 : 40) !== headerSize) invalid();
    // The native ARM host contract is Linux ARMv7 hard-float EABI5.
    if (architecture === 'arm' && ((r.u32(36) & 0xff000000) !== 0x05000000 ||
        !(r.u32(36) & 0x400) || (r.u32(36) & 0x200))) invalid();
    const type = r.u16(16), word = offset => wide ? r.u64(offset) : BigInt(r.u32(offset));
    const entry = word(24), entryAddress = architecture === 'arm' ? entry & ~1n : entry;
    const phoff = word(wide ? 32 : 28), phnum = r.u16(wide ? 56 : 44);
    if (![2, 3].includes(type) || !entry || phoff < BigInt(headerSize) || !phnum ||
        phnum === 0xffff || r.u16(wide ? 54 : 42) !== phSize) invalid();
    r.range(phoff, BigInt(phnum * phSize));
    // A stripped executable may have no sections. If the ordinary section
    // table is declared, its complete headers must still exist in the file.
    const shoff = word(wide ? 40 : 32), shnum = r.u16(wide ? 60 : 48);
    if (shnum) {
        const shSize = wide ? 64 : 40;
        if (shoff < BigInt(headerSize) || r.u16(wide ? 58 : 46) !== shSize) invalid();
        r.range(shoff, BigInt(shnum * shSize));
    }
    let entryInCode = false, loads = 0;
    for (let index = 0; index < phnum; index++) {
        const offset = Number(phoff) + index * phSize, kind = r.u32(offset);
        const fileOffset = word(offset + (wide ? 8 : 4));
        const address = word(offset + (wide ? 16 : 8));
        const fileSize = word(offset + (wide ? 32 : 16));
        const memorySize = word(offset + (wide ? 40 : 20));
        const flags = r.u32(offset + (wide ? 4 : 24));
        const alignment = word(offset + (wide ? 48 : 28));
        r.range(fileOffset, fileSize);
        if (kind === 1) {
            loads++;
            if (fileSize > memorySize || address + memorySize > 1n << BigInt(wide ? 64 : 32) ||
                (alignment > 1n && ((alignment & (alignment - 1n)) !== 0n ||
                    address % alignment !== fileOffset % alignment))) invalid();
            if ((flags & 1) && entryAddress >= address && entryAddress < address + fileSize)
                entryInCode = true;
        } else if (kind === 3) {
            if (fileSize < 2n || bytes[Number(fileOffset)] === 0 ||
                bytes[Number(fileOffset + fileSize - 1n)] !== 0) invalid();
        }
    }
    // ET_DYN is the ordinary PIE format. A shared library's zero entry, or an
    // entry in unmapped/non-executable/BSS storage, is not a native application.
    if (!loads || !entryInCode) invalid();
    return {format: wide ? 'elf64' : 'elf32', architecture, machine: expected[1],
        byteOrder, elfType: type, entryPoint: '0x' + entry.toString(16)};
}

export function verifyMachONativeExecutable(bytes, architecture) {
    const invalid = () => { throw new Error('Native compiler did not produce a macOS ' + architecture + ' Mach-O executable'); };
    const machines = {x64: 0x01000007, arm64: 0x0100000c};
    const machine = Object.hasOwn(machines, architecture) && machines[architecture];
    if (!machine || !(bytes instanceof Uint8Array) || bytes.length < 32) invalid();
    const r = reader(bytes, true, invalid);
    if (r.u32(0) !== 0xfeedfacf || r.u32(4) !== machine || r.u32(12) !== 2) invalid();
    const count = r.u32(16), commandsSize = r.u32(20), end = 32 + commandsSize;
    if (!count || count > Math.floor(commandsSize / 8) || end > bytes.length) invalid();
    const segments = [];
    let cursor = 32, start = null;
    for (let index = 0; index < count; index++) {
        if (cursor > end - 8) invalid();
        const kind = r.u32(cursor), size = r.u32(cursor + 4);
        if (size < 8 || size % 8 || size > end - cursor) invalid();
        if (kind === 0x19) { // LC_SEGMENT_64
            if (size < 72 || size !== 72 + 80 * r.u32(cursor + 64)) invalid();
            const address = r.u64(cursor + 24), memorySize = r.u64(cursor + 32);
            const fileOffset = r.u64(cursor + 40), fileSize = r.u64(cursor + 48);
            r.range(fileOffset, fileSize);
            if (fileSize > memorySize || address + memorySize > 1n << 64n) invalid();
            if (r.u32(cursor + 60) & 4)
                segments.push({address, fileOffset, fileSize});
        } else if (kind === 0x80000028) { // LC_MAIN
            if (size !== 24 || start) invalid();
            start = {value: r.u64(cursor + 8), fileOffset: true};
        } else if (kind === 5) { // LC_UNIXTHREAD, retained for older Darwin linkers
            const flavor = architecture === 'x64' ? 4 : 6, words = architecture === 'x64' ? 42 : 68;
            if (size !== 16 + 4 * words || start || r.u32(cursor + 8) !== flavor ||
                r.u32(cursor + 12) !== words) invalid();
            start = {value: r.u64(cursor + (architecture === 'x64' ? 144 : 272)), fileOffset: false};
        }
        cursor += size;
    }
    if (cursor !== end || !start || !start.value || !segments.some(segment => {
        const base = start.fileOffset ? segment.fileOffset : segment.address;
        return start.value >= base && start.value < base + segment.fileSize;
    })) invalid();
    return {format: 'mach-o-64', architecture, machine, fileType: 2,
        entryPoint: '0x' + start.value.toString(16),
        entryKind: start.fileOffset ? 'LC_MAIN' : 'LC_UNIXTHREAD'};
}
