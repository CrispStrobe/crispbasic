// SPDX-License-Identifier: BSD-3-Clause
// Lower fixed-size recurrence layouts. WIDE scratch cells hold every live
// term; the compiler resolves only literal inputs, loop addresses and fields.
import target from './target.json' with {type: 'json'};

const body = list => (list ?? []).filter(s => s.kind !== 'noop');
const intName = name => /^[a-z_]\w*%$/i.test(name ?? '');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const array = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 ? v.name : undefined;
const numeric = v => v?.kind === 'number' && /^\d+(?:\.\d+)?$/.test(v.value) ? Number(v.value) : NaN;
const literal = value => ({kind: 'number', value});
const variable = name => ({kind: 'variable', name, indices: null});
const cell = (name, index) => ({kind: 'variable', name, indices: [index]});
const ref = name => ({name, indices: []});
const assign = (variable, value) => ({kind: 'assign', op: '=', variable, value});
const binary = (op, left, right) => ({kind: 'binary', op, left, right});
const zero = literal(0), one = literal(1), two = literal(2);
const query = name => ({kind: 'array-query', variable: ref(name), axis: one});
const subtract = (left, right) => binary('-', left, right);
const part = value => ({kind: 'value', value});
const semicolon = {kind: 'semicolon'};
const printed = (...items) => ({kind: 'print', items});
const scratch = i => 'M' + String.fromCharCode(65 + i);
const widths = [4, 5, 6];
const valueLimit = 9999999;
const ascii = value => value?.kind === 'string' && /^[ -!#-~]*$/.test(value.value) ? value.value : undefined;

function same(v, shape) {
    if (shape?.kind === 'number') return numeric(v) === shape.value;
    if (Array.isArray(shape)) return Array.isArray(v) && shape.length === v.length && shape.every((s, i) => same(v[i], s));
    if (shape && typeof shape === 'object') return !!v && Object.keys(shape).every(k => same(v[k], shape[k]));
    return v === shape;
}
function forLoop(node, name, start, end) {
    return same(node, {kind: 'for', variable: variable(name), start, end, step: one});
}
function textLine(emit, line, text, hold = false) {
    if (!text.length && hold) return;
    const code = text.length ? 'PRINT "' + text + '"' : 'PRINT';
    emit(line, code + (hold ? ';' : ''), text.length + (hold ? 0 : 1));
}

function fibonacciRoutine(def) {
    if (def?.kind !== 'definition' || def.paren !== true || !def.name.startsWith('PROC') || def.params.length !== 1) return;
    const [arg] = def.params, vector = array(arg);
    if (!intName(vector) || !arg.array || arg.returnParameter) return;
    const [local, total, move, store, ...extra] = body(def.body);
    const counter = scalar(move?.variable), sum = scalar(total?.variable), index = variable(counter);
    if (extra.length || local?.kind !== 'local' || local.variables.length !== 2 || !intName(counter) || !intName(sum) ||
        new Set([vector, counter, sum]).size !== 3 || ![counter, sum].every(n => local.variables.some(v => scalar(v) === n))) return;
    const previous = cell(vector, subtract(index, one));
    return same(total, assign(variable(sum), {kind: 'array-reduce', name: 'SUM', variable: ref(vector)})) &&
        forLoop(move, counter, one, query(vector)) && same(body(move.body), [assign(previous, cell(vector, index))]) &&
        same(store, assign(previous, variable(sum))) ? def.name : undefined;
}

function fibonacci(main, definitions, emit) {
    if (main.length < 5 || definitions.length !== 1 || main.at(-1)?.kind !== 'end') return false;
    const routine = fibonacciRoutine(definitions[0]), format = main[0], width = numeric(format.value);
    if (!routine || !widths.includes(width) || !same(format, assign(variable('@%'), literal(width)))) return false;
    const dimensions = new Map();
    let sequences = 0, column = 0, rows = 0;
    for (let i = 1; i < main.length - 1; i++) {
        const s = main[i];
        if (s.kind === 'print') {
            const label = s.items.length ? ascii(s.items[0].value) : '';
            if (label === undefined || !same(s, printed(...(s.items.length ? [part({kind: 'string', value: label})] : []))) ||
                column + label.length > target.columns || ++rows > target.rows) return false;
            textLine(emit, s.t.line, label);
            column = 0;
            continue;
        }
        const [dim, load, loop] = main.slice(i, i + 3);
        if (dim.kind !== 'dim' || dim.variables.length !== 1 || load?.kind !== 'array-assign' || loop?.kind !== 'for') return false;
        const [vector] = dim.variables, name = vector.name;
        const values = load.values.map(numeric), count = numeric(loop.end), counter = scalar(loop.variable);
        const [display, step] = body(loop.body);
        if (!intName(name) || !intName(counter) || counter === name || dim.variables[0].indices?.length !== 1 ||
            !same(vector.indices[0], literal(values.length - 1)) || array(load.variable) !== name ||
            values.length < 2 || values.length > 16 || !values.every(n => Number.isInteger(n) && n >= 0) ||
            !Number.isInteger(count) || count < 1 || count > 32 || column + width * count > target.columns ||
            !forLoop(loop, counter, one, literal(count)) || !same(body(loop.body), [
                printed(part(cell(name, zero)), semicolon),
                {kind: 'procedure', name: routine, paren: true, args: [{kind: 'array-ref', ...ref(name)}]}
            ])) return false;
        if (dimensions.has(name) && dimensions.get(name) !== values.length) return false;
        dimensions.set(name, values.length);
        // After a shift the sum of absolute values can at most double.
        // Bound the runtime fields without calculating any recurrence terms.
        const bound = values.reduce((sum, n) => sum + n, 0) * 2 ** (count - 1);
        if (bound > valueLimit || bound >= 10 ** width) return false;
        for (const [j, value] of values.entries()) {
            emit(load.t.line, 'A=' + value);
            emit(load.t.line, scratch(j) + '=A');
        }
        for (let j = 0; j < count; j++) {
            const first = scratch(j % values.length);
            emit(display.t.line, 'A=' + first);
            emit(display.t.line, 'PRINT #' + width + 'A;');
            emit(step.t.line, 'A=0');
            for (let k = 0; k < values.length; k++) emit(step.t.line, 'A=A+' + scratch(k));
            // Store the new term in the oldest slot and advance the ring.
            emit(step.t.line, first + '=A');
        }
        column += width * count;
        sequences++;
        i += 2;
    }
    if (!sequences || rows + Number(column > 0) > target.rows) return false;
    emit(main.at(-1).t.line, 'END');
    return true;
}

function triangle(emit, {rows, width, indent, firstCompact, seed, initialLine, updateLine, printLine, endLine}) {
    const supremum = seed * 2 ** (rows - 1);
    if (supremum > valueLimit || supremum >= 10 ** width) return false;
    emit(initialLine, 'A=' + seed);
    emit(initialLine, 'MA=A');
    for (let row = 0; row < rows; row++) {
        for (let i = row; i > 0; i--) {
            // Descending writes leave both previous-row operands intact.
            emit(updateLine, 'A=' + scratch(i));
            emit(updateLine, 'A=A+' + scratch(i - 1));
            emit(updateLine, scratch(i) + '=A');
        }
        const spaces = indent(row);
        if (!(spaces >= 0 && spaces + width * (row + 1) <= target.columns)) return false;
        textLine(emit, printLine, ' '.repeat(spaces), true);
        for (let i = 0; i <= row; i++) {
            emit(printLine, 'A=' + scratch(i));
            emit(printLine, i === 0 && firstCompact ? 'PRINT ;A;' : 'PRINT #' + width + 'A;');
        }
        emit(printLine, 'PRINT');
    }
    if (endLine !== undefined) emit(endLine, 'END');
    return true;
}

function pascalRatio(main, definitions, emit) {
    const [count, pad, format, outer, end, ...rest] = main;
    if (definitions.length || rest.length || end && end.kind !== 'end') return false;
    const name = scalar(count?.variable), widthName = scalar(pad?.variable), rowName = scalar(outer?.variable);
    const rows = numeric(count?.value), width = numeric(pad?.value);
    if (![name, widthName, rowName].every(intName) || !Number.isInteger(rows) || rows < 1 || rows > 16 ||
        !widths.includes(width) || !same(count, assign(variable(name), literal(rows))) ||
        !same(pad, assign(variable(widthName), literal(width))) || !same(format, assign(variable('@%'), variable(widthName))) ||
        !forLoop(outer, rowName, one, variable(name))) return false;
    const [indent, seed, inner, newline, ...extra] = body(outer.body);
    const [display, update] = body(inner?.body);
    const row = variable(rowName), term = scalar(seed?.variable), index = scalar(inner?.variable);
    const numerator = binary('*', variable(term), subtract(row, variable(index)));
    const ratio = binary('/', numerator, variable(index));
    const padding = binary('/', binary('*', variable(widthName), subtract(variable(name), row)), two);
    if (extra.length || !intName(term) || !intName(index) || new Set([name, widthName, rowName, term, index]).size !== 5 ||
        !same(indent, printed({kind: 'spaces', args: [padding]}, semicolon)) || !same(seed, assign(variable(term), one)) ||
        !forLoop(inner, index, one, row) || !same(body(inner.body), [printed(part(variable(term)), semicolon),
            assign(variable(term), binary('+', ratio, literal(0.5)))]) || !same(newline, printed())) return false;
    // The verified ratio advances C(row - 1, index - 1). The equivalent
    // adjacent-row identity uses only addition in the font.
    return triangle(emit, {rows, width, seed: 1, indent: row => Math.trunc(width * (rows - 1 - row) / 2),
        initialLine: seed.t.line, updateLine: update.t.line, printLine: display.t.line, endLine: end?.t.line});
}

function pascalArray(main, definitions, emit) {
    const [count, dim, load, first, outer, end, ...rest] = main;
    if (definitions.length || rest.length || end && end.kind !== 'end') return false;
    const countName = scalar(count?.variable), rowName = scalar(outer?.variable), rows = numeric(count?.value);
    const next = array(load?.variable), previous = dim?.variables?.find(v => v.name !== next)?.name;
    if (![countName, rowName, next, previous].every(intName) || !Number.isInteger(rows) || rows < 1 || rows > 16 ||
        !same(count, assign(variable(countName), literal(rows))) || dim?.kind !== 'dim' || dim.variables.length !== 2 ||
        !dim.variables.every(v => same(v, cell(v.name, variable(countName)))) || !dim.variables.some(v => v.name === next) ||
        !same(load, {kind: 'array-assign', variable: ref(next), values: [zero]}) ||
        !forLoop(outer, rowName, zero, subtract(variable(countName), one))) return false;
    const seed = numeric(first?.value);
    if (!Number.isInteger(seed) || seed < 0 || !same(first, assign(cell(next, zero), literal(seed)))) return false;
    const [start, guard, newline, copy, ...extra] = body(outer.body);
    const [inner, ...others] = body(guard?.yes);
    const [update, display, ...additional] = body(inner?.body);
    const row = variable(rowName), column = scalar(inner?.variable), index = variable(column);
    const offset = start?.items?.[0]?.args?.[0], center = numeric(offset?.left), stride = numeric(offset?.right?.left);
    const field = display?.items?.[0]?.value, width = numeric(field?.args?.[1]), spaces = ascii(field?.args?.[0]?.left);
    const addition = binary('+', cell(previous, index), cell(previous, subtract(index, one)));
    if (extra.length || others.length || additional.length || !intName(column) ||
        new Set([countName, rowName, column, previous, next]).size !== 5 || !Number.isInteger(center) ||
        !Number.isInteger(stride) || !widths.includes(width) || spaces === undefined || !/^ *$/.test(spaces) ||
        spaces.length < width - 1 || !same(start, printed({kind: 'tab', args: [binary('-', literal(center),
            binary('*', literal(stride), row))]}, semicolon, part(cell(next, zero)), semicolon)) ||
        guard?.kind !== 'if' || guard.physicalEmptyThen || guard.sharedEndif || body(guard.no).length ||
        !same(guard.condition, binary('>', row, zero)) || !forLoop(inner, column, one, row) ||
        !same(update, assign(cell(next, index), addition)) || !same(display, printed(part({kind: 'builtin', name: 'RIGHT$',
            args: [binary('+', {kind: 'string', value: spaces}, {kind: 'builtin', name: 'STR$', hex: false,
                args: [cell(next, index)]}), literal(width)]}), semicolon)) || !same(newline, printed()) ||
        !same(copy, {kind: 'array-expression-assign', op: '=', variable: ref(previous), operations: [{op: '=', array: ref(next)}], values: []}))
        return false;
    return triangle(emit, {rows, width, seed, indent: row => center - stride * row, firstCompact: true,
        initialLine: first.t.line, updateLine: update.t.line, printLine: display.t.line, endLine: end?.t.line});
}

export function compileRecurrences(parsed, filename) {
    const main = body(parsed.main), definitions = parsed.parser.definitions;
    for (const lower of [fibonacci, pascalRatio, pascalArray]) {
        const instructions = [], lines = [];
        const emit = (line, code, count = 1) => {
            instructions.push(code);
            for (let i = 0; i < count; i++) lines.push(line);
        };
        if (lower(main, definitions, emit) && lines.length <= target.wideSteps)
            return {program: 'WIDE:' + instructions.join(target.separator), wide: true, lines};
    }
}
