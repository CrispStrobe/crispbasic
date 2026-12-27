// SPDX-License-Identifier: BSD-3-Clause
// Lower a bounded binary-lifting search through a read-only literal vector.
// Probe addresses are selected by font comparisons, never from corpus results.
import {printItems} from './print.mjs';
import target from './target.json' with {type: 'json'};

const body = list => (list ?? []).filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null && !v.struct && !v.structArray &&
    /^[a-z_]\w*%?$/i.test(v.name) ? v.name : undefined;
const array = v => (v?.kind === 'variable' || v?.kind === 'array-ref') && v.indices?.length === 0 &&
    /^[a-z_]\w*%?$/i.test(v.name) ? v.name : undefined;
const int = v => v?.kind === 'unary' && ['+', '-'].includes(v.op) ? (v.op === '-' ? -1 : 1) * int(v.value) :
    v?.kind === 'number' && /^-?\d+$/.test(v.value) ? Number(v.value) : NaN;
const variable = name => ({kind: 'variable', name, indices: null});
const literal = value => ({kind: 'number', value});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const assign = (variable, op, value) => ({kind: 'assign', variable, op, value});
const cell = (name, index) => ({kind: 'variable', name, indices: [index]});
const result = value => ({kind: 'return', value});
const zero = literal(0), two = literal(2);

function matches(node, pattern) {
    if (pattern?.kind === 'number') return int(node) === pattern.value;
    if (Array.isArray(pattern)) return Array.isArray(node) && node.length === pattern.length &&
        pattern.every((item, i) => matches(node[i], item));
    if (pattern && typeof pattern === 'object') return !!node && Object.keys(pattern).every(key => matches(node[key], pattern[key]));
    return node === pattern;
}

function split(s) {
    if (s?.kind === 'if' && !s.physicalEmptyThen && !s.sharedEndif)
        return {tests: [s.condition], yes: body(s.yes), no: body(s.no)};
    if (s?.kind !== 'inline-if' || s.clauses.length > 2) return;
    const yes = body(s.clauses[0]), no = body(s.clauses[1]), tests = [];
    while (yes[0]?.kind === 'inline-if-guard') tests.push(yes.shift().condition);
    if (tests.length) return {tests, yes, no};
}

function checkRoutine(def, name) {
    if (def?.kind !== 'definition' || def.paren !== true || !def.name.startsWith('FN') || def.params.length !== 4 ||
        def.params.some(p => p.returnParameter || p.struct || p.structArray)) return;
    const [table, ...formals] = def.params;
    const parameter = array(table), names = formals.map(scalar);
    if (!parameter || !table.array || parameter.endsWith('%') !== name.endsWith('%') ||
        !names.every(n => n?.endsWith('%'))) return;
    const [locals, init, grow, halve, repeat, finish, ...rest] = body(def.body);
    const hop = scalar(locals?.variables?.[0]);
    if (rest.length || locals?.kind !== 'local' || locals.variables.length !== 1 || !hop?.endsWith('%') ||
        new Set([parameter, ...names, hop]).size !== 5) return;
    const [needle, low, high, stride] = [...names, hop].map(variable);
    const probe = binary('+', low, stride);
    const halveHop = s => ['/=', 'DIV='].some(op => matches(s, assign(stride, op, two)));
    if (!matches(init, assign(stride, '=', two)) || grow?.kind !== 'while' ||
        !matches(grow.condition, binary('<', stride, binary('-', high, low))) ||
        !matches(body(grow.body), [assign(stride, '*=', two)]) || !halveHop(halve) ||
        repeat?.kind !== 'repeat' || !matches(repeat.condition, binary('=', stride, zero))) return;
    const [probeBranch, next, ...extra] = body(repeat.body);
    let guards = split(probeBranch);
    if (!guards || guards.no.length || extra.length || !halveHop(next)) return;
    // The pair of inline guards can also be expressed as two block IFs.
    if (guards.tests.length === 1 && guards.yes.length === 1) {
        const inner = split(guards.yes[0]);
        if (inner && !inner.no.length) guards = {...inner, tests: [...guards.tests, ...inner.tests]};
    }
    const returns = split(finish);
    if (!matches(guards.tests, [binary('<=', probe, high), binary('>=', needle, cell(parameter, probe))]) ||
        !matches(guards.yes, [assign(low, '+=', stride)]) ||
        !matches(returns?.tests, [binary('=', needle, cell(parameter, low))]) ||
        !matches(returns.yes, [result(low)]) || !matches(returns.no, [result(literal(-1))])) return;
    return {hopLine: init.t.line, probeLine: probeBranch.t.line, finishLine: finish.t.line};
}

function printing(s, keyName, value, shifted, resultName, found) {
    if (s?.kind !== 'print') return;
    const refused = Symbol();
    let layout;
    try { layout = printItems(s, () => { throw refused; }); }
    catch (error) { if (error === refused) return; throw error; }
    const parts = [];
    const text = value => value.split('"').map(s => s ? '"' + s + '"' : '').join(';CHR$34;').replace(/^;|;$/g, '');
    for (const item of layout.values) {
        if (item.kind !== 'value') return;
        const node = item.value, name = scalar(node);
        if (node.kind === 'string') {
            if (/[^ -~]/.test(node.value)) return;
            const escaped = text(node.value);
            if (escaped) parts.push(escaped);
        } else if (name && name === keyName && !shifted) parts.push((item.field ? ',' : '') + 'A');
        else if (name === resultName && found) parts.push((item.field ? ',' : '') + 'B');
        else {
            const n = name && name === keyName ? value : name === resultName ? -1 : int(node);
            if (!Number.isInteger(n) || Math.abs(n) > target.wideMax) return;
            parts.push(text(String(n).padStart(item.field ? 10 : 0)));
        }
    }
    return 'PRINT ' + parts.join(';') + (layout.hold ? ';' : '');
}

export function compileIndexedSearch(parsed, filename) {
    const [dim, load, ...tail] = body(parsed.main), defs = parsed.parser.definitions;
    if (defs.length !== 1 || dim?.kind !== 'dim' || dim.variables.length !== 1 || load?.kind !== 'array-assign') return;
    const [vector] = dim.variables, name = array(load.variable), values = load.values.map(int);
    if (!name || vector.kind !== 'variable' || vector.name !== name || vector.indices?.length !== 1 ||
        int(vector.indices[0]) !== values.length - 1 || !values.length || values.length > 32 ||
        !values.every(n => Number.isInteger(n) && Math.abs(n) <= target.wideMax)) return;
    const key = tail[0]?.value?.kind === 'call' ? null : tail.shift();
    const [search, display, stop, ...rest] = tail, call = search?.value, [def] = defs;
    const keyName = scalar(key?.variable), index = scalar(search?.variable);
    if (rest.length || stop?.kind !== 'end' || search?.kind !== 'assign' || search.op !== '=' || !index?.endsWith('%') ||
        call?.kind !== 'call' || call.paren !== true || call.name !== def.name || call.args.length !== 4 ||
        array(call.args[0]) !== name || (key && (key.kind !== 'assign' || key.op !== '=' || !keyName ||
        keyName === index || scalar(call.args[1]) !== keyName))) return;
    const value = int(key ? key.value : call.args[1]), first = int(call.args[2]), to = call.args[3];
    const last = to.kind === 'array-query' && array(to.variable) === name && int(to.axis) === 1 ? values.length - 1 : int(to);
    if (!Number.isInteger(value) || Math.abs(value) > target.wideMax || !(first >= 0 && first <= last && last < values.length)) return;
    const plan = checkRoutine(def, name);
    if (!plan) return;
    const minimum = Math.min(value, ...values), maximum = Math.max(value, ...values);
    const origin = minimum >= 0 && maximum <= target.maxValue ? 0 : minimum;
    if (maximum - origin > target.maxValue) return;
    const displayBranch = display?.kind === 'print' ? {yes: [display], no: [display]} : split(display);
    if (!displayBranch || (display.kind !== 'print' && !matches(displayBranch.tests, [binary('>=', variable(index), zero)])) ||
        displayBranch.yes.length !== 1 || displayBranch.no.length > 1) return;
    const yes = printing(displayBranch.yes[0], keyName, value, origin !== 0, index, true);
    const no = displayBranch.no.length ? printing(displayBranch.no[0], keyName, value, origin !== 0, index, false) : '';
    if (yes === undefined || no === undefined) return;

    const instructions = [], lines = [];
    function emit(line, ...ops) {
        for (const op of ops) { instructions.push(op); lines.push(line); }
    }
    function read(register, candidates, line) {
        for (const i of candidates) {
            const load = 'X=' + (values[i] - origin);
            if (candidates.length === 1) emit(line, load);
            else emit(line, 'IF ' + register + '=' + i + ' THEN', load, 'ENDIF');
        }
    }
    emit(search.t.line, 'A=' + (value - origin), 'B=' + first);
    let stride = 2;
    while (stride < last - first) stride *= 2;
    const reachable = new Set([first]);
    for (let hop = stride / 2; hop >= 1; hop /= 2) {
        const next = [...reachable].map(i => i + hop).filter(i => i <= last);
        if (!next.length) continue;
        emit(plan.hopLine, 'C=B+' + hop);
        emit(plan.probeLine, 'IF C<=' + last + ' THEN');
        read('C', next, plan.probeLine);
        emit(plan.probeLine, 'IF A>=X THEN', 'B=C', 'ENDIF', 'ENDIF');
        for (const index of next) reachable.add(index);
    }
    read('B', [...reachable], plan.finishLine);
    emit(display.t.line, 'IF A=X THEN', yes, ...(no ? ['ELSE', no] : []), 'ENDIF');
    emit(stop.t.line, 'END');
    if (instructions.length > target.standaloneSteps) return;
    return {program: instructions.join(target.separator), wide: false, lines};
}
