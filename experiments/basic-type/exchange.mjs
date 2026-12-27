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

const dimensionOf = name => ({kind: 'array-query', variable: {kind: 'variable', name, indices: []}, axis: one});
const descending = (variable, start, end, ...body) => ({...loop(variable, start, end, ...body), step: number(-1)});
const earlyReturn = {kind: 'return', value: null};
const integerNames = names => names.every(name => name?.endsWith('%'));

// These routines have the same observable result as an ascending sorting
// network when called on the whole array with the checked bounds below.
function quicksort(def, [table, start, count]) {
    const [local, stop, end, lower, upper, pivot, scan, first, last, ...extra] = executable(def.body);
    const names = [end, lower, upper, pivot].map(s => scalarName(s?.variable));
    if (extra.length || !locals(local, [table, start, count], names) ||
            !integerNames(names.slice(0, 3)) || names[3].endsWith('%')) return false;
    const [tail, left, right, key] = names.map(variable);
    const from = variable(start), length = variable(count);
    const low = element(table, left), high = element(table, right);
    const partition = (offset, bound) => call(def.name, ref(table), offset, binary('+', binary('-', bound, offset), one));
    const whileLoop = (condition, update) => ({kind: 'while', condition, body: statements(update)});
    return match(stop, branch(binary('<', length, number(2)), earlyReturn)) &&
        match(end, assign(tail, lessOne(binary('+', from, length)))) &&
        match(lower, assign(left, from)) && match(upper, assign(right, tail)) &&
        match(pivot, assign(key, element(table, binary('DIV', binary('+', left, right), number(2))))) &&
        match(scan, {kind: 'repeat', condition: binary('>', left, right), body: statements(
            whileLoop(binary('<', low, key), assign(left, one, '+=')),
            whileLoop(binary('>', high, key), assign(right, one, '-=')),
            branch(binary('<=', left, right), swap(low, high), assign(left, one, '+='), assign(right, one, '-='))
        )}) &&
        match(first, branch(binary('<', from, right), partition(from, right))) &&
        match(last, branch(binary('<', left, tail), partition(left, tail)));
}

function countingSort(def, [table, lower, upper]) {
    const [local, dim, count, restore, ...extra] = executable(def.body);
    const [array] = dim?.variables ?? [];
    const [write] = executable(executable(restore?.body)[0]?.body);
    const index = scalarName(count?.variable), output = scalarName(write?.variable?.indices?.[0]);
    const bins = array?.name;
    const declared = local?.variables ?? [];
    const tables = declared.filter(v => arrayName(v) === bins && typeof bins === 'string');
    if (extra.length || !table.endsWith('%') || !integerNames([index, output, bins]) ||
            new Set([table, lower, upper, index, output, bins]).size !== 6 ||
            local?.kind !== 'local' || declared.length !== 3 || tables.length !== 1 ||
            !locals({...local, variables: declared.filter(v => v !== tables[0])}, [table, lower, upper, bins], [index, output]))
        return false;
    const i = variable(index), z = variable(output);
    const lo = variable(lower), hi = variable(upper);
    const bin = value => element(bins, binary('-', value, lo));
    return match(dim, {kind: 'dim', variables: [element(bins, binary('-', hi, lo))]}) &&
        match(count, loop(i, zero, dimensionOf(table), assign(bin(element(table, i)), one, '+='))) &&
        match(restore, loop(i, lo, hi, {kind: 'while', condition: bin(i), body: statements(
            assign(element(table, z), i), assign(z, one, '+='), assign(bin(i), one, '-=')
        )}));
}

function procedureParams(def, arity, table) {
    if (def?.kind !== 'definition' || def.paren !== true || !def.name.startsWith('PROC') ||
            def.params.length !== arity || def.params.some(p => p.returnParameter || p.struct || p.structArray)) return;
    const [arg, ...rest] = def.params;
    const name = arrayName(arg), scalars = rest.map(scalarName);
    if (!name || arg.array !== true || suffix(name) !== suffix(table) || !integerNames(scalars) ||
            new Set([name, ...scalars]).size !== arity) return;
    return [name, ...scalars];
}

function pancake(def, flip, table) {
    const params = procedureParams(def, 1, table), flipParams = procedureParams(flip, 2, table);
    if (!params || !flipParams) return false;
    const [a] = params, [b, length] = flipParams;
    const [local, outer, ...rest] = executable(def.body);
    const [initial, scan] = executable(outer?.body);
    const names = [scalarName(outer?.variable), scalarName(scan?.variable), scalarName(initial?.variable)];
    const [guard, flipLocal, decrement, swaps, ...extra] = executable(flip.body);
    const flipIndex = scalarName(swaps?.variable);
    if (rest.length || extra.length || !integerNames([...names, flipIndex]) ||
            !locals(local, params, names) || !locals(flipLocal, flipParams, [flipIndex])) return false;
    const [end, j, maximum] = names.map(variable), i = variable(flipIndex), n = variable(length), two = number(2);
    if (!match(outer, descending(end, binary('+', dimensionOf(a), one), two,
        assign(maximum, zero), loop(j, one, lessOne(end),
            branch(binary('>', element(a, j), element(a, maximum)), assign(maximum, j))),
        assign(maximum, one, '+='), branch(binary('<', maximum, end),
            branch(binary('>', maximum, one), call(flip.name, ref(a), maximum)), call(flip.name, ref(a), end))))) return false;
    return match(guard, branch(binary('<', n, two), earlyReturn)) && match(decrement, assign(n, one, '-=')) &&
        match(swaps, loop(i, zero, binary('DIV', n, two), swap(element(b, i), element(b, binary('-', n, i)))));
}

function heap(def, prepare, sift, table) {
    const params = procedureParams(def, 1, table), prepareParams = procedureParams(prepare, 1, table),
        siftParams = procedureParams(sift, 3, table);
    if (!params || !prepareParams || !siftParams) return false;
    const [a] = params, [b] = prepareParams, [cells, start, last] = siftParams;
    const [local, setup, extract, ...rest] = executable(def.body);
    const [prepareLocal, bound, build, ...extra] = executable(prepare.body);
    const [siftLocal, initialize, walk, ...other] = executable(sift.body);
    const endName = scalarName(extract?.variable), startName = scalarName(build?.variable), boundName = scalarName(bound?.variable);
    const [initChild, select, advance, ...unused] = executable(walk?.body);
    const childName = scalarName(initChild?.variable), rootName = scalarName(initialize?.variable);
    if (rest.length || extra.length || other.length || unused.length ||
            !integerNames([endName, startName, boundName, childName, rootName]) ||
            !locals(local, params, [endName]) || !locals(prepareLocal, prepareParams, [startName, boundName]) ||
            !locals(siftLocal, siftParams, [childName, rootName])) return false;
    const end = variable(endName), from = variable(startName), maximum = variable(boundName),
        child = variable(childName), root = variable(rootName), limit = variable(last), two = number(2);
    if (!match(setup, call(prepare.name, ref(a))) || !match(extract, descending(end, dimensionOf(a), one,
        swap(element(a, end), element(a, zero)), call(sift.name, ref(a), zero, lessOne(end)))) ||
        !match(bound, assign(maximum, dimensionOf(b))) || !['/', 'DIV'].some(op => match(build,
            descending(from, binary(op, lessOne(maximum), two), zero, call(sift.name, ref(b), from, maximum))))) return false;

    const left = binary('+', binary('*', root, two), one), right = binary('+', child, one);
    if (walk.kind !== 'while' || !match(initialize, assign(root, variable(start))) ||
        !match(walk.condition, binary('<=', left, limit)) || !match(initChild, assign(child, left))) return false;
    const within = binary('<=', right, limit), larger = binary('<', element(cells, child), element(cells, right));
    const choose = assign(child, one, '+=');
    const joined = {kind: 'inline-if', clauses: [[{kind: 'inline-if-guard', condition: within},
        {kind: 'inline-if-guard', condition: larger}, choose]]};
    if (!match(select, joined) && !match(select, branch(within, branch(larger, choose)))) return false;
    const swapRoot = branch(binary('<', element(cells, root), element(cells, child)),
        swap(element(cells, root), element(cells, child)), assign(root, child));
    return match(advance, {...swapRoot, no: statements(earlyReturn)});
}

function pancakePairs(size) {
    const pairs = [];
    function reverse(end, guard) {
        for (let left = 0, right = end; left < right; left++, right--)
            pairs.push({left, right, action: 'force', ...(guard === undefined ? {} : {guard})});
    }
    for (let end = size - 1; end > 0; end--) {
        pairs.push({set: 0});
        for (let candidate = 1; candidate <= end; candidate++)
            for (let previous = 0; previous < candidate; previous++)
                pairs.push({left: candidate, right: previous, action: 'probe', guard: previous, target: candidate});
        // When the maximum is already last, these two reversals cancel.
        for (let maximum = 1; maximum <= end; maximum++) reverse(maximum, maximum);
        reverse(end);
    }
    return pairs;
}

function heapPairs(size) {
    const pairs = [];
    function sift(start, end) {
        pairs.push({set: start});
        for (let root = start; root * 2 + 1 <= end; root++) {
            const left = root * 2 + 1, right = left + 1;
            pairs.push({set: 10 + left, guard: root});
            if (right <= end) pairs.push({left: right, right: left, action: 'probe', guard: 10 + left, target: 10 + right});
            pairs.push({left, right: root, action: 'follow', guard: 10 + left, target: left});
            if (right <= end) pairs.push({left: right, right: root, action: 'follow', guard: 10 + right, target: right});
        }
    }
    for (let start = Math.floor((size - 2) / 2); start >= 0; start--) sift(start, size - 1);
    for (let end = size - 1; end > 0; end--) {
        pairs.push({left: 0, right: end, action: 'force'});
        sift(0, end - 1);
    }
    return pairs;
}

function guardedPairs(sort, definitions, table, size) {
    if (sort.kind !== 'procedure' || !match(sort, call(sort.name, ref(table)))) return;
    const entry = definitions.find(def => def.name === sort.name);
    if (definitions.length === 2 && pancake(entry, definitions.find(def => def !== entry), table))
        return pancakePairs(size);
    if (definitions.length !== 3 || !entry) return;
    const [, setup] = executable(entry.body);
    const prepare = definitions.find(def => def !== entry && def.name === setup?.name);
    const sift = definitions.find(def => def !== entry && def !== prepare);
    if (heap(entry, prepare, sift, table)) return heapPairs(size);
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

// The pivot and its successor are selected in the font. Each transition
// includes only potential comparisons, independent of the current values.
function permutations(outer, definitions, table, size) {
    if (definitions.length !== 2 || outer.kind !== 'for' || !scalarName(outer.variable) ||
        integer(outer.start) !== 1 || integer(outer.step) !== 1) return;
    const rows = integer(outer.end);
    if (!(rows >= 1 && rows <= 32)) return;
    const [show, newline, next, ...extra] = executable(outer.body);
    const counter = scalarName(show?.variable);
    if (extra.length || !counter || counter === outer.variable.name ||
        !match(show, loop(variable(counter), zero, dimensionOf(table),
            {kind: 'print', items: [{kind: 'value', value: element(table, variable(counter))}, {kind: 'semicolon'}]})) ||
        !match(newline, {kind: 'print', items: []}) || next?.kind !== 'procedure' ||
        !match(next, call(next.name, ref(table)))) return;
    const step = definitions.find(d => d.name === next.name), flip = definitions.find(d => d !== step);
    const params = procedureParams(step, 1, table);
    if (!params || !flip?.name.startsWith('PROC') || flip.params.length !== 3 ||
        flip.params.some(v => v.returnParameter || v.struct)) return;
    const [a] = params, [arg, start, stop] = flip.params;
    const b = arrayName(arg), lo = scalarName(start), hi = scalarName(stop);
    if (!arg.array || !b || !lo || !hi || new Set([b, lo, hi]).size !== 3 || suffix(b) !== suffix(a)) return;
    const first = variable(lo), last = variable(hi);
    const repeat = (condition, ...actions) => ({kind: 'while', condition, body: statements(...actions)});
    if (!match(flip.body, statements(repeat(binary('<', first, last),
        swap(element(b, first), element(b, last)), assign(first, one, '+='), assign(last, one, '-='))))) return;
    const actions = executable(step.body);
    const local = actions.shift();
    const names = [0, 2, 4].map(i => scalarName(actions[i]?.variable));
    if (local?.kind !== 'local' || names.includes(undefined) || new Set([a, ...names]).size !== 4) return;
    const declared = local.variables.map(scalarName);
    if (declared.includes(undefined) || declared.includes(a) || new Set(declared).size !== declared.length ||
        !names.every(n => declared.includes(n))) return;
    const [end, pivot, candidate] = names.map(variable);
    const value = element(a, pivot), after = binary('+', pivot, one);
    const reverse = from => call(flip.name, ref(a), from, end);
    if (!match(actions, statements(assign(end, dimensionOf(a)), branch(binary('<', end, one), earlyReturn),
        assign(pivot, lessOne(end)), repeat(binary('>=', value, element(a, after)),
            assign(pivot, one, '-='), branch(binary('<', pivot, zero), reverse(zero), earlyReturn)),
        assign(candidate, end), repeat(binary('<=', element(a, candidate), value), assign(candidate, one, '-=')),
        swap(value, element(a, candidate)), reverse(after)))) return;

    const pairs = [];
    function reverseSuffix(from, guard) {
        for (let left = from, right = size - 1; left < right; left++, right--)
            pairs.push({action: 'force', left, right, guard});
    }
    const none = 19;
    for (let row = 1; row < rows; row++) {
        pairs.push({action: 'print'}, {set: none});
        for (let i = size - 2; i >= 0; i--)
            pairs.push({action: 'probe', left: i + 1, right: i, guard: none, target: i});
        for (let i = 0; i < size - 1; i++) {
            // Moving to the second bank of cursor states on the first
            // successful swap prevents any earlier successor from winning.
            for (let j = size - 1; j > i; j--)
                pairs.push({action: 'follow', left: j, right: i, guard: i, target: i + 10});
            reverseSuffix(i + 1, i + 10);
        }
        reverseSuffix(0, none);
    }
    if (pairs.length + (rows-1)*size + size + 2 <= 512) return pairs;
}

export function compileExchange(parsed) {
    const main = executable(parsed?.main), definitions = parsed?.parser?.definitions;
    if ((main.length !== 4 && main.length < 6) || !Array.isArray(definitions) || definitions.length > 3) return;
    const [dim, initial] = main, [display, newline, end] = main.slice(-3);
    const sorts = main.slice(2, -3);
    const table = dim.variables?.[0], name = table?.name;
    const dimension = integer(table?.indices?.[0]), size = dimension + 1;
    if (dim.kind !== 'dim' || dim.variables.length !== 1 || table.kind !== 'variable' ||
        !/^[a-z_]\w*%?$/i.test(name) || table.indices?.length !== 1 || !(size >= 2 && size <= 10)) return;
    if (initial.kind !== 'array-assign' || arrayName(initial.variable) !== name || initial.values.length !== size) return;
    const values = initial.values.map(integer);
    if (values.some(n => !(n >= -999 && n <= 999))) return;
    if (main.length === 4) {
        if (end.kind !== 'end') return;
        const pairs = permutations(main[2], definitions, name, size);
        if (pairs) return {values, pairs};
        return;
    }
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
    if (definitions.length > 1) {
        const pairs = guardedPairs(sort, definitions, name, size);
        if (pairs && pairs.length + size + 2 <= 512) return {values, pairs};
        return;
    }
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
        const first = integer(sort.args[1]), last = integer(sort.args[2]);
        const quick = first === 0 && last === size && quicksort(def, params);
        const counting = first >= -999 && last <= 999 && last >= first &&
            values.every(n => n >= first && n <= last) && countingSort(def, params);
        if (quick || counting) {
            insertionPairs(size, 1, pairs);
            return {values, pairs};
        }
    }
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
