// SPDX-License-Identifier: BSD-3-Clause
// Explicit static specialization. Resolve closed computations on the host,
// retaining PRINT sites with their original BASIC field and cursor semantics.
// The emitted instructions can be shaped offline. They are NOT a measurement
// of the algorithms the font's runtime can execute.
import {createSpecializer, literal} from './specialize.mjs';
import {formatFields} from './print.mjs';

import {numberText} from './numeric-format.mjs';

export function prepareLayout(parsed, refuse) {
    const statements = [], state = new Map([['@%', 0x90a]]);
    let budget = 8192, format = 0x90a;
    const {expr, statement} = createSpecializer(parsed.parser.definitions, refuse, print, parsed.parser.dataEntries, parsed.prepared.lines);
    function print(s, bindings) {
        // The high byte affects STR$ evaluation, not PRINT field layout.
        const word = bindings.get('@%') & 0xffffff;
        if (word !== format) {
            format = word;
            statements.push({kind: 'assign', op: '=', t: s.t,
                variable: {kind: 'variable', name: '@%', t: s.t}, value: literal(word, s)});
        }
        const items = [];
        let hex = false;
        for (const item of s.items) {
            if (--budget < 0) refuse(s, 'Too many specialized PRINT items');
            if (item.kind === 'hex') {
                hex = true;
            } else if (item.kind === 'value') {
                const value = expr(item.value, bindings);
                if (typeof value === 'string') {
                    budget -= value.length;
                    const parts = value.split('\r\n');
                    for (const [index, part] of parts.entries()) {
                        if (index) items.push({kind: 'newline'});
                        items.push({...item, value: literal(part, item.value)});
                    }
                } else if (hex) {
                    if (!Number.isInteger(value) || value < -2147483648 || value > 2147483647)
                        refuse(item.value, 'Hexadecimal PRINT needs a 32-bit integer');
                    items.push({...item, value: {...literal(value, item.value), hexText: (value >>> 0).toString(16).toUpperCase()}});
                } else items.push({...item, value: literal(value, item.value)});
            } else if (item.args) items.push({...item, args: item.args.map(a => literal(expr(a, bindings), a))});
            else items.push(item);
        }
        if (--budget < 0) refuse(s, 'Specialized program exceeds its instruction budget');
        statements.push({...s, items});
    }
    for (const s of parsed.main) {
        if (s.kind === 'end') break;
        if (s.kind === 'vdu-bytes' && s.bytes.length === 1 && s.bytes[0] === 12) {
            statements.push(s);
            continue;
        }
        if (statement(s, state)) refuse(s, 'Unexpected control transfer at top level');
    }
    if (!statements.length) refuse(parsed.main[0], 'No printable layout');
    // Keep integers in the font's numeric queue where possible. Floating
    // values and unsupported field precision are formatted at compile time.
    let wide = false;
    const main = formatFields(statements, refuse, (node, word) => {
        if (node.hexText) return node.hexText;
        const n = node.kind === 'unary' ? -Number(node.value.value) : Number(node.value);
        if (Object.is(n, -0) && (word >>> 16) === 0) return '-0';
        if (!Number.isFinite(n)) refuse(node, 'Expected a finite number');
        if (Number.isInteger(n) && Math.abs(n) <= 99999 && [0, 0x900].includes(word & 0xffff00)) {
            wide ||= n < 0 || n > 255;
            return;
        }
        const text = numberText(n, word);
        if (text === undefined) refuse(node, 'Unsupported numeric PRINT format');
        return text;
    });
    // Field widths and cursor positions are now explicit. A held PRINT can
    // share its output queue with the next PRINT on the same row, avoiding
    // a separate statement step for each short fragment.
    const rows = [];
    for (const s of main) {
        const previous = rows.at(-1)?.printLayout;
        if (!wide && previous?.hold && s.printLayout) {
            previous.values.push(...s.printLayout.values);
            previous.hold = s.printLayout.hold;
        } else rows.push(s);
    }
    return {main: rows, wide, specialized: true};
}
