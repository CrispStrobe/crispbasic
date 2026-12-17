// SPDX-License-Identifier: BSD-3-Clause

const octalBytes = Array.from({length: 256}, (_, byte) => '\\' + byte.toString(8).padStart(3, '0'));

export function cstring(value) {
    let result = '"';
    for (const character of value) {
        const code = character.charCodeAt(0);
        result += octalBytes[code] ?? '\\' + code.toString(8).padStart(3, '0');
    }
    return result + '"';
}
