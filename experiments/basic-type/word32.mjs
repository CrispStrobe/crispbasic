// SPDX-License-Identifier: BSD-3-Clause
import {body, variable, scalar, num, n, binary, add, cell, loop, assign, matches,
    sequence, sourceLine} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const zero = num(0), one = num(1), two = num(2);
const mul = (a, b) => binary('*', a, b);
const array = (name, ...indices) => ({kind: 'variable', name, indices});
const reference = name => ({kind: 'array-ref', name, indices: []});
const integer = name => /^[a-z_]\w*%$/i.test(name ?? '');
const byte = name => /^[a-z_]\w*&$/i.test(name ?? '');

function literal(v) {
    if (v?.kind !== 'number' || !/^-?\d+$/.test(v.value)) return;
    const value = Number(v.value);
    if (value >= -2147483648 && value <= 2147483647) return value;
}

function wrap32(fn) {
    if (!fn?.name.startsWith('FN') || !fn.paren || fn.params.length !== 1 || fn.params[0].returnParameter)
        return false;
    const name = scalar(fn.params[0]);
    if (!/^[a-z_]\w*$/i.test(name ?? '')) return false;
    const v = variable(name), modulus = binary('^', two, num(32));
    return matches(body(fn.body), [
        {kind: 'while', condition: binary('>', v, num(2147483647)), body: sequence(assign(v, modulus, '-='))},
        {kind: 'while', condition: binary('<', v, num('-2147483648')), body: sequence(assign(v, modulus, '+='))},
        {kind: 'return', value: v},
    ]);
}

function rotation(proc, fn) {
    if (!proc?.name.startsWith('PROC') || !proc.paren || proc.params.length !== 3 ||
        proc.params.some(p => p.returnParameter || p.struct)) return;
    const steps = body(proc.body), locals = steps[0]?.variables;
    if (locals?.length !== 4) return;
    const [words, amount, table] = proc.params;
    const names = [words.name, scalar(amount), table.name, ...locals.map(scalar)];
    if (!words.array || !table.array || new Set(names).size !== names.length ||
        !names.every((name, j) => (j === 2 || j === 5 ? byte : integer)(name))) return;
    const [, key, , i, sum, octet, out] = names.map(name => variable(name));
    const a = cell(words.name, zero), b = cell(words.name, one);
    const shift = mul(i, num(8)), row = mul(i, two);
    const low = array(table.name, row, binary('MOD', octet, num(16)));
    const high = array(table.name, add(row, one), binary('DIV', octet, num(16)));
    const r = n(steps[3]?.value?.left?.left?.right);
    if (!(r > 0 && r < 32)) return;
    const rotated = binary('OR', binary('<<', out, num(r)), binary('>>>', out, num(32-r)));
    if (matches(steps, [
        {kind: 'local', variables: [i, sum, octet, out]},
        assign(sum, {kind: 'call', paren: true, name: fn.name, args: [add(a, key)]}),
        loop(i, zero, num(3), [
            assign(octet, binary('AND', binary('>>>', sum, shift), num(255))),
            assign(out, binary('<<', add(low, mul(num(16), high)), shift), '+='),
        ]),
        assign(sum, binary('EOR', rotated, b)), assign(b, a), assign(a, sum),
    ])) return r;
}

export function compileWord32({main, parser}) {
    const rows = body(main);
    if (rows.length !== 7 || parser.definitions.length !== 2 || rows[0].kind !== 'dim') return;
    const [proc, fn] = parser.definitions;
    if (!wrap32(fn)) return;
    const r = rotation(proc, fn);
    if (!r) return;
    const [, cells, pair, operand] = rows;
    const table = cells.variable?.name, words = pair.variable?.name, key = scalar(operand.variable);
    if (!byte(table) || !integer(words) || !integer(key) ||
        !matches(rows, [
            {kind: 'dim', variables: [array(table, num(7), num(15)), cell(words, one)]},
            {kind: 'array-assign', variable: array(table)},
            {kind: 'array-assign', variable: array(words)},
            {kind: 'assign', op: '='},
            {kind: 'procedure', name: proc.name, paren: true,
                args: [reference(words), variable(key), reference(table)]},
            {kind: 'print', items: [{kind: 'hex'}, {kind: 'value', value: cell(words, zero)},
                {kind: 'value', value: cell(words, one)}]},
            {kind: 'end'},
        ])) return;
    const entries = cells.values.map(n), [x, mask] = pair.values.map(literal), y = literal(operand.value);
    if (entries.length !== 128 || entries.some(v => !(v <= 15)) ||
        pair.values.length !== 2 || [x, y, mask].includes(undefined)) return;

    // Present all three operands and all eight rows, most significant
    // nibble first. Only the routing addresses depend on the shift count.
    const codes = [];
    const digit = (word, j) => (word >>> (4*j)) & 15;
    for (let j = 7; j >= 0; j--) {
        const row = 16 * (7-j);
        codes.push(128 + row + digit(x, j), 16 + digit(y, j));
        for (let k = 0; k < 16; k++) codes.push(256 + row + entries[16*j + k]);
    }
    codes.push(76);
    for (let j = 0; j < 8; j++) {
        const source = j + (r >> 2);
        codes.push(64 + source % 8, 64 + (source + 1) % 8, 72 + r % 4, 48 + digit(mask, 7-j));
    }
    codes.push(76);
    for (let j = 0; j < 8; j++) codes.push(80 + j);
    return {mode: 'word32', lines: rows.map(sourceLine), program: String.fromCodePoint(
        ...codes.map(v => target.word32Base + v), target.packedPrintBase + 95, target.packedPrintBase + 96)};
}
