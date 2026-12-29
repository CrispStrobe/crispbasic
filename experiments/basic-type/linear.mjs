// SPDX-License-Identifier: BSD-3-Clause
import {formatFields, printItems} from './print.mjs';
import {matches, variable, num, binary, add, sub, assign, loop, branch, sequence} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const limit = 9999999;
const unsupported = Symbol('unsupported linear lowering');
const check = condition => { if (!condition) throw unsupported; };
const refuse = () => check(false);
const real = body => body.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const ref = v => ['variable', 'array-ref'].includes(v?.kind) && v.indices?.length === 0 ? v.name : undefined;
const numeric = name => /^[a-z_]\w*%?$/i.test(name ?? '');
const cellName = index => 'M' + String.fromCharCode(65 + index);
const literal = (value, t) => ({kind: 'number', value: String(value), t});

function integer(node) {
    if (node?.kind === 'unary' && node.op === '-') {
        const n = integer(node.value);
        return n === undefined ? undefined : -n;
    }
    if (node?.kind === 'number' && /^-?\d+$/.test(node.value) && Math.abs(Number(node.value)) <= limit) return Number(node.value);
}
function axis(node, array, which) {
    return node?.kind === 'array-query' && ref(node.variable) === array && integer(node.axis) === which;
}
function indexed(node, name, ...positions) {
    return node?.kind === 'variable' && node.name === name && node.indices?.length === positions.length &&
        positions.every((pos, i) => typeof pos === 'number' ? integer(node.indices[i]) === pos : scalar(node.indices[i]) === pos);
}
function product(s, dest, left, right) {
    return s?.kind === 'array-expression-assign' && s.op === '=' && ref(s.variable) === dest &&
        s.values.length === 0 && s.operations.length === 1 && s.operations[0].op === '.' &&
        ref(s.operations[0].left) === left && ref(s.operations[0].right) === right;
}

function writer() {
    const instructions = [], lines = [];
    function emit(text, line, count = 1) {
        check(lines.length + count <= target.wideSteps);
        instructions.push(text);
        for (let i = 0; i < count; i++) lines.push(line);
    }
    function sum(terms, line) {
        emit('A=0', line);
        for (const {slot, factor} of terms) {
            check(Math.abs(factor) <= target.wideSteps);
            for (let i = 0; i < Math.abs(factor); i++) emit('A=A' + (factor < 0 ? '-' : '+') + slot, line);
        }
    }
    function print(s, load) {
        const {values, hold} = printItems(s, refuse), line = s.t.line;
        if (!values.length && !hold) emit('PRINT', line);
        for (const [i, item] of values.entries()) {
            const end = hold || i + 1 < values.length ? ';' : '';
            check(item.kind === 'value');
            if (item.value.kind === 'string') {
                const text = item.value.value;
                check(!/[^ -~]|"/.test(text));
                if (text || !end) emit('PRINT "' + text + '"' + end, line, text.length + (end ? 0 : 1));
            } else {
                load(item.value, line);
                emit('PRINT ' + (item.field ? ',' : ';') + 'A' + end, line);
            }
        }
    }
    return {emit, sum, print, result: () => ({program: 'WIDE:' + instructions.join(target.separator), wide: true, lines})};
}

function matrixPowers(parsed) {
    const [dim, initial, powers, end, ...extra] = real(parsed.main);
    check(!extra.length && end?.kind === 'end' && dim?.kind === 'dim' && dim.variables.length === 2 &&
        initial?.kind === 'array-assign' && powers?.kind === 'for' && integer(powers.step) === 1);
    const src = ref(initial.variable), dst = dim.variables.find(v => v.name !== src)?.name;
    const width = integer(dim.variables.find(v => v.name === src)?.indices?.[0]) + 1;
    check(numeric(src) && numeric(dst) && (width === 2 || width === 3) && dim.variables.every(v =>
        v.indices?.length === 2 && v.indices.every(n => integer(n) === width - 1)));
    const coefficients = initial.values.map(integer);
    check(coefficients.length === width ** 2 && !coefficients.includes(undefined));
    const first = integer(powers.start), last = integer(powers.end), power = scalar(powers.variable);
    check(power && first >= 0 && last >= first && last < target.rows);
    const [invoke, ...display] = real(powers.body);
    check(invoke?.kind === 'procedure' && invoke.args.length === 3 && ref(invoke.args[0]) === src &&
        ref(invoke.args[1]) === dst && scalar(invoke.args[2]) === power);
    const def = parsed.parser.definitions.find(d => d.name === invoke.name);
    check(def?.params.length === 3 && def.params.every(p => !p.returnParameter));
    const [input, output, exponent] = [ref(def.params[0]), ref(def.params[1]), scalar(def.params[2])];
    const [local, clear, identity, condition, ...rest] = real(def.body);
    const index = scalar(identity?.variable);
    check(!rest.length && numeric(input) && numeric(output) && numeric(exponent) && index &&
        new Set([input, output, exponent, index]).size === 4 && local?.kind === 'local' &&
        local.variables.length === 1 && scalar(local.variables[0]) === index && clear?.kind === 'array-assign' &&
        ref(clear.variable) === output && clear.values.length === 1 && integer(clear.values[0]) === 0);
    check(identity.kind === 'for' && integer(identity.start) === 0 && integer(identity.step) === 1 && axis(identity.end, output, 1));
    const [diag, ...other] = real(identity.body);
    check(!other.length && diag?.kind === 'assign' && diag.op === '=' && indexed(diag.variable, output, index, index) && integer(diag.value) === 1);
    check(condition?.kind === 'if' && scalar(condition.condition) === exponent && !real(condition.no).length);
    const [repeat, ...more] = real(condition.yes);
    check(!more.length && repeat?.kind === 'for' && scalar(repeat.variable) === index && integer(repeat.start) === 1 &&
        integer(repeat.step) === 1 && scalar(repeat.end) === exponent);
    const [multiply, ...unexpected] = real(repeat.body);
    check(!unexpected.length && product(multiply, output, output, input));

    const norm = Math.max(...Array.from({length: width}, (_, col) => coefficients
        .filter((_, i) => i % width === col).reduce((sum, n) => sum + Math.abs(n), 0)));
    check(Math.max(1, norm) ** last <= limit);
    const out = writer(), plan = [];
    const line = clear.t.line, multiplyLine = multiply.t.line;
    for (let i = 0; i < width ** 2; i++) {
        out.emit('A=' + (Math.floor(i / width) === i % width ? 1 : 0), line);
        out.emit(cellName(i) + '=A', line);
    }
    function displayRows(body, variables) {
        for (const s of body) {
            if (s.kind === 'for') {
                const name = scalar(s.variable);
                const bound = axis(s.end, dst, 1) || axis(s.end, dst, 2) ? width - 1 : integer(s.end);
                check(name && !variables.has(name) && integer(s.start) === 0 && integer(s.step) === 1 && bound >= 0 && bound < width);
                for (let i = 0; i <= bound; i++) displayRows(real(s.body), new Map([...variables, [name, i]]));
            } else {
                check(s.kind === 'print' && plan.length < target.wideSteps);
                const items = s.items.map(item => {
                    const v = item.value;
                    if (item.kind !== 'value') return item;
                    if (variables.has(scalar(v))) return {...item, value: literal(variables.get(scalar(v)), v.t)};
                    if (v.kind !== 'variable') return item;
                    check(v.name === dst && v.indices?.length === 2);
                    const indices = v.indices.map(n => variables.get(scalar(n)) ?? integer(n));
                    check(indices.every(n => n >= 0 && n < width));
                    return {...item, value: {...v, slot: cellName(indices[0] * width + indices[1])}};
                });
                plan.push({...s, items});
            }
        }
    }
    check(display.length);
    for (let i = 0; i <= last; i++) {
        if (i) plan.push({kind: 'matrix-step'});
        if (i >= first) displayRows(display, new Map([[power, i]]));
    }
    for (const s of formatFields(plan, refuse)) {
        if (s.kind === 'matrix-step') {
            for (let row = 0; row < width; row++) {
                for (let col = 0; col < width; col++) {
                    out.sum(Array.from({length: width}, (_, k) => ({slot: cellName(row * width + k), factor: coefficients[k * width + col]})), multiplyLine);
                    out.emit(cellName(width ** 2 + col) + '=A', multiplyLine);
                }
                for (let col = 0; col < width; col++) {
                    out.emit('A=' + cellName(width ** 2 + col), multiplyLine);
                    out.emit(cellName(row * width + col) + '=A', multiplyLine);
                }
            }
        } else out.print(s, (v, line) => {
            const value = v.slot ?? integer(v);
            check(value !== undefined);
            out.emit('A=' + value, line);
        });
    }
    return out.result();
}

function vectorProducts(parsed) {
    const out = writer(), occupied = new Set(), definitions = new Map(parsed.parser.definitions.map(d => [d.name, d]));
    let active = 0, used = false;
    const allocate = count => Array.from({length: count}, () => {
        const index = Array.from({length: 16}, (_, i) => i).find(i => !occupied.has(i));
        check(index !== undefined);
        occupied.add(index);
        return index;
    });
    function lookup(v, scope) {
        const table = scope.get(v?.name), indices = v?.indices?.map(integer);
        check(table && indices?.length === table.shape.length && indices.every((n, i) => n >= 0 && n < table.shape[i]));
        const index = indices.reduce((offset, n, i) => offset * table.shape[i] + n, 0);
        return {table, index, slot: cellName(table.slots[index]), bound: table.bounds[index]};
    }
    function call(s, scope, returns) {
        const definition = definitions.get(s.name);
        check(definition?.params.length === s.args.length && active < 5);
        const nested = new Map();
        for (const [i, parameter] of definition.params.entries()) {
            const name = ref(parameter), table = scope.get(ref(s.args[i]));
            check(numeric(name) && table && !parameter.returnParameter && !nested.has(name));
            nested.set(name, table);
        }
        active++;
        block(real(definition.body), nested, returns);
        active--;
    }
    function load(v, scope, line) {
        const n = integer(v);
        if (n !== undefined) out.emit('A=' + n, line);
        else if (v.kind === 'call') call(v, scope, true);
        else out.emit('A=' + lookup(v, scope).slot, line);
    }
    function term(a, b, scope, sign) {
        const left = lookup(a, scope), right = lookup(b, scope);
        const coefficient = right.table.literals?.[right.index];
        if (coefficient !== undefined) return {...left, factor: sign * coefficient};
        const alternate = left.table.literals?.[left.index];
        check(alternate !== undefined);
        return {...right, factor: sign * alternate};
    }
    function terms(expr, scope, sign = 1) {
        check(expr);
        if (expr.kind === 'binary' && ['+', '-'].includes(expr.op)) return [
            ...terms(expr.left, scope, sign), ...terms(expr.right, scope, expr.op === '-' ? -sign : sign)
        ];
        check(expr.kind === 'binary' && expr.op === '*');
        return [term(expr.left, expr.right, scope, sign)];
    }
    function write(s, table, scope, line) {
        check(s.op === '=' && s.operations.length);
        let rows;
        const [operation, ...more] = s.operations;
        if (operation.op === '.') {
            const left = scope.get(ref(operation.left)), right = scope.get(ref(operation.right));
            check(!more.length && !s.values.length && table.shape.length === 2 && table.slots.length === 1 && left?.shape.length === 1 &&
                right?.shape.length === 1 && left.slots.length === right.slots.length);
            rows = [left.slots.map((_, i) => term({...operation.left, indices: [literal(i)]},
                {...operation.right, indices: [literal(i)]}, scope, 1))];
        } else {
            check(operation.op === '=' && table.shape.length === 1 && s.values.length + 1 === table.slots.length &&
                more.every(op => ['+', '-', '*'].includes(op.op) && op.value));
            const first = more.reduce((left, op) => ({kind: 'binary', op: op.op, left, right: op.value}), operation.value);
            rows = [first, ...s.values].map(expr => terms(expr, scope));
        }
        // RHS operands in an array assignment read the original contents,
        // even when a caller passes the destination as an input argument.
        const staged = rows.some(row => row.some(t => t.table === table));
        const slots = staged ? allocate(rows.length) : table.slots;
        const bounds = rows.map(row => row.reduce((total, t) => total + Math.abs(t.factor) * t.bound, 0));
        check(bounds.every(n => n <= limit));
        for (const [i, row] of rows.entries()) {
            out.sum(row, line);
            out.emit(cellName(slots[i]) + '=A', line);
        }
        if (staged) for (const [i, slot] of slots.entries()) {
            out.emit('A=' + cellName(slot), line);
            out.emit(cellName(table.slots[i]) + '=A', line);
            occupied.delete(slot);
        }
        table.bounds = bounds;
        table.literals = null;
        used = true;
    }
    function block(body, scope, returns = false) {
        const locals = new Set(), allocated = [];
        let returned = false;
        for (const [index, s] of body.entries()) {
            const line = s.t.line;
            if (s.kind === 'local') {
                check(active && s.variables.every(v => ref(v) && !locals.has(ref(v)) && !scope.has(ref(v))));
                s.variables.forEach(v => locals.add(ref(v)));
            } else if (s.kind === 'dim') {
                for (const v of s.variables) {
                    const shape = v.indices?.map(x => integer(x) + 1), size = shape?.reduce((a, b) => a * b, 1);
                    check(numeric(v.name) && !scope.has(v.name) && (!active || locals.has(v.name)) &&
                        (shape?.length === 1 || shape?.length === 2 && size === 1) && shape.every(n => n > 0) && size <= 16);
                    const slots = allocate(size), literals = Array(size).fill(0);
                    allocated.push(...slots);
                    scope.set(v.name, {shape, slots, literals, bounds: literals.slice()});
                    out.emit('A=0', line);
                    for (const slot of slots) out.emit(cellName(slot) + '=A', line);
                }
            } else if (s.kind === 'array-assign') {
                const table = scope.get(ref(s.variable)), values = s.values.map(integer);
                check(table && values.length === table.slots.length && !values.includes(undefined));
                table.literals = values;
                table.bounds = values.map(Math.abs);
                for (const [i, value] of values.entries()) {
                    out.emit('A=' + value, line);
                    out.emit(cellName(table.slots[i]) + '=A', line);
                }
            } else if (s.kind === 'array-expression-assign') {
                const table = scope.get(ref(s.variable));
                check(table);
                write(s, table, scope, line);
            } else if (s.kind === 'procedure') call(s, scope, false);
            else if (s.kind === 'print' && !active) out.print(s, (v, line) => load(v, scope, line));
            else if (s.kind === 'return' && returns && index === body.length - 1 && s.value) {
                load(s.value, scope, line);
                returned = true;
            } else refuse();
        }
        check(!returns || returned);
        allocated.forEach(slot => occupied.delete(slot));
    }
    const main = real(parsed.main);
    if (main.at(-1)?.kind === 'end') main.pop();
    block(formatFields(main, refuse), new Map());
    check(used);
    return out.result();
}

// A fixed integer coefficient matrix determines a sequence of row operations.
// Keep each column, including every right-hand side, in live WIDE cells.
function rowReduction(parsed) {
    const [dim, initial, call, display, end, ...extra] = real(parsed.main);
    check(!extra.length && end?.kind === 'end' && call?.kind === 'procedure' && display?.kind === 'for'
        && parsed.parser.definitions.length === 1 && initial?.kind === 'array-assign');
    const matrix = ref(initial.variable), shape = dim?.variables?.[0]?.indices;
    const rows = integer(shape?.[0]) + 1, cols = integer(shape?.[1]) + 1;
    const row = scalar(display.variable), col = scalar(real(display.body)[0]?.variable);
    check(numeric(matrix) && !matrix.endsWith('%') && rows >= 2 && cols >= rows && rows * cols <= 16
        && initial.values.length === rows * cols && numeric(row) && numeric(col) && row !== col);
    const whole = name => ({kind: 'variable', name, indices: []});
    const at = (name, ...indices) => ({kind: 'variable', name, indices});
    const zero = num(0), one = num(1), r = variable(row), c = variable(col);
    check(matches(dim, {kind: 'dim', variables: [at(matrix, num(rows - 1), num(cols - 1))]})
        && matches(call.args, [{kind: 'array-ref', name: matrix, indices: []}])
        && matches(display, loop(r, zero, num(rows - 1), [
            loop(c, zero, num(cols - 1), [{kind: 'print', items: [
                {kind: 'value', value: at(matrix, r, c)}, {kind: 'semicolon'}]}]),
            {kind: 'print', items: []},
        ])));
    const [def] = parsed.parser.definitions, m = ref(def.params[0]);
    const body = real(def.body), names = body[0]?.variables?.map(scalar) ?? [];
    check(def.name === call.name && def.params.length === 1 && !def.params[0].returnParameter
        && numeric(m) && !m.endsWith('%') && names.length === 7 && names.every(numeric)
        && !names[6].endsWith('%') && new Set([...names, m]).size === 8);
    const [lead, height, width, i, j, pivot, value] = names.map(variable);
    const cell = (x, y) => at(m, x, y);
    const size = axis => add({kind: 'array-query', variable: whole(m), axis: num(axis)}, one);
    const across = statement => loop(j, zero, sub(width, one), [statement]);
    const stop = {kind: 'exit', loop: 'for', variable: null};
    const equal = (a, b) => binary('=', a, b), different = (a, b) => binary('<>', a, b);
    check(matches(body, [
        {kind: 'local', variables: names.map(variable)}, assign(height, size(1)), assign(width, size(2)),
        loop(pivot, zero, sub(height, one), [
            branch(binary('>=', lead, width), [stop]), assign(i, pivot),
            {kind: 'while', condition: equal(cell(i, lead), zero), body: sequence(
                assign(i, one, '+='), branch(equal(i, height), [
                    assign(i, pivot), assign(lead, one, '+='), branch(equal(lead, width), [stop]),
                ]))},
            across({kind: 'swap', left: cell(i, j), right: cell(pivot, j)}),
            assign(value, cell(pivot, lead)),
            branch(different(value, zero), [across(assign(cell(pivot, j), value, '/='))]),
            loop(i, zero, sub(height, one), [branch(different(i, pivot), [
                assign(value, cell(i, lead)), across(assign(cell(i, j), binary('*', cell(pivot, j), value), '-=')),
            ])]),
            assign(lead, one, '+='),
        ]),
    ]));

    const out = writer(), line = call.t.line;
    const cells = initial.values.map((node, id) => {
        const value = integer(node), slot = cellName(id);
        check(value !== undefined && !Object.is(value, -0));
        out.emit('A=' + value, initial.t.line);
        out.emit(slot + '=A', initial.t.line);
        return {slot, value};
    });
    const table = Array.from({length: rows}, (_, k) => cells.slice(k * cols, (k + 1) * cols));
    for (let k = 0; k < rows; k++) {
        const next = table.findIndex((a, index) => index >= k && a[k].value !== 0);
        check(next >= 0);
        [table[k], table[next]] = [table[next], table[k]];
        const divisor = table[k][k].value;
        check(Math.abs(divisor) === 1);
        if (divisor < 0) for (const x of table[k]) {
            out.emit('A=0', line);
            out.emit('A=A-' + x.slot, line);
            out.emit(x.slot + '=A', line);
            x.value = -x.value;
        }
        for (const other of table) {
            if (other === table[k]) continue;
            const factor = other[k].value;
            for (const [j, x] of other.entries()) {
                const y = table[k][j];
                // Track bounds and IEEE signed zero for BASIC's numeric fields.
                x.value -= factor * y.value;
                check(Math.abs(x.value) <= limit);
                if (!factor) continue;
                out.emit('A=' + x.slot, line);
                check(Math.abs(factor) <= target.wideSteps);
                for (let n = 0; n < Math.abs(factor); n++)
                    out.emit((factor < 0 ? 'A=A+' : 'A=A-') + y.slot, line);
                out.emit(x.slot + '=A', line);
            }
        }
    }
    for (const values of table) {
        for (const x of values) {
            out.emit('A=' + x.slot, display.t.line);
            // WIDE integers have no signed zero. Guard the minus sign so
            // editing an exported operand can still display a nonzero result.
            if (Object.is(x.value, -0)) {
                out.emit('IF A=0 THEN', display.t.line);
                out.emit('PRINT "        -";', display.t.line, 9);
                out.emit('PRINT ;A;', display.t.line);
                out.emit('ELSE', display.t.line);
                out.emit('PRINT ,A;', display.t.line);
                out.emit('ENDIF', display.t.line);
            } else out.emit('PRINT ,A;', display.t.line);
        }
        out.emit('PRINT', display.t.line);
    }
    return out.result();
}

export function compileLinear(parsed, _filename) {
    for (const lower of [matrixPowers, rowReduction, vectorProducts]) {
        try { return lower(parsed); }
        catch (error) { if (error !== unsupported) throw error; }
    }
}
