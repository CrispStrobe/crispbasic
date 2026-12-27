// SPDX-License-Identifier: BSD-3-Clause
import target from './target.json' with {type: 'json'};

const BASE = 0xf0400;
const CANDIDATE = 0x100, PAIR = 0x101, WORD_END = 0x102, PATH_END = 0x103;
const SEP_END = 0x104, FALLBACK = 0x105, END = 0x106;
const body = statements => (statements ?? []).filter(s => s.kind !== 'noop');
const name = node => node?.kind === 'variable' && node.indices == null && !node.struct ? node.name : undefined;
const stringArray = node => ['variable', 'array-ref'].includes(node?.kind) && node.indices?.length === 0 &&
    /^(?:[a-z_]\w*)\$$/i.test(node.name) ? node.name : undefined;
const text = node => node?.kind === 'string' && !/[^ -~]/.test(node.value) ? node.value : undefined;
const number = node => node?.kind === 'number' && /^\d+$/.test(node.value) ? Number(node.value) : undefined;

const scope = Symbol('executable body');
const block = (...statements) => ({[scope]: statements});
const variable = name => ({kind: 'variable', name, indices: null});
const literal = n => ({kind: 'number', value: String(n)});
const element = (name, index) => ({kind: 'variable', name, indices: [index]});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const assign = (variable, value, op = '=') => ({kind: 'assign', variable, value, op});
const builtin = (name, ...args) => ({kind: 'builtin', name, args});
const extent = name => ({kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: literal(1)});
const loop = (variable, start, end, ...statements) =>
    ({kind: 'for', variable, start, end, step: literal(1), body: block(...statements)});
const guard = (condition, ...statements) => ({kind: 'if', condition, yes: block(...statements), no: block()});
const stop = loop => ({kind: 'exit', loop, variable: null});

function matches(node, pattern) {
    if (pattern?.[scope]) return Array.isArray(node) && matches(body(node), pattern[scope]);
    if (pattern?.kind === 'number') return number(node) === Number(pattern.value);
    if (pattern?.kind === 'if') {
        if (node?.kind === 'if' && (node.physicalEmptyThen || node.sharedEndif)) return false;
        if (node?.kind === 'inline-if') {
            const [[test, ...yes], no = []] = node.clauses;
            if (test?.kind !== 'inline-if-guard' || node.clauses.length > 2) return false;
            node = {kind: 'if', condition: test.condition, yes, no};
        }
    }
    if (Array.isArray(pattern))
        return Array.isArray(node) && node.length === pattern.length && pattern.every((p, i) => matches(node[i], p));
    if (pattern && typeof pattern === 'object')
        return !!node && Object.keys(pattern).every(key => matches(node[key], pattern[key]));
    return node === pattern;
}

function locals(statement, parameters, variables) {
    if (statement?.kind !== 'local' || variables.some(v => !v) ||
        new Set([...variables, ...parameters]).size !== variables.length + parameters.length) return false;
    const declared = statement.variables.map(name);
    return declared.length === variables.length && variables.every(v => declared.includes(v));
}

function matchesCall(node, def, array, arity) {
    return node?.kind === 'call' && node.name === def.name && node.paren === true && node.args.length === arity &&
        stringArray(node.args[0]) === array && def.params.length === arity && def.params[0].array === true;
}

function duplicateLoop(def, parameter) {
    const [local, initialize, outer, result, ...rest] = body(def.body);
    const [save, inner] = body(outer?.body);
    const names = [name(outer?.variable), name(inner?.variable), name(initialize?.variable), name(save?.variable)];
    if (rest.length || !locals(local, [parameter], names) ||
        !names.slice(0, 3).every(n => n.endsWith('%')) || !names[3].endsWith('$')) return false;
    const [i, j, count, value] = names.map(variable);
    const equal = binary('=', value, element(parameter, j));
    const insert = [assign(element(parameter, count), value), assign(count, literal(1), '+=')];
    return matches(initialize, assign(count, literal(1))) &&
        matches(outer, loop(i, literal(1), extent(parameter),
            assign(value, element(parameter, i)),
            loop(j, literal(0), binary('-', i, literal(1)), guard(equal, stop('for'))),
            guard(binary('>=', j, i), ...insert))) &&
        matches(result, {kind: 'return', value: count});
}

function commonPathLoop(def, parameter, separator) {
    const [local, repeat, result, ...rest] = body(def.body);
    const [save, find, scan] = body(repeat?.body);
    const names = [name(find?.variable), name(scan?.variable), name(save?.variable)];
    if (rest.length || !locals(local, [parameter, separator], names) || !names.every(n => n.endsWith('%'))) return false;
    const [current, index, previous] = names.map(variable);
    const first = element(parameter, literal(1));
    const prefix = index => builtin('LEFT$', element(parameter, index), current);
    return matches(repeat, {
        kind: 'repeat', condition: binary('=', current, literal(0)),
        body: block(assign(previous, current),
            assign(current, builtin('INSTR', first, variable(separator), binary('+', current, literal(1)))),
            loop(index, literal(2), extent(parameter),
                guard(binary('<>', prefix(literal(1)), prefix(index)), stop('repeat')))),
    }) && matches(result, {kind: 'return', value: builtin('LEFT$', first, binary('-', previous, literal(1)))});
}

function finish(tokens, statement) {
    if (tokens.length > 8192) return;
    const line = statement.t?.line ?? statement.lineEntry;
    return {program: tokens.map(token => String.fromCodePoint(BASE + token)).join(''),
        mode: 'membership', wide: false, lines: tokens.map(() => line)};
}

const code = (value, position) => value.charCodeAt(position) || 0;
const glyphs = (value, bank) => [...value].map(c => bank + c.charCodeAt(0));

function deduplicate(items, def, parameter, array, bound) {
    const [source, calculation, display, newline] = items;
    if (bound < 1 || items.length !== 4 || source?.kind !== 'array-assign' || stringArray(source.variable) !== array ||
        source.values.length !== bound + 1 || calculation?.kind !== 'assign' || calculation.op !== '=' ||
        !matchesCall(calculation.value, def, array, 1) || !duplicateLoop(def, parameter)) return;
    const strings = source.values.map(text);
    const index = name(display?.variable), count = name(calculation.variable);
    const [print] = body(display?.body);
    const separator = text(print?.items?.[1]?.value);
    if (!index?.endsWith('%') || !count?.endsWith('%') || index === count || separator === undefined ||
        strings.includes(undefined) || strings.reduce((length, s) => length + s.length + separator.length, 0) > target.columns ||
        !matches(display, loop(variable(index), literal(0), binary('-', variable(count), literal(1)),
            {kind: 'print', items: [{kind: 'value', value: element(array, variable(index))},
                {kind: 'value'}, {kind: 'semicolon'}]})) ||
        !matches(newline, {kind: 'print', items: []})) return;

    // Compaction overwrites only already-seen slots, preserving the set
    // of earlier values. Comparing against the original prefix is equivalent.
    const tokens = [];
    for (const [i, candidate] of strings.entries()) {
        tokens.push(CANDIDATE);
        for (const previous of strings.slice(0, i)) {
            tokens.push(PAIR);
            for (let k = 0; k < Math.max(candidate.length, previous.length); k++)
                tokens.push(code(candidate, k), 0x80 + code(previous, k));
            tokens.push(WORD_END);
        }
        tokens.push(...glyphs(candidate + separator, 0x180));
    }
    tokens.push(END);
    return finish(tokens, display);
}

function commonPath(items, def, parameter, array, bound) {
    const print = items.at(-1), expression = print?.items?.[0]?.value;
    const delimiter = text(expression?.args?.[1]), separator = name(def.params[1]);
    if (bound < 2 || !delimiter || delimiter.length !== 1 || !separator?.endsWith('$') ||
        !matches(print, {kind: 'print', items: [{kind: 'value'}]}) ||
        !matchesCall(expression, def, array, 2) || !commonPathLoop(def, parameter, separator)) return;
    const strings = Array(bound + 1).fill('');
    for (const s of items.slice(0, -1)) {
        const index = number(s.variable?.indices?.[0]), value = text(s.value);
        if (s.kind !== 'assign' || s.op !== '=' || s.variable.name !== array || s.variable.indices?.length !== 1 ||
            !(index >= 0 && index <= bound) || value === undefined) return;
        strings[index] = value;
    }
    const [, first, ...others] = strings;
    if (first.length > target.columns) return;
    const tokens = [];
    for (let k = 0; k < first.length; k++) {
        const byte = code(first, k);
        tokens.push(PAIR);
        for (const other of others) tokens.push(byte, 0x80 + code(other, k));
        tokens.push(PATH_END, PAIR, byte, 0x80 + code(delimiter, 0), SEP_END, 0x200 + byte);
    }
    tokens.push(FALLBACK, END);
    return finish(tokens, print);
}

export function compileMembership(parsed, _filename) {
    const [dim, ...items] = body(parsed?.main);
    const definitions = parsed?.parser?.definitions;
    if (dim?.kind !== 'dim' || dim.variables.length !== 1 || items.at(-1)?.kind !== 'end' ||
        definitions?.length !== 1) return;
    const [table] = dim.variables, array = table.name, bound = number(table.indices?.[0]);
    const [def] = definitions;
    const parameter = stringArray(def.params[0]);
    if (!parameter || !array.endsWith('$') || table.indices?.length !== 1 ||
        !(bound >= 0 && bound <= 32) || def.kind !== 'definition' || def.paren !== true ||
        !def.name.startsWith('FN') || def.params.some(p => p.returnParameter || p.struct)) return;
    items.pop();
    if (def.params.length === 1) return deduplicate(items, def, parameter, array, bound);
    if (def.params.length === 2) return commonPath(items, def, parameter, array, bound);
}
