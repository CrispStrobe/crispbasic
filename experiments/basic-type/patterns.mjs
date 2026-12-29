// SPDX-License-Identifier: BSD-3-Clause
// Structural checks shared by the bounded instruction selectors.
const body = items => (items ?? []).filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null && !v.struct ? v.name : undefined;
const array = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 && v.name.endsWith('$')
    ? v.name : undefined;
const n = v => v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : undefined;
const ascii = v => v?.kind === 'string' && !/[^ -~]/.test(v.value) ? v.value : undefined;
const sourceLine = v => v.t?.line ?? v.lineEntry;

const block = Symbol('body');
const sequence = (...items) => ({[block]: items});
const variable = name => ({kind: 'variable', name, indices: null});
const num = value => ({kind: 'number', value});
const str = value => ({kind: 'string', value});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const add = (a, b) => binary('+', a, b);
const sub = (a, b) => binary('-', a, b);
const join = (...items) => items.reduce(add);
const cell = (name, index) => ({kind: 'variable', name, indices: [index]});
const extent = name => ({kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: num(1)});
const builtin = (name, ...args) => ({kind: 'builtin', name, args});
const assign = (variable, value, op = '=') => ({kind: 'assign', variable, value, op});
const loop = (variable, start, end, items, step = 1) =>
    ({kind: 'for', variable, start, end, step: num(step), body: sequence(...items)});
const branch = (condition, yes, no = []) => ({kind: 'if', condition, yes: sequence(...yes), no: sequence(...no)});
const print = value => ({kind: 'print', items: [{kind: 'value', value}]});

function matches(node, pattern) {
    if (pattern?.[block]) return Array.isArray(node) && matches(body(node), pattern[block]);
    if (pattern?.kind === 'number') {
        if (Number.isInteger(pattern.value)) return n(node) === pattern.value;
        return node?.kind === 'number' && node.value === String(pattern.value);
    }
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

export {body, scalar, array, n, ascii, sourceLine, sequence, variable, num, str, binary, add, sub, join, cell, extent,
    builtin, assign, loop, branch, print, matches};
