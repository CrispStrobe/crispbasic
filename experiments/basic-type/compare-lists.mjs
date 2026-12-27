// SPDX-License-Identifier: BSD-3-Clause
import {formatFields, printItems} from './print.mjs';
import target from './target.json' with {type: 'json'};

const {separator, wideMax} = target;
const refused = Symbol('unsupported list comparison');
const refuse = () => { throw refused; };
const real = body => body.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const array = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 ? v.name : undefined;
const inverse = {'<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '<>': '<>'};
const outcomes = {'<': [true, false], '<=': [true, false], '>': [false, true], '>=': [false, true],
    '=': [false, false], '<>': [true, true]};

function integer(node) {
    if (node?.kind === 'unary' && node.op === '-') {
        const n = integer(node.value);
        return n === undefined ? undefined : -n;
    }
    if (node?.kind === 'number' && /^\d+$/.test(node.value) && Number(node.value) <= wideMax)
        return Number(node.value);
}

function branch(s) {
    if (s?.kind === 'if') return {...s, yes: real(s.yes), no: real(s.no)};
    if (s?.kind !== 'inline-if' || s.clauses.length > 2) return;
    const [[guard, ...yes], no = []] = s.clauses;
    if (guard?.kind === 'inline-if-guard')
        return {...s, kind: 'if', condition: guard.condition, yes: real(yes), no: real(no)};
}

function relation(expr, name, left, right) {
    if (expr?.kind !== 'binary' || !Object.hasOwn(inverse, expr.op)) return;
    const a = name(expr.left), b = name(expr.right);
    if (a === left && b === right) return expr.op;
    if (a === right && b === left) return inverse[expr.op];
}

function conjuncts(expr) {
    return expr?.kind === 'binary' && expr.op === 'AND' ? [...conjuncts(expr.left), ...conjuncts(expr.right)] : [expr];
}

function boolean(node) {
    if (node?.kind === 'constant' && ['TRUE', 'FALSE'].includes(node.value)) return node.value === 'TRUE';
    const n = integer(node);
    if (n === 0 || n === -1) return n !== 0;
}

function comparator(definition) {
    if (!definition || definition.params.length !== 2) return;
    const [left, right] = definition.params.map(array);
    if (!left || !right || left === right || left.endsWith('$') || right.endsWith('$')) return;
    const body = real(definition.body);
    if (body.length !== 7 && body.length !== 8) return;
    const [local] = body, [loop, first, second, result] = body.slice(-4);
    if (local.kind !== 'local' || loop.kind !== 'while' || result.kind !== 'return') return;
    const [increment, ...other] = real(loop.body);
    const index = scalar(increment?.variable);
    if (!index || other.length || increment.kind !== 'assign' || !(increment.op === '+=' && integer(increment.value) === 1 ||
            increment.op === '=' && increment.value.kind === 'binary' && increment.value.op === '+' &&
            scalar(increment.value.left) === index && integer(increment.value.right) === 1)) return;

    const bounds = new Map();
    let initialized = false;
    for (const s of body.slice(1, -4)) {
        const name = scalar(s.variable);
        if (s.kind !== 'assign' || s.op !== '=' || !name) return;
        if (name === index && !initialized && integer(s.value) === 0) {
            initialized = true;
            continue;
        }
        if (s.value.kind !== 'array-query' || integer(s.value.axis) !== 1) return;
        const parameter = array(s.value.variable);
        if (![left, right].includes(parameter) || bounds.has(parameter)) return;
        bounds.set(parameter, name);
    }
    const leftBound = bounds.get(left), rightBound = bounds.get(right);
    const names = [index, leftBound, rightBound];
    const locals = new Set(local.variables.map(scalar));
    if (new Set(names).size !== names.length || locals.has(left) || locals.has(right) ||
            names.some(name => !name?.endsWith('%') || !locals.has(name))) return;

    const indexed = v => v?.kind === 'variable' && v.indices?.length === 1 && scalar(v.indices[0]) === index ? v.name : undefined;
    const guards = conjuncts(loop.condition);
    if (guards.length !== 3 || !guards.some(g => relation(g, indexed, left, right) === '=') ||
            !guards.some(g => relation(g, scalar, index, leftBound) === '<') ||
            !guards.some(g => relation(g, scalar, index, rightBound) === '<')) return;
    const final = relation(result.value, scalar, leftBound, rightBound);
    if (!final) return;
    const actual = new Map();
    for (const s of [first, second]) {
        const arm = branch(s);
        const sign = relation(arm?.condition, indexed, left, right);
        if (!['<', '>'].includes(sign) || actual.has(sign) || arm.yes.length !== 1 || arm.no.length || arm.yes[0].kind !== 'return') return;
        actual.set(sign, boolean(arm.yes[0].value));
    }
    const [less, greater] = outcomes[final];
    if (actual.get('<') !== less || actual.get('>') !== greater) return;
    return {operator: final, compareLine: loop.t.line, tieLine: result.t.line};
}

export function compileLists(parsed, _filename) {
    const tables = new Map(), comparators = new Map(), instructions = [], lines = [];
    let used = false;
    function emit(instruction, line, count = 1) {
        if (lines.length + count > target.steps * target.maxBatches) refuse();
        instructions.push(instruction);
        for (let i = 0; i < count; i++) lines.push(line);
    }
    function latch(left, right, line) {
        emit('B=' + left, line);
        emit('C=' + right, line);
        emit('B=B-C', line);
        emit('IF A=0 THEN', line);
        emit('A=B', line);
        emit('ENDIF', line);
    }
    function compare(call, line) {
        if (call.kind !== 'call' || call.args.length !== 2) refuse();
        const [left, right] = call.args.map(arg => tables.get(array(arg))?.values);
        if (!left || !right) refuse();
        if (!comparators.has(call.name))
            comparators.set(call.name, comparator(parsed.parser.definitions.find(def => def.name === call.name)));
        const model = comparators.get(call.name);
        if (!model) refuse();
        emit('A=0', line);
        for (let i = 0; i < Math.min(left.length, right.length); i++) {
            const a = left[i], b = right[i];
            if (Math.abs(a) + Math.abs(b) <= wideMax) latch(a, b, model.compareLine);
            else {
                // Compare a signed high part followed by a low bit when a
                // single WIDE subtraction might exceed its signed range.
                latch(Math.floor(a / 2), Math.floor(b / 2), model.compareLine);
                latch(a & 1, b & 1, model.compareLine);
            }
        }
        latch(left.length - 1, right.length - 1, model.tieLine);
        used = true;
        return 'IF A' + model.operator + '0 THEN';
    }
    function print(s, insideBranch = false) {
        const {values, hold} = printItems(s, refuse), line = s.t.line;
        if (!values.length && !hold) emit('PRINT', line);
        for (const [i, item] of values.entries()) {
            if (item.kind !== 'value') refuse();
            const end = hold || i + 1 < values.length ? ';' : '';
            const value = item.value;
            if (value.kind === 'string') {
                if (/[^ -~]|"/.test(value.value)) refuse();
                if (value.value || !end) emit('PRINT "' + value.value + '"' + end, line, value.value.length + (end ? 0 : 1));
            } else {
                if (value.kind === 'call' && !insideBranch) {
                    emit(compare(value, line), line);
                    emit('A=-1', line);
                    emit('ELSE', line);
                    emit('A=0', line);
                    emit('ENDIF', line);
                } else {
                    const n = integer(value);
                    if (n === undefined) refuse();
                    emit('A=' + n, line);
                }
                emit('PRINT ' + (item.field ? ',' : ';') + 'A' + end, line);
            }
        }
    }

    try {
        const main = real(parsed.main).map(s => s.kind === 'inline-if' ? branch(s) ?? refuse() : s);
        if (main.at(-1)?.kind === 'end') main.pop();
        for (const s of formatFields(main, refuse)) {
            if (s.kind === 'dim') {
                for (const v of s.variables) {
                    const bound = integer(v.indices?.[0]);
                    if (v.indices?.length !== 1 || v.name.endsWith('$') || bound === undefined || tables.has(v.name)) refuse();
                    tables.set(v.name, {bound, values: null});
                }
            } else if (s.kind === 'array-assign') {
                const table = tables.get(array(s.variable)), values = s.values.map(integer);
                if (!table || values.length !== table.bound + 1 || values.includes(undefined)) refuse();
                table.values = values;
            } else if (s.kind === 'if') {
                const line = s.t.line;
                if (![...s.yes, ...s.no].every(b => b.kind === 'print')) refuse();
                emit(compare(s.condition, line), line);
                for (const b of s.yes) print(b, true);
                if (s.no.length) {
                    emit('ELSE', line);
                    for (const b of s.no) print(b, true);
                }
                emit('ENDIF', line);
            } else if (s.kind === 'print') print(s);
            else refuse();
        }
    } catch (error) {
        if (error === refused) return;
        throw error;
    }
    if (used) return {program: 'WIDE:' + instructions.join(separator), wide: true, lines};
}
