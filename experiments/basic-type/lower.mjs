// SPDX-License-Identifier: BSD-3-Clause
import {foldText} from './strings.mjs';
import {vectorSearch} from './search.mjs';
import {inlineCalls} from './inline.mjs';

// Resolve fixed array shapes and addresses. Arithmetic on the elements still
// runs in the font, including the multiply/add sequence for each dot product.
export function lowerGrid(main, definitions, filename, wide) {
    const arrays = new Map(), result = [];
    function refuse(node, message) {
        throw new Error(filename + ':' + node.t.line + ':' + node.t.column + ': CrispBASIC Font ' + message);
    }
    const literal = (node, value) => ({kind: 'number', value: String(value), t: node.t});
    const binary = (left, op, right) => ({kind: 'binary', t: left.t, left, op, right});
    const assign = (variable, value, t) => ({kind: 'assign', variable, value, t, op: '='});
    function index(node) {
        if (node?.kind === 'number' && /^\d+$/.test(node.value)) return Number(node.value);
    }
    function table(v) {
        const a = arrays.get(v.name);
        if (!a) refuse(v, 'needs DIM before array use');
        return a;
    }
    function declare(v) {
        const shape = v.indices?.map(d => index(d) + 1) ?? [];
        const size = shape.reduce((n, d) => n * d, 1);
        if (!shape.length || shape.length > 2 || !(size <= 32) || !/^[a-z_]\w*[%$]?$/i.test(v.localType ?? v.name) || arrays.has(v.name))
            refuse(v, 'needs a fresh one- or two-dimensional array of at most 32 elements');
        arrays.set(v.name, {size, shape, strings: (v.localType ?? v.name).endsWith('$'), cells: new Map()});
    }
    function initialize(s) {
        const a = table(s.variable);
        const valid = v => a.strings ? v.kind === 'string' && !/[^ -~£]/.test(v.value) :
            index(v) !== undefined || (v.kind === 'unary' && v.op === '-' && index(v.value) !== undefined);
        if (a.values || s.variable.indices.length || s.values.length !== a.size || !s.values.every(valid))
            refuse(s, 'requires one literal initializer per array element');
        a.values = s.values.slice();
    }
    function reduction(terms, node) {
        if (wide) return {kind: 'sumTerms', t: node.t, terms};
        return terms.reduce((x, y) => binary(x, '+', y));
    }
    function dotProduct(s) {
        const dst = table(s.variable), [op] = s.operations;
        if (s.op !== '=' || s.operations.length !== 1 || op.op !== '.' || s.values.length ||
            dst.strings || dst.values || op.left.kind !== 'variable' || op.right.kind !== 'variable')
            refuse(s, 'requires a single dot product into a fresh numeric array');
        const a = table(op.left), b = table(op.right);
        if (!a.values || !b.values || a.strings || b.strings || a.cells.size || b.cells.size)
            refuse(s, 'requires initialized constant numeric operands');
        const rows = a.shape.length === 2 ? a.shape[0] : 1;
        const cols = b.shape[1] ?? 1, n = b.shape[0];
        if (a.shape.at(-1) !== n || dst.size !== rows * cols ||
            (dst.shape.length === 2 ? dst.shape[0] !== rows : rows > 1 && cols > 1))
            refuse(s, 'requires conformable array dimensions');
        dst.values = Array.from({length: dst.size}, (_, i) => reduction(
            Array.from({length: n}, (_, k) => binary(a.values[Math.floor(i / cols) * n + k], '*',
                b.values[k * cols + i % cols])), s));
    }
    const counters = new Map();
    function address(v, a) {
        if (v.indices.length !== a.shape.length) refuse(v, 'requires one index per array dimension');
        return v.indices.reduce((offset, node, axis) => {
            const i = node.kind === 'variable' && !node.indices ? counters.get(node.name) : index(node);
            if (!(i >= 0 && i < a.shape[axis])) refuse(v, 'needs an in-range constant or loop index');
            return offset * a.shape[axis] + i;
        }, 0);
    }
    function expression(node) {
        if (node.kind === 'array-query') {
            const size = table(node.variable).shape[index(node.axis) - 1];
            if (!size) refuse(node, 'requires a valid DIM axis');
            return literal(node, size - 1);
        }
        const squared = node.kind === 'binary' && node.op === '^' && index(node.right) === 2 &&
            node.left.kind === 'array-reduce' && node.left.name === 'MOD';
        if (node.kind === 'array-reduce' || squared) {
            const a = table((squared ? node.left : node).variable);
            if (!a.values) refuse(node, 'requires initialized arrays');
            if (a.strings && node.name === 'SUMLEN')
                return literal(node, a.values.reduce((n, v) => n + v.value.length, 0));
            if (a.strings || (!squared && node.name !== 'SUM')) refuse(node, 'supports SUM, SUMLEN and MOD(array())^2');
            return reduction(a.values.map(v => squared ? binary(v, '*', v) : v), node);
        }
        if (node.kind === 'variable' && node.indices) {
            const a = table(node), i = address(node, a);
            if (!a.values?.[i]) refuse(node, 'requires an initialized element');
            return {...a.values[i], t: node.t};
        }
        if (node.kind === 'builtin') return foldText({...node, args: node.args.map(expression)}, refuse);
        if (node.kind === 'binary') return foldText({...node, left: expression(node.left), right: expression(node.right)}, refuse);
        if (node.kind === 'unary') return {...node, value: expression(node.value)};
        return node;
    }
    function simple(s, nested = false) {
        const child = b => simple(b, true);
        if (s.kind === 'for') return {...s, body: s.body.map(child)};
        if (s.kind === 'if') return {...s, condition: expression(s.condition),
            yes: s.yes.map(child), no: s.no.map(child)};
        if (s.kind === 'inline-if') return {...s, clauses: s.clauses.map(c => c.map(child))};
        if (s.kind === 'inline-if-guard') return {...s, condition: expression(s.condition)};
        if (s.kind === 'print') return {...s, items: s.items.map(item =>
            item.kind === 'value' ? {...item, value: expression(item.value)} : item)};
        if (s.kind !== 'assign') return s;
        let variable = s.variable;
        if (counters.has(variable.name)) refuse(s, 'cannot modify a table loop counter');
        if (variable.indices) {
            if (nested) refuse(s, 'requires unconditional table writes');
            const a = table(variable), i = address(variable, a);
            if (a.strings) refuse(s, 'string tables are read-only');
            a.values ??= Array.from({length: a.size}, () => literal(s, 0));
            if (!a.cells.has(i)) a.cells.set(i, {...variable, indices: null, name: Symbol('cell')});
            variable = a.cells.get(i);
        }
        let value = expression(s.value);
        if (['+=', '-=', '*='].includes(s.op)) value = binary(expression(s.variable), s.op[0], value);
        else if (s.op !== '=') refuse(s, 'supports =, +=, -= and *=');
        if (s.variable.indices) {
            const a = table(s.variable);
            a.values[address(s.variable, a)] = variable;
        }
        return assign(variable, value, s.t);
    }
    // A read-only one-dimensional loop can use runtime index tests.
    // For writes, descending bounds and matrices, specialize each fixed
    // iteration so the updated cell has a stable register on every path.
    let iterations = 0;
    function tableLoop(s) {
        const first = index(expression(s.start)), last = index(expression(s.end));
        const step = s.step.kind === 'unary' && s.step.op === '-' ? -index(s.step.value) : index(s.step);
        if (!(first < 32 && last < 32 && Math.abs(step) === 1 && (last - first) * step >= 0) ||
            counters.has(s.variable.name) || counters.size >= 2 ||
            !s.body.every(b => ['print', 'noop', 'assign', 'for'].includes(b.kind)))
            refuse(s, 'table loops require fixed bounds 0–31, STEP 1 or -1 and a straight-line body');
        const expand = step < 0 || counters.size || s.body.some(b => b.kind === 'for' || b.variable?.indices);
        const body = [];
        if (expand) result.push(assign(s.variable, literal(s, first), s.t));
        for (let i = first; i !== last + step; i += step) {
            if (++iterations > 128) refuse(s, 'exceeds 128 table iterations');
            counters.set(s.variable.name, i);
            if (expand) {
                for (const b of s.body) {
                    if (b.kind === 'for') tableLoop(b);
                    else result.push(simple(b));
                }
                result.push(assign(s.variable, binary(s.variable, step > 0 ? '+' : '-', literal(s, 1)), s.t));
            } else {
                body.push({kind: 'if', t: s.t, condition: binary(s.variable, '=', literal(s, i)),
                    yes: s.body.map(b => simple(b)), no: []});
            }
            counters.delete(s.variable.name);
        }
        if (!expand) result.push({...s, start: literal(s, first), end: literal(s, last), body});
    }
    const info = {textSpecialized: false};
    main = inlineCalls(main, definitions, refuse, info);
    const scanned = vectorSearch(main, refuse);
    if (scanned !== main) info.textSpecialized = true;
    main = scanned;
    const vectors = new Set(main.filter(s => s.kind === 'dim')
        .flatMap(s => s.variables.filter(v => v.indices?.length === 1).map(v => v.name)));
    wide ||= main.some(s =>
        (s.kind === 'array-expression-assign' && vectors.has(s.variable.name)) ||
        (s.kind === 'array-assign' && s.values.some(v => v.kind === 'unary' && v.op === '-')) ||
        (s.kind === 'for' && vectors.size && (s.step.kind === 'unary' ||
            s.body.some(b => b.op === '*=' && b.value?.indices))));
    for (const s of main) {
        if (s.kind === 'dim') {
            for (const v of s.variables) declare(v);
        } else if (s.kind === 'array-assign') initialize(s);
        else if (s.kind === 'array-expression-assign') dotProduct(s);
        else if (s.kind === 'for' && arrays.size) tableLoop(s);
        else result.push(simple(s));
    }
    return {main: result, wide, ...info};
}
