// SPDX-License-Identifier: BSD-3-Clause
// Store-only ZIP32 with explicit POSIX modes. No host zip program is required.
const table = Uint32Array.from({length: 256}, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1;
    return value >>> 0;
});
function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ crc >>> 8;
    return (crc ^ 0xffffffff) >>> 0;
}
export function createMacAppZip(entries) {
    const chunks = [], directory = []; let offset = 0, centralSize = 0;
    if (entries.length > 10000) throw new Error('SDL application exceeds ZIP entry limit');
    for (const entry of entries) {
        if (!entry.path || entry.path.startsWith('/') || entry.path.includes('\\') ||
            entry.path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid app archive path');
        const path = Buffer.from(entry.path), data = Buffer.from(entry.bytes);
        if (path.length > 65535 || data.length > 512 * 1024 * 1024 || offset + data.length > 512 * 1024 * 1024)
            throw new Error('SDL application exceeds ZIP size limit');
        const crc = crc32(data), header = Buffer.alloc(30), central = Buffer.alloc(46);
        header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6);
        header.writeUInt16LE(0x21, 12); // Fixed 1980-01-01 timestamp.
        header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22);
        header.writeUInt16LE(path.length, 26);
        central.writeUInt32LE(0x02014b50); central.writeUInt16LE(0x0314, 4); central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x800, 8); central.writeUInt16LE(0x21, 14); central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(path.length, 28);
        central.writeUInt32LE(((entry.executable ? 0o100755 : 0o100644) << 16) >>> 0, 38);
        central.writeUInt32LE(offset, 42);
        chunks.push(header, path, data); directory.push(central, path);
        offset += header.length + path.length + data.length; centralSize += central.length + path.length;
    }
    const footer = Buffer.alloc(22); footer.writeUInt32LE(0x06054b50); footer.writeUInt16LE(entries.length, 8);
    footer.writeUInt16LE(entries.length, 10); footer.writeUInt32LE(centralSize, 12); footer.writeUInt32LE(offset, 16);
    return Buffer.concat([...chunks, ...directory, footer]);
}
