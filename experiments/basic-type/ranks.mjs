// SPDX-License-Identifier: BSD-3-Clause
import {formatFields, printItems} from './print.mjs';
import target from './target.json' with {type: 'json'};

const {separator, wideMax, comparisons} = target;
const supportedBody = body => body.filter(s => s.kind !== 'noop');
const variable = node => node?.kind === 'variable' && node.indices == null ? node.name : undefined;
const builtin = (node, name, count) => node?.kind === 'builtin' && node.name === name && node.args.length === count;
const invert = {'<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '<>': '<>'};
const unsupported = Symbol('unsupported lowering');
const refuse = () => { throw unsupported; };

function integer(node) {
    if (node?.kind === 'unary' && node.op === '-') {
        const magnitude = integer(node.value);
        return magnitude === undefined ? undefined : -magnitude;
    }
    if (node?.kind === 'number' && /^\d+$/.test(node.value) && Number(node.value) <= wideMax)
        return Number(node.value);
}

function arms(statement) {
    if (statement?.kind === 'if')
        return {condition: statement.condition, yes: supportedBody(statement.yes), no: supportedBody(statement.no)};
    if (statement?.kind !== 'inline-if' || statement.clauses.length > 2) return;
    const [[guard, ...yes], no = []] = statement.clauses;
    if (guard?.kind === 'inline-if-guard') return {condition: guard.condition, yes, no};
}

function stringTraversal(definition) {
    if (!definition || definition.params.length !== 1) return;
    const parameter = variable(definition.params[0]);
    if (!parameter?.endsWith('$')) return;
    const body = supportedBody(definition.body);
    const [local, dim, initializer] = body;
    const [loop, returned] = body.slice(-2);
    if (local?.kind !== 'local' || dim?.kind !== 'dim' || dim.variables.length !== 1 ||
            initializer?.kind !== 'array-assign' || loop?.kind !== 'for' || returned?.kind !== 'return') return;
    const [table] = dim.variables;
    const array = table.name;
    const bound = integer(table.indices?.[0]);
    if (!array.endsWith('%') || table.indices?.length !== 1 || bound === undefined ||
            initializer.variable.name !== array || initializer.variable.indices?.length !== 0 ||
            initializer.values.length !== bound + 1) return;
    const weights = initializer.values.map(integer);
    if (weights.includes(undefined)) return;

    const isLength = node => builtin(node, 'LEN', 1) && variable(node.args[0]) === parameter;
    const step = integer(loop.step);
    const reverse = step === -1 && isLength(loop.start) && integer(loop.end) === 1;
    if (!reverse && !(step === 1 && integer(loop.start) === 1 && isLength(loop.end))) return;
    const position = variable(loop.variable);
    const operations = supportedBody(loop.body);
    if (operations.length !== 3 && operations.length !== 4) return;
    const [lookup] = operations;
    const [decision, remember] = operations.slice(-2);
    const rank = variable(lookup.variable), previous = variable(remember.variable), total = variable(returned.value);
    const names = [position, rank, previous, total, array];
    const locals = new Set(local.variables.map(v => v.name));
    if (new Set(names).size !== names.length || names.some(name => !name?.endsWith('%')) ||
            locals.size !== local.variables.length || locals.has(parameter) || names.some(name => !local.variables.some(v =>
                v.name === name && (name === array ? v.indices?.length === 0 : v.indices == null)))) return;
    if (lookup.kind !== 'assign' || lookup.op !== '=' || !builtin(lookup.value, 'INSTR', 2) ||
            remember.kind !== 'assign' || remember.op !== '=' || variable(remember.value) !== rank) return;
    const [alphabet, character] = lookup.value.args;
    if (alphabet.kind !== 'string' || /[^ -~]/.test(alphabet.value) || alphabet.value.length > bound || !builtin(character, 'MID$', 3) ||
            variable(character.args[0]) !== parameter || variable(character.args[1]) !== position ||
            integer(character.args[2]) !== 1) return;

    // A literal input outside the alphabet is declined before emitting code.
    if (operations.length === 4) {
        const invalid = arms(operations[1]);
        const guard = invalid?.condition;
        if (guard?.kind !== 'binary' || guard.op !== '=' || variable(guard.left) !== rank || integer(guard.right) !== 0 ||
            invalid.yes.length !== 1 || invalid.yes[0].kind !== 'error' || invalid.no.length) return;
    }
    const branch = arms(decision);
    const condition = branch?.condition;
    if (condition?.kind !== 'binary' || !Object.hasOwn(comparisons, condition.op) ||
            branch.yes.length !== 1 || branch.no.length > 1) return;
    const left = variable(condition.left), right = variable(condition.right);
    let comparison;
    if (left === rank && right === previous) comparison = condition.op;
    else if (left === previous && right === rank) comparison = invert[condition.op];
    else return;

    const update = s => s.kind === 'assign' && variable(s.variable) === total && ['+=', '-='].includes(s.op) &&
        s.value.kind === 'variable' && s.value.name === array && s.value.indices?.length === 1 &&
        variable(s.value.indices[0]) === rank ? s.op[0] : undefined;
    const yes = update(branch.yes[0]), no = branch.no.length ? update(branch.no[0]) : null;
    if (!yes || no === undefined) return;

    let initialTotal = 0, initialPrevious = 0;
    for (const s of body.slice(3, -2)) {
        const value = integer(s.value), name = variable(s.variable);
        if (s.kind !== 'assign' || s.op !== '=' || value === undefined) return;
        if (name === total) initialTotal = value;
        else if (name === previous) initialPrevious = value;
        else return;
    }
    return {alphabet: alphabet.value, reverse, weights, comparison, yes, no, initialTotal, initialPrevious,
        lines: {start: loop.t.line, lookup: lookup.t.line, remember: remember.t.line, branch: decision.t.line,
            yes: branch.yes[0].t.line, no: branch.no[0]?.t.line}};
}

export function compileRanks(parsed) {
    const main = supportedBody(parsed.main);
    if (main.at(-1)?.kind === 'end') main.pop();
    if (main.some(s => s.kind !== 'print' && !(s.kind === 'assign' && variable(s.variable) === '@%'))) return;
    const instructions = [], lines = [], traversals = new Map();
    let used = false;
    function emit(instruction, line, count = 1) {
        if (lines.length + count > target.steps * target.maxBatches) refuse();
        instructions.push(instruction);
        for (let i = 0; i < count; i++) lines.push(line);
    }

    function runTraversal(call) {
        if (call.args.length !== 1 || call.args[0].kind !== 'string' || !call.args[0].value) refuse();
        if (!traversals.has(call.name)) {
            const definition = parsed.parser.definitions.find(definition => definition.name === call.name);
            traversals.set(call.name, stringTraversal(definition));
        }
        const traversal = traversals.get(call.name);
        if (!traversal) refuse();
        const {alphabet, reverse, weights, comparison, yes, no, initialPrevious, initialTotal, lines} = traversal;
        const ranks = Array.from(call.args[0].value, c => alphabet.indexOf(c) + 1);
        if (reverse) ranks.reverse();
        // Bound every intermediate without evaluating any branch or sum of
        // signed updates from the BASIC program.
        if (ranks.includes(0) || Math.abs(ranks[0] - initialPrevious) > wideMax ||
                ranks.reduce((bound, rank) => bound + Math.abs(weights[rank]), Math.abs(initialTotal)) > wideMax) refuse();
        emit('A=' + initialTotal, lines.start);
        emit('B=' + initialPrevious, lines.start);
        for (const rank of ranks) {
            emit('C=' + rank, lines.lookup);
            emit('C=C-B', lines.branch);
            emit('B=' + weights[rank], lines.lookup);
            emit('IF C' + comparison + '0 THEN', lines.branch);
            emit('A=A' + yes + 'B', lines.yes);
            if (no !== null) {
                emit('ELSE', lines.branch);
                emit('A=A' + no + 'B', lines.no);
            }
            emit('ENDIF', lines.branch);
            emit('B=' + rank, lines.remember);
        }
        used = true;
    }

    try {
        for (const statement of formatFields(main, refuse)) {
            const {values, hold} = printItems(statement, refuse);
            const line = statement.t.line;
            if (!values.length && !hold) emit('PRINT', line);
            for (const [i, item] of values.entries()) {
                if (item.kind !== 'value') refuse();
                const end = hold || i + 1 < values.length ? ';' : '';
                const value = item.value;
                if (value.kind === 'string') {
                    if (/[^ -~]|"/.test(value.value)) refuse();
                    if (value.value || !end) emit('PRINT "' + value.value + '"' + end, line, value.value.length + (end ? 0 : 1));
                } else {
                    if (value.kind === 'call') runTraversal(value);
                    else {
                        const literal = integer(value);
                        if (literal === undefined) refuse();
                        emit('A=' + literal, line);
                    }
                    emit('PRINT ' + (item.field ? ',' : ';') + 'A' + end, line);
                }
            }
        }
    } catch (error) {
        if (error === unsupported) return;
        throw error;
    }
    if (used) return {program: 'WIDE:' + instructions.join(separator), wide: true, lines};
}
