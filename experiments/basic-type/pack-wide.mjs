// SPDX-License-Identifier: BSD-3-Clause
import encoding from '../../.build/basic-type/wide-encoding.json' with {type: 'json'};

// Encode the existing WIDE instructions for layout without its ASCII lexer.
// Literal digits use the same place tags as the lexer.
export function packWide(instructions, padding = 0) {
    const glyphs = [encoding.start];
    for (const instruction of instructions) {
        const quoted = /^PRINT "([ -!#-~]*)"(;?)$/.exec(instruction);
        if (quoted) {
            for (const character of quoted[1]) glyphs.push(encoding.characters[character]);
            if (!quoted[2]) glyphs.push(encoding.opcodes.PRINT);
            continue;
        }
        const text = instruction.replaceAll(' ', '');
        const opcode = encoding.opcodes[text];
        if (opcode !== undefined) {
            glyphs.push(opcode);
            continue;
        }
        const literal = /^([ABC]=-?|FORI=[01]TO|FORJ=1TO)(\d{1,7})$/.exec(text);
        if (!literal) throw new Error('Cannot encode WIDE instruction ' + instruction);
        glyphs.push(encoding.opcodes[literal[1]]);
        for (const [index, digit] of Array.from(literal[2]).entries())
            glyphs.push(encoding.digits[literal[2].length - 1 - index][Number(digit)]);
        glyphs.push(encoding.line);
    }
    glyphs.push(encoding.end);
    return String.fromCodePoint(...glyphs) + String.fromCodePoint(encoding.pad).repeat(padding);
}
