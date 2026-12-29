// SPDX-License-Identifier: BSD-3-Clause
import {body, variable, scalar, num, n, ascii, str, binary, add, sub, cell, loop, assign, matches,
    sourceLine} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const zero = num(0), one = num(1), two = num(2), three = num(3);
const guard = (condition, action) => [{kind: 'inline-if-guard', condition}, action];
const result = value => ({kind: 'return', value});
const value = value => ({kind: 'value', value});
const semi = {kind: 'semicolon'};
const print = (...items) => ({kind: 'print', items});
const integer = name => /^[a-z_]\w*%$/i.test(name ?? '');

function isQ(def) {
    if (!def?.name.startsWith('FN') || !def.paren || def.params.length !== 2 ||
        def.params[0].returnParameter || !def.params[1].returnParameter) return false;
    const steps = body(def.body), locals = steps[0]?.variables;
    if (locals?.length !== 2) return false;
    const names = [...def.params.map(scalar), scalar(locals[0]), locals[1].name];
    if (!names.every(integer) || new Set(names).size !== names.length) return false;
    const [limit, count, i, q] = names.map(name => variable(name));
    const at = index => cell(q.name, index);
    const previous = at(sub(i, one));
    const term = add(at(sub(i, previous)), at(sub(i, at(sub(i, two)))));
    return matches(steps, [
        {kind: 'local', variables: [i, {...q, indices: []}]},
        {kind: 'inline-if', clauses: [guard(binary('<', limit, three), result(one)),
            guard(binary('=', limit, three), result(two))]},
        {kind: 'dim', variables: [at(limit)]},
        assign(at(one), one), assign(at(two), one), assign(at(three), two), assign(count, zero),
        loop(i, three, limit, [
            assign(at(i), term),
            {kind: 'inline-if', clauses: [guard(binary('<', at(i), previous), assign(count, one, '+='))]},
        ]),
        result(at(limit)),
    ]);
}

export function compileHofstadter({main, parser}) {
    const [def] = parser.definitions;
    if (parser.definitions.length !== 1 || !isQ(def)) return;
    const rows = body(main);
    if (rows.at(-1)?.kind !== 'end' || rows.length < 6 || rows.length > 12) return;
    const [title, prefix, newline] = rows, queries = rows.slice(3, -2), summary = rows.at(-2);
    const index = scalar(prefix.variable), counter = scalar(summary.items?.[2]?.value);
    const start = n(prefix.start), end = n(prefix.end);
    if (!integer(index) || !integer(counter) || index === counter || !(start >= 1 && end >= start &&
        end <= target.hofstadterLimit && end - start < 16)) return;
    const call = arg => ({kind: 'call', name: def.name, paren: true, args: [arg, variable(counter)]});
    const label = (row, j = 0) => ascii(row.items?.[j]?.value);
    const heading = label(title), before = label(summary), after = label(summary, 3);
    if ([heading, before, after].some(s => s === undefined) ||
        heading.length + 6*(end-start+1) > target.columns || before.length + after.length + 5 > target.columns ||
        !matches([title, prefix, newline, summary], [
            print(value(str(heading)), semi),
            loop(variable(index), num(start), num(end), [print(semi, value(call(variable(index))), value(str(' ')), semi)]),
            print(), print(value(str(before)), semi, value(variable(counter)), value(str(after))),
        ])) return;

    const base = target.packedPrintBase, codes = [];
    const text = s => { for (const c of s) codes.push(base + c.charCodeAt(0) - 32); };
    const eol = () => codes.push(base + 95);
    function request(k, count = false) {
        const offset = k - 1, page = Math.floor(offset / 32);
        codes.push(target.hofstadterBase + offset % 32, target.hofstadterBase + 32 + page +
            (count ? target.hofstadterLimit / 32 : 0));
    }
    text(heading);
    for (let k = start; k <= end; k++) {
        request(k);
        text(' ');
    }
    eol();
    let last = end;
    for (const row of queries) {
        const caption = label(row), k = n(row.items?.[2]?.value?.args?.[0]);
        if (caption === undefined || caption.length + 5 > target.columns ||
            !(k >= 1 && k <= target.hofstadterLimit) ||
            !matches(row, print(value(str(caption)), semi, value(call(num(k)))))) return;
        text(caption);
        request(k);
        eol();
        // The function returns early for the first three indices.
        if (k >= 4) last = k;
    }
    text(before);
    request(last, true);
    text(after);
    eol();
    codes.push(base + 96);
    return {mode: 'hofstadter', program: String.fromCodePoint(...codes), lines: rows.map(sourceLine)};
}
