// SPDX-License-Identifier: BSD-3-Clause
import {constants, open} from 'node:fs/promises';

/** Check the opened file before allocating and never extend its buffer during the read. */
export async function readBundleFile(filename, kind, check) {
    const file = await open(filename, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
        const info = await file.stat();
        check(info);
        const changedSize = () => new Error(kind + ' input changed size during read: ' + filename);
        const bytes = Buffer.allocUnsafe(info.size);
        for (let offset = 0; offset < bytes.length;) {
            const {bytesRead} = await file.read(bytes, offset, bytes.length - offset, offset);
            if (!bytesRead) throw changedSize();
            offset += bytesRead;
        }
        const {bytesRead} = await file.read(Buffer.alloc(1), 0, 1, bytes.length);
        if (bytesRead) throw changedSize();
        return bytes;
    } finally { await file.close(); }
}
