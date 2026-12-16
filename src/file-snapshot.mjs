// SPDX-License-Identifier: BSD-3-Clause
import {constants, open} from 'node:fs/promises';

/** Check the opened file before allocating and never extend its buffer during the read. */
export async function readFileSnapshot(filename, {check, changed, signal, checkMetadata = false}) {
    signal?.throwIfAborted();
    const file = await open(filename, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
        const info = await file.stat();
        check(info);
        const bytes = Buffer.allocUnsafe(info.size);
        for (let offset = 0; offset < bytes.length;) {
            signal?.throwIfAborted();
            const {bytesRead} = await file.read(bytes, offset, bytes.length - offset, offset);
            if (!bytesRead) throw changed();
            offset += bytesRead;
        }
        const {bytesRead} = await file.read(Buffer.alloc(1), 0, 1, bytes.length);
        if (bytesRead) throw changed();
        if (checkMetadata) {
            const current = await file.stat();
            if (current.size !== info.size || current.mtimeMs !== info.mtimeMs || current.ctimeMs !== info.ctimeMs)
                throw changed();
        }
        signal?.throwIfAborted();
        return bytes;
    } finally { await file.close(); }
}

export function readBundleFile(filename, kind, check) {
    return readFileSnapshot(filename, {
        check, changed: () => new Error(kind + ' input changed size during read: ' + filename)
    });
}
