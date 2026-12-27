// SPDX-License-Identifier: BSD-3-Clause
// Lower verified sort routines and fixed loop schedules to compare/exchanges
// on live font cells. Source values never affect the emitted pair stream.
const scalarName = node => node?.kind === 'variable' && node.indices === null &&
    !node.struct && !node.structArray && /^[a-z_]\w*%?$/i.test(node.name) ? node.name : undefined;
const arrayName = node => ['variable', 'array-ref'].includes(node?.kind) && node.indices?.length === 0 &&
    /^[a-z_]\w*%?$/i.test(node.name) ? node.name : undefined;
const suffix = name => name.endsWith('%') ? '%' : '';
const executable = body => Array.isArray(body) ? body.filter(s => s?.kind !== 'noop') : [];

function integer(node) {
    let sign = 1;
    if (node?.kind === 'unary' && ['+', '-'].includes(node.op)) {
        if (node.op === '-') sign = -1;
        node = node.value;
    }
    if (node?.kind !== 'number' || !/^-?\d+$/.test(node.value)) return;
    const value = sign * Number(node.value);
    if (Number.isSafeInteger(value)) return value || 0;
}

const block = Symbol('statement block');
const statements = (...items) => ({[block]: items});
const number = value => ({kind: 'number', value});
const variable = name => ({kind: 'variable', name, indices: null});
const element = (name, index) => ({kind: 'variable', name, indices: [index]});
const ref = name => ({kind: 'array-ref', name, indices: []});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const abs = value => ({kind: 'builtin', name: 'ABS', args: [value]});
const assign = (variable, value, op = '=') => ({kind: 'assign', variable, value, op});
const branch = (condition, ...yes) => ({kind: 'if', condition, yes: statements(...yes), no: statements()});
const loop = (variable, start, end, ...body) => ({kind: 'for', variable, start, end, step: number(1), body: statements(...body)});
const call = (name, ...args) => ({kind: 'procedure', name, paren: true, args});
const swap = (left, right) => ({kind: 'swap', left, right});
const one = number(1), zero = number(0);
const lessOne = node => binary('-', node, one);

function conditional(node) {
    if (node?.kind === 'if') return node.physicalEmptyThen || node.sharedEndif ? undefined : node;
    if (node?.kind !== 'inline-if' || node.clauses.length > 2) return;
    const [guard, ...yes] = node.clauses[0] ?? [];
    if (guard?.kind === 'inline-if-guard')
        return {kind: 'if', condition: guard.condition, yes, no: node.clauses[1] ?? []};
}

function match(node, expected) {
    // Match executable structure and leave source-map metadata to the caller.
    if (expected?.[block]) return Array.isArray(node) && match(executable(node), expected[block]);
    if (expected?.kind === 'number') return typeof expected.value === 'number'
        ? integer(node) === expected.value : node?.kind === 'number' && node.value === expected.value;
    if (expected?.kind === 'if') node = conditional(node);
    if (Array.isArray(expected))
        return Array.isArray(node) && node.length === expected.length && expected.every((item, i) => match(node[i], item));
    if (expected && typeof expected === 'object')
        return !!node && Object.keys(expected).every(key => match(node[key], expected[key]));
    return node === expected;
}

function locals(s, params, names) {
    if (s?.kind !== 'local' || names.some(name => name === undefined)) return false;
    const actual = s.variables.map(scalarName);
    return actual.length === names.length && names.every(name => actual.includes(name)) &&
        new Set([...params, ...names]).size === params.length + names.length;
}

function indexedInsertion(a, size, i, j, key, gap, start, guard) {
    const previous = binary('-', j, gap);
    return loop(i, start, lessOne(size),
        assign(key, element(a, i)), assign(j, i),
        {kind: 'while', condition: binary('AND', guard, binary('<', key, element(a, abs(previous)))),
            body: statements(assign(element(a, j), element(a, previous)), assign(j, gap, '-='))},
        assign(element(a, j), key));
}

function insertionVariables(s) {
    const [save, copy] = executable(s?.body);
    return [scalarName(s?.variable), scalarName(copy?.variable), scalarName(save?.variable)];
}

function insertion(def, params) {
    const [a, size] = params;
    const [local, outer, ...rest] = executable(def.body);
    const names = insertionVariables(outer);
    if (rest.length || !locals(local, params, names)) return false;
    const [i, j, key] = names.map(variable);
    return match(outer, indexedInsertion(a, variable(size), i, j, key, one, one, binary('>', j, zero)));
}

function bubble(def, params) {
    const [a, count] = params;
    const [local, repeat, ...rest] = executable(def.body);
    const [reset, sweep] = executable(repeat?.body);
    const names = [scalarName(sweep?.variable), scalarName(reset?.variable)];
    if (rest.length || !locals(local, params, names)) return false;
    const [i, lastSwap] = names.map(variable), n = variable(count);
    const previous = element(a, lessOne(i)), current = element(a, i);
    return match(repeat, {kind: 'repeat', condition: binary('=', lastSwap, zero), body: statements(
        assign(lastSwap, zero), loop(i, one, lessOne(n),
            branch(binary('>', previous, current), swap(previous, current), assign(lastSwap, i))),
        assign(n, lastSwap)
    )});
}

function shell(def, params) {
    const [a, count] = params;
    const [local, init, repeat, ...rest] = executable(def.body);
    const [shrink, sweep] = executable(repeat?.body);
    const names = [scalarName(init?.variable), ...insertionVariables(sweep)];
    if (rest.length || !locals(local, params, names)) return false;
    const [gap, i, j, key] = names.map(variable), n = variable(count);
    const update = executable(shrink?.kind === 'inline-if' ? shrink.clauses[1] : shrink?.no)[0]?.value;
    // DIV truncates the operands before division. Any positive literal
    // whose integer part is two represents the same halving schedule.
    if (update?.kind !== 'number' || !/^[0-9]+(?:\.[0-9]+)?$/.test(update.value) || Math.trunc(Number(update.value)) !== 2)
        return false;
    const reduce = {...branch(binary('=', gap, number(2)), assign(gap, one)),
        no: statements(assign(gap, update, 'DIV='))};
    return match(init, assign(gap, n)) && match(repeat, {kind: 'while', condition: gap, body: statements(reduce,
        indexedInsertion(a, n, i, j, key, gap, gap, binary('>=', j, gap)))});
}

function stooge(def, params) {
    const [a, first, last] = params;
    const [local, compare, recurse, ...rest] = executable(def.body);
    const size = local?.variables?.[0] && scalarName(local.variables[0]);
    if (rest.length || !locals(local, params, [size]) || !size.endsWith('%')) return false;
    const left = variable(first), right = variable(last), third = variable(size);
    const lo = element(a, left), hi = element(a, right), span = binary('-', right, left);
    const before = call(def.name, ref(a), left, binary('-', right, third));
    const after = call(def.name, ref(a), binary('+', left, third), right);
    const length = binary('+', span, one);
    const offset = op => assign(third, binary(op, length, number(3)));
    return match(compare, branch(binary('<', hi, lo), swap(lo, hi))) && ['/', 'DIV'].some(op =>
        match(recurse, branch(binary('>', span, one), offset(op), before, after, before)));
}

function insertionPairs(size, gap, pairs) {
    // Once insertion stops, every remaining pair belongs to the already
    // ordered part of that stride and therefore cannot exchange.
    for (let i = gap; i < size; i++)
        for (let j = i; j >= gap; j -= gap) pairs.push([j - gap, j]);
}

function inlinePairs(source, name, size) {
    const pairs = [], counters = new Map(), active = new Set();
    const maxPairs = 512 - size - 2;
    const bounded = n => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647;
    let budget = 32768, comparisons = 0;

    // Only the addresses and loop controls are static. An array read never
    // supplies a compile-time value.
    function constant(node, depth = 0) {
        if (--budget < 0 || depth > 16) return;
        const literal = integer(node);
        if (literal !== undefined) return bounded(literal) ? literal : undefined;
        if (node.kind === 'variable') return counters.get(scalarName(node));
        if (node.kind === 'array-query' && arrayName(node.variable) === name)
            return !node.axis ? 1 : constant(node.axis, depth + 1) === 1 ? size - 1 : undefined;
        if (node.kind === 'unary' && ['+', '-'].includes(node.op)) {
            const value = constant(node.value, depth + 1) * (node.op === '-' ? -1 : 1);
            return bounded(value) ? value || 0 : undefined;
        }
        if (node.kind !== 'binary') return;
        const left = constant(node.left, depth + 1), right = constant(node.right, depth + 1);
        if (left === undefined || right === undefined) return;
        let value;
        switch (node.op) {
        case '+': value = left + right; break;
        case '-': value = left - right; break;
        case '*': value = left * right; break;
        case 'DIV': value = Math.trunc(left / right); break;
        case 'MOD': value = left % right; break;
        }
        if (bounded(value)) return value || 0;
    }
    function address(node) {
        if (node?.kind !== 'variable' || node.name !== name || node.indices?.length !== 1) return;
        const index = constant(node.indices[0]);
        if (index >= 0 && index < size) return index;
    }
    function compare(s) {
        const test = conditional(s);
        if (!test || executable(test.no).length) return false;
        const [write, ...rest] = executable(test.yes), condition = test.condition;
        if (rest.length || write?.kind !== 'swap' || condition.kind !== 'binary' ||
            !['<', '<=', '>', '>='].includes(condition.op)) return false;
        const left = address(condition.left), right = address(condition.right);
        const dest = address(write.left), src = address(write.right);
        if (left === undefined || right === undefined ||
            !((left === dest && right === src) || (left === src && right === dest))) return false;
        comparisons++;
        if (left === right) return true;
        if (pairs.length >= maxPairs) return false;
        pairs.push(condition.op[0] === '>' ? [left, right] : [right, left]);
        return true;
    }
    function schedule(body) {
        for (const s of body) {
            if (--budget < 0) return false;
            if (s.kind !== 'for') {
                if (!compare(s)) return false;
                continue;
            }
            const control = scalarName(s.variable), first = constant(s.start);
            if (!control || active.has(control) || active.size >= 16 || first === undefined) return false;
            counters.set(control, first);
            const last = constant(s.end), step = constant(s.step);
            if (last === undefined || !step) return false;
            active.add(control);
            const children = executable(s.body);
            let current = first;
            // BBC BASIC executes the body once before NEXT checks the range.
            do {
                if (--budget < 0 || !schedule(children)) return false;
                current += step;
                if (!bounded(current)) return false;
                counters.set(control, current);
            } while (step > 0 ? current <= last : current >= last);
            active.delete(control);
        }
        return true;
    }
    if (schedule(source) && comparisons) return pairs;
}

export function compileExchange(parsed) {
    const main = executable(parsed?.main), definitions = parsed?.parser?.definitions;
    if (main.length < 6 || !Array.isArray(definitions) || definitions.length > 1) return;
    const [dim, initial] = main, [display, newline, end] = main.slice(-3);
    const sorts = main.slice(2, -3);
    const table = dim.variables?.[0], name = table?.name;
    const dimension = integer(table?.indices?.[0]), size = dimension + 1;
    if (dim.kind !== 'dim' || dim.variables.length !== 1 || table.kind !== 'variable' ||
        !/^[a-z_]\w*%?$/i.test(name) || table.indices?.length !== 1 || !(size >= 2 && size <= 10)) return;
    if (initial.kind !== 'array-assign' || arrayName(initial.variable) !== name || initial.values.length !== size) return;
    const values = initial.values.map(integer);
    if (values.some(n => !(n >= -999 && n <= 999))) return;
    const counter = scalarName(display.variable);
    const query = {kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: one};
    if (!counter || ![number(dimension), query].some(bound => match(display, loop(variable(counter), zero, bound,
        {kind: 'print', items: [{kind: 'value', value: element(name, variable(counter))}, {kind: 'semicolon'}]}))) ||
        !match(newline, {kind: 'print', items: []}) || end.kind !== 'end') return;
    if (!definitions.length) {
        const pairs = inlinePairs(sorts, name, size);
        if (pairs) return {values, pairs};
        return;
    }
    if (sorts.length !== 1) return;
    const [sort] = sorts;
    const [def] = definitions;
    if (def.kind !== 'definition' || def.paren !== true || !def.name.startsWith('PROC') ||
        sort.kind !== 'procedure' || sort.name !== def.name || sort.paren !== true || sort.args.length !== def.params.length ||
        !match(sort.args[0], ref(name)) || ![2, 3].includes(def.params.length)) return;
    const [array, ...scalars] = def.params;
    const arrayParameter = arrayName(array);
    const bounds = scalars.map(scalarName);
    if (!arrayParameter || array.array !== true || suffix(arrayParameter) !== suffix(name) ||
        def.params.some(p => p.returnParameter || p.struct || p.structArray) ||
        !bounds.every(n => n?.endsWith('%'))) return;
    const params = [arrayParameter, ...bounds], pairs = [];
    if (bounds.length === 2) {
        if (integer(sort.args[1]) !== 0 || ![number(dimension), query].some(bound => match(sort.args[2], bound)) ||
            !stooge(def, params)) return;
        function expand(lo, hi) {
            pairs.push([lo, hi]);
            if (hi - lo <= 1) return;
            const trim = Math.floor((hi - lo + 1) / 3);
            expand(lo, hi - trim);
            expand(lo + trim, hi);
            expand(lo, hi - trim);
        }
        expand(0, dimension);
    } else {
        if (integer(sort.args[1]) !== size) return;
        if (bubble(def, params)) {
            // Every sweep leaves its largest element in the ordered suffix.
            // The source's last-swap optimization can only shorten a sweep.
            for (let end = dimension; end > 0; end--)
                for (let i = 0; i < end; i++) pairs.push([i, i + 1]);
        } else if (insertion(def, params)) insertionPairs(size, 1, pairs);
        else if (shell(def, params)) {
            // The final zero-gap pass only compares each value with itself.
            for (let gap = Math.floor(size / 2); gap >= 1; gap = Math.floor(gap / 2)) insertionPairs(size, gap, pairs);
        } else return;
    }
    return {values, pairs};
}
