// SPDX-License-Identifier: BSD-3-Clause
import {body, scalar, ascii, n, sourceLine, sequence, variable, num, str, binary, add, sub,
    cell, extent, builtin, assign, loop, branch, matches} from './patterns.mjs';
import {numberText} from './numeric-format.mjs';
import target from './target.json' with {type: 'json'};

const negative = value => ({kind: 'unary', op: '-', value});
const value = value => ({kind: 'value', value});
const semi = {kind: 'semicolon'};
const error = message => ({kind: 'error', code: num(100), value: str(message)});
const slot = index => 'M' + String.fromCharCode(65 + index);

// Check the tokenizer, stack discipline, operator order and trace format
// before replacing the interpreter loop with a sequence of WIDE instructions.
export function compileRPN({main, parser}) {
    const statements = body(main);
    if (!matches(statements[0], assign(variable('@%'), num(0x60b)))) return;
    if (!parser.definitions.length) return expressions(statements.slice(1));
    if (statements.length !== 6 || parser.definitions.length !== 2) return;
    const [, init, dim, reset, scan] = statements;
    const pushDef = parser.definitions.find(d => d.name.startsWith('PROC'));
    const popDef = parser.definitions.find(d => d.name.startsWith('FN'));
    if (!pushDef || !popDef || pushDef.params.length !== 1 || popDef.params.length || scan.kind !== 'for') return;
    const input = ascii(init.value), size = n(dim.variables?.[0]?.indices?.[0]);
    const [token, test] = body(scan.body);
    const trace = body(test?.yes);
    const names = [scalar(init.variable), dim.variables?.[0]?.name, scalar(reset.variable), scalar(scan.variable),
        scalar(token?.variable), scalar(trace[2]?.variable), scalar(pushDef.params[0])];
    if (!input || !(size >= 1) || names.some(name => !name) || new Set(names).size !== names.length) return;
    const [text, stack, sp, i, symbol, j, temp] = names.map(variable);
    if (![text, symbol].every(v => v.name.endsWith('$')) || ![sp, i, j].every(v => v.name.endsWith('%')) ||
        ![stack, temp].every(v => /^[a-z_]\w*$/i.test(v.name)) || pushDef.params[0].returnParameter) return;
    const push = arg => ({kind: 'procedure', name: pushDef.name, args: [arg]});
    const pop = {kind: 'call', name: popDef.name, paren: false, args: []};
    const zero = num(0), one = num(1), top = cell(stack.name, sp);
    if (!matches(pushDef.body, sequence(
        branch(binary('>', sp, extent(stack.name)), [error('Stack full')]),
        assign(top, temp), assign(sp, one, '+='))) ||
        !matches(popDef.body, sequence(branch(binary('=', sp, zero), [error('Stack empty')]),
            assign(sp, one, '-='), {kind: 'return', value: top}))) return;
    const part = pos => builtin('MID$', text, pos), code = pos => builtin('ASC', part(pos));
    const arm = (op, ...steps) => ({values: [str(op)], body: sequence(...steps)});
    const cases = {kind: 'case', value: symbol, otherwise: [], branches: [
        arm('+', push(add(pop, pop))), arm('-', push(add(negative(pop), pop))), arm('*', push(binary('*', pop, pop))),
        ...['/', '^'].map(op => arm(op, assign(temp, pop), push(binary(op, pop, temp)))),
        {values: Array.from('0123456789', str), body: sequence(push(builtin('VAL', part(i))),
            {kind: 'while', condition: binary('AND', binary('>=', code(i), num(48)), binary('<=', code(one), num(57))),
                body: sequence(assign(i, one, '+='))})},
    ]};
    if (!matches(statements.slice(1), [
        assign(text, str(input)), {kind: 'dim', variables: [cell(stack.name, num(size))]}, assign(sp, zero),
        loop(i, one, builtin('LEN', text), [
            assign(symbol, builtin('MID$', text, i, one)),
            branch(binary('<>', symbol, str(' ')), [
                {kind: 'print', items: [value(symbol), value(str(' :')), semi]}, cases,
                {...loop(j, sub(sp, one), zero, [{kind: 'print', items: [value(cell(stack.name, j)), semi]}]),
                    step: negative(one)},
                {kind: 'print', items: []},
            ]),
        ]), {kind: 'end'},
    ])) return;
    return stackProgram(input.trim().split(/ +/), size + 1, sourceLine(scan), true);
}

// A PRINT expression uses the same stack operations without the trace.
function expressions(rows) {
    if (!rows.length || rows.length > target.rows) return;
    const blocks = [], lines = [];
    for (const row of rows) {
        if (row.kind !== 'print' || row.items.length !== 1 || row.items[0].kind !== 'value') return;
        const tokens = [];
        function visit(node, depth) {
            if (depth > target.rows || tokens.length >= target.rows) return false;
            if (n(node) !== undefined) return tokens.push(String(n(node)));
            return node.kind === 'binary' && ['+', '-', '*', '/', '^'].includes(node.op) &&
                visit(node.left, depth + 1) && visit(node.right, depth + 1) && tokens.push(node.op);
        }
        if (!visit(row.items[0].value, 0)) return;
        const block = stackProgram(tokens, 12, sourceLine(row), false);
        if (!block) return;
        blocks.push(block.program.slice(5));
        lines.push(...block.lines);
    }
    const program = 'WIDE:' + blocks.join(target.separator);
    if (program.length <= 2200) return {program, lines, wide: true};
}

function stackProgram(tokens, capacity, line, trace) {
    if (tokens.length > target.rows || !tokens.every(s => /^(?:\d{1,6}|[+*/^-])$/.test(s))) return;
    const program = [], lines = [], stack = [];
    function emit(...instructions) {
        for (const step of instructions) {
            program.push(step);
            lines.push(line);
        }
    }
    function literal(text) {
        if (text) emit('PRINT "' + text + '";');
    }
    // C is the signed multiplier. The compiler bounds the counter and
    // selects its direction. Each iteration consumes one unit of C.
    function multiply(counter, factor) {
        const positive = factor >= 0;
        emit('B=A', 'A=0', 'FOR ' + counter + '=1 TO ' + Math.max(1, Math.abs(factor)),
            positive ? 'IF C>0 THEN' : 'IF C<0 THEN', positive ? 'A=A+B' : 'A=A-B',
            positive ? 'C=C-1' : 'C=C+1', 'ENDIF', 'NEXT ' + counter);
    }
    function power(index, base, exponent) {
        emit('A=' + slot(index));
        if (exponent === 1) return;
        emit('MP=A', 'FOR I=1 TO ' + (exponent - 1), 'A=' + slot(index), 'C=A', 'A=MP');
        multiply('J', base);
        emit('B=A', 'A=' + slot(index + 1), 'A=A-I', 'IF A>0 THEN', 'A=B', 'MP=A', 'ELSE', 'A=MP', 'ENDIF', 'NEXT I');
    }
    function timesTen(r) {
        emit('C=' + r, r + '=' + r + '+' + r, r + '=' + r + '+' + r, r + '=' + r + '+C', r + '=' + r + '+' + r);
    }
    // Emit long division. A retains the remainder, B collects decimal
    // digits, and the denominator stays in its original stack cell.
    function fraction(index, whole) {
        const lhs = slot(index), rhs = slot(index + 1);
        const ratio = stack[index] / stack[index + 1];
        const integer = whole ? stack[index - 1] : 0;
        const field = numberText(integer + ratio, 0x60b);
        const parts = /^(\d+)\.(0*)([1-9]\d*)$/.exec(field);
        if (!parts || field.length > 11 || Number(parts[1]) !== integer) return false;
        const places = parts[2].length + parts[3].length;
        if (places > 9 || parts[3].length > 6) return false;
        // Reject carries across the fixed prefix and binary rounding ties
        // where half-up long division would disagree with BASIC.
        const rounded = Math.floor((2 * stack[index] * 10 ** places + stack[index + 1]) / (2 * stack[index + 1]));
        if (String(rounded) !== parts[3]) return false;
        literal(' '.repeat(11 - field.length));
        if (whole) emit('A=' + slot(index - 1));
        else emit('A=0');
        emit('PRINT ;A;');
        literal('.' + parts[2]);
        emit('A=' + lhs, 'B=0');
        for (let k = 0; k < parts[2].length; k++) timesTen('A');
        emit('FOR I=1 TO ' + parts[3].length);
        timesTen('A');
        timesTen('B');
        emit('FOR J=1 TO 9', 'A=A-' + rhs, 'IF A>=0 THEN', 'B=B+1', 'ELSE', 'A=A+' + rhs, 'ENDIF',
            'NEXT J', 'NEXT I', 'A=A+A', 'A=A-' + rhs, 'IF A>=0 THEN', 'B=B+1', 'ENDIF', 'PRINT ;B;');
        return true;
    }
    for (const [pos, token] of tokens.entries()) {
        if (trace) literal(token[0] + ' :');
        if (/^\d/.test(token)) {
            if (stack.length >= Math.min(capacity, 12)) return;
            emit('A=' + Number(token), slot(stack.length) + '=A');
            stack.push(Number(token));
        } else {
            if (stack.length < 2) return;
            const index = stack.length - 2, a = stack[index], b = stack[index + 1];
            if (token === '/') {
                const remaining = tokens.slice(pos + 1);
                if (!(a > 0 && a < b) || remaining.length > 1 || remaining.length &&
                    (remaining[0] !== '+' || index !== 1 || stack[0] < 0)) return;
                if (trace || !remaining.length) {
                    if (!fraction(index, false)) return;
                    for (let k = index - 1; k >= 0; k--) integerField(k);
                    emit('PRINT');
                }
                if (remaining.length) {
                    if (trace) literal('+ :');
                    if (!fraction(index, true)) return;
                    emit('PRINT');
                }
                break;
            }
            let result;
            if (token === '+' || token === '-') {
                emit('A=' + slot(index), 'A=A' + token + slot(index + 1));
                result = token === '+' ? a + b : a - b;
            } else if (token === '*') {
                const right = Math.abs(b) <= Math.abs(a);
                const bound = Math.min(Math.abs(a), Math.abs(b));
                if (bound > 32) return;
                emit('A=' + slot(index + Number(right)), 'C=A', 'A=' + slot(index + Number(!right)));
                multiply('I', right ? b : a);
                result = a * b;
            } else {
                if (Math.abs(a) > 8 || b < 1 || b > 12) return;
                power(index, a, b);
                result = a ** b;
            }
            if (Math.abs(result) > 999999) return;
            emit(slot(index) + '=A');
            stack.splice(index, 2, result);
        }
        if (!trace && pos < tokens.length - 1) continue;
        for (let k = stack.length - 1; k >= 0; k--) integerField(k);
        emit('PRINT');
    }
    function integerField(k) {
        literal(' ');
        emit('A=' + slot(k), 'PRINT ,A;');
    }
    return {program: 'WIDE:' + program.join(target.separator), lines, wide: true};
}
