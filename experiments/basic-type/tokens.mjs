// SPDX-License-Identifier: BSD-3-Clause
import {formatFields, printItems} from './print.mjs';
import target from './target.json' with {type: 'json'};

const {separator, wideMax} = target;
const budget = target.steps * target.maxBatches;
const unsupported = Symbol('unsupported token emission');
const refuse = () => { throw unsupported; };
const real = body => body.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const numericName = name => /^[a-z_]\w*(?:%{1,2}|#)?$/i.test(name ?? '');
const printable = value => value?.kind === 'string' && !/[^ -~]|"/.test(value.value);

function integer(node) {
    if (node?.kind === 'unary' && node.op === '-') {
        const n = integer(node.value);
        return n === undefined ? undefined : -n;
    }
    if (node?.kind === 'number' && /^\d+$/.test(node.value) && Number(node.value) <= wideMax)
        return Number(node.value);
}

function update(statement, name, op) {
    if (statement.kind !== 'assign' || scalar(statement.variable) !== name) return;
    if (statement.op === op + '=') return statement.value;
    const value = statement.value;
    if (statement.op === '=' && value.kind === 'binary' && value.op === op && scalar(value.left) === name)
        return value.right;
}

function greedy(definition) {
    if (!definition || definition.params.length !== 1) return;
    const [parameter] = definition.params;
    const amount = scalar(parameter);
    const body = real(definition.body);
    const [local] = body, [loop, returned] = body.slice(-2);
    if (!numericName(amount) || parameter.returnParameter || parameter.struct || local?.kind !== 'local' ||
            loop?.kind !== 'for' || returned?.kind !== 'return') return;
    const index = scalar(loop.variable), output = scalar(returned.value);
    const [whileLoop, ...rest] = real(loop.body);
    if (!numericName(index) || !output?.endsWith('$') || rest.length || whileLoop?.kind !== 'while') return;
    const operations = real(whileLoop.body);
    if (operations.length !== 2) return;
    const append = operations.find(s => scalar(s.variable) === output);
    const subtract = operations.find(s => scalar(s.variable) === amount);
    if (!append || !subtract) return;
    const entry = v => v?.kind === 'variable' && v.indices?.length === 1 && scalar(v.indices[0]) === index ? v.name : undefined;
    const tokenTable = entry(update(append, output, '+'));
    const costTable = entry(update(subtract, amount, '-'));
    if (!tokenTable?.endsWith('$') || !numericName(costTable)) return;
    const names = [amount, index, output, tokenTable, costTable];
    const locals = new Map(local.variables.map(v => [v.name, v]));
    if (new Set(names).size !== names.length || locals.size !== local.variables.length || locals.has(amount) ||
            locals.get(index)?.indices !== null || locals.get(output)?.indices !== null ||
            locals.get(costTable)?.indices?.length !== 0 || locals.get(tokenTable)?.indices?.length !== 0) return;
    const {condition} = whileLoop;
    if (condition.kind !== 'binary' || !(condition.op === '>=' && scalar(condition.left) === amount && entry(condition.right) === costTable ||
            condition.op === '<=' && entry(condition.left) === costTable && scalar(condition.right) === amount)) return;

    const tables = new Map();
    let prefix = '';
    for (const s of body.slice(1, -2)) {
        if (s.kind === 'dim') {
            for (const v of s.variables) {
                const bound = integer(v.indices?.[0]);
                if (![costTable, tokenTable].includes(v.name) || v.indices?.length !== 1 ||
                        bound === undefined || bound < 0 || tables.has(v.name)) return;
                tables.set(v.name, {bound, values: null});
            }
        } else if (s.kind === 'array-assign') {
            const name = s.variable.name, table = tables.get(name);
            if (!table || table.values || s.variable.indices?.length !== 0 || s.values.length !== table.bound + 1) return;
            if (name === costTable) {
                table.values = s.values.map(integer);
                if (table.values.some(n => !(n > 0))) return;
            } else {
                if (!s.values.every(printable)) return;
                table.values = s.values.map(v => v.value);
            }
        } else if (s.kind === 'assign' && s.op === '=' && scalar(s.variable) === output && printable(s.value)) {
            prefix = s.value.value;
        } else return;
    }
    const costs = tables.get(costTable)?.values, tokens = tables.get(tokenTable)?.values;
    const start = integer(loop.start), end = integer(loop.end), step = integer(loop.step);
    if (!costs || !tokens || costs.length !== tokens.length || ![1, -1].includes(step) ||
            start === undefined || end === undefined || Math.min(start, end) < 0 ||
            Math.max(start, end) >= costs.length || (end - start) * step < 0) return;
    const entries = [];
    for (let i = start; i !== end + step; i += step) {
        if (entries.length && entries.at(-1).cost <= costs[i]) return;
        entries.push({cost: costs[i], token: tokens[i]});
    }
    return {entries, prefix, guardLine: whileLoop.t.line, appendLine: append.t.line, subtractLine: subtract.t.line};
}

export function compileTokens(parsed, _filename) {
    const main = real(parsed.main);
    if (main.at(-1)?.kind === 'end') main.pop();
    if (main.some(s => s.kind !== 'print' && !(s.kind === 'assign' && scalar(s.variable) === '@%'))) return;
    const instructions = [], lines = [], models = new Map();
    let upperSteps = 0, used = false;
    function spend(count) {
        upperSteps += count;
        if (upperSteps > budget) refuse();
    }
    function emit(instruction, line, count = 1) {
        spend(count);
        instructions.push(instruction);
        for (let i = 0; i < count; i++) lines.push(line);
    }
    function printText(text, end, line) {
        if (text || !end) emit('PRINT "' + text + '"' + end, line, text.length + (end ? 0 : 1));
    }
    function runTokens(call, line) {
        const input = call.args.length === 1 ? integer(call.args[0]) : undefined;
        if (input === undefined || input < 0) refuse();
        if (!models.has(call.name))
            models.set(call.name, greedy(parsed.parser.definitions.find(def => def.name === call.name)));
        const model = models.get(call.name);
        if (!model) refuse();
        emit('A=' + input, line);
        printText(model.prefix, ';', line);

        // Use an exclusive power-of-two bound and the preceding denomination
        // to limit retries. Every subtraction and token choice runs in GSUB.
        let upper = 1;
        while (upper <= input) upper *= 2;
        for (const {cost, token} of model.entries) {
            const attempts = Math.max(1, Math.floor((upper - 1) / cost));
            if (attempts >= wideMax) refuse();
            emit('B=' + cost, model.guardLine);
            if (attempts > 1) emit('FOR I=1 TO ' + attempts, model.guardLine);
            const before = upperSteps;
            emit('C=A', model.guardLine);
            emit('C=C-B', model.guardLine);
            emit('IF C>=0 THEN', model.guardLine);
            emit('A=C', model.subtractLine);
            printText(token, ';', model.appendLine);
            emit('ENDIF', model.guardLine);
            if (attempts > 1) {
                emit('NEXT I', model.guardLine);
                spend((attempts - 1) * (upperSteps - before));
            }
            upper = Math.min(upper, cost);
        }
        used = true;
    }
    try {
        // A greedy call returns text. Mark it as such for PRINT field and
        // column tracking without attempting to infer its rendered length.
        const tagged = main.map(s => s.kind !== 'print' ? s : {...s, items: s.items.map(item =>
            item.value?.kind !== 'call' ? item : {...item, value: {...item.value, kind: 'runtime-string'}})});
        for (const s of formatFields(tagged, refuse)) {
            const {values, hold} = printItems(s, refuse), line = s.t.line;
            if (!values.length && !hold) emit('PRINT', line);
            for (const [i, item] of values.entries()) {
                if (item.kind !== 'value') refuse();
                const end = hold || i + 1 < values.length ? ';' : '';
                const value = item.value;
                if (value.kind === 'runtime-string' && value.args) {
                    runTokens(value, line);
                    if (!end) emit('PRINT', line);
                } else if (printable(value)) printText(value.value, end, line);
                else {
                    const n = integer(value);
                    if (n === undefined) refuse();
                    emit('A=' + n, line);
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
