// SPDX-License-Identifier: BSD-3-Clause
// The plane-15 instructions are not UTF-16 code units. Keep the stream as
// Unicode scalars, including when a user copies it to a new shaping run.
const base = 0xf0000;
const code = n => String.fromCodePoint(base + n);

export function encodeExchange({values, pairs}, filename) {
    if (values.length < 2 || values.length > 10 || pairs.length + values.length + 2 > 512 ||
        !values.every(n => Number.isInteger(n) && Math.abs(n) <= 999))
        throw Error(filename + ': compare-exchange operands exceed the font limits');
    // Signed decimal, ordered by sign then by magnitude (complemented
    // for negatives). Interleave registers within each digit plane.
    const registers = Array.from({length: 10}, (_, i) => {
        const n = values[i] ?? 0;
        return String(n < 0 ? 999 + n : 1000 + n).padStart(4, '0');
    });
    const output = [code(0)];
    for (let digit = 0; digit < 4; digit++)
        for (let i = 0; i < registers.length; i++) output.push(code(16 + 10*i + Number(registers[i][digit])));
    for (const [left, right] of pairs) {
        if (![left, right].every(i => Number.isInteger(i) && i >= 0 && i < values.length) || left === right)
            throw Error(filename + ': invalid exchange pair');
        output.push(code(256 + 10*left + right));
    }
    for (let i = 0; i < values.length; i++) output.push(code(0x170+i));
    output.push(code(0x17a), code(0x17b));
    return {program: output.join(''), filename, mode: 'exchange', lines: [], needsScreen: false};
}
