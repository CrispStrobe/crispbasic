// SPDX-License-Identifier: BSD-3-Clause
// Lower a deliberately small numeric subset to the decimal font machine.
// The first-line REM directive keeps the .bas file runnable on native BASIC.
import {printItems} from './print.mjs';
import target from './target.json' with {type: 'json'};

export const isWide = source => /^\s*REM[ \t]+WIDE[ \t]*(?:\r?\n|$)/i.test(source);

export function compileWide(main, filename) {
    const names = new Map(), lines = [], instructions = [];
    let initialized = new Set();
    function refuse(node, message) {
        throw new Error(`${filename}:${node.t.line}:${node.t.column}: WIDE ${message}`);
    }
    function emit(text, line, count = 1) {
        for (let i = 0; i < count; i++) lines.push(line);
        instructions.push(text);
    }
    function variable(node, define = false) {
        if (node.indices || (typeof node.name !== 'symbol' && !/^[a-zA-Z_][a-zA-Z_0-9]*%?$/.test(node.name)))
            refuse(node, 'requires scalar numeric variables');
        if (!define && !initialized.has(node.name)) refuse(node, 'requires assignment before use');
        if (!names.has(node.name)) {
            const free = ['A', 'B', 'C'].find(r => ![...names.values()].includes(r));
            if (!free) refuse(node, 'has three data registers');
            names.set(node.name, free);
        }
        return names.get(node.name);
    }
    // Reserve hardware counters before allocating any data registers.
    function counters(body, depth = 0) {
        for (const s of body) {
            if (s.kind === 'for') {
                const r = 'IJ'[depth];
                const key = s.variable.name;
                if (!r || (names.has(key) ? names.get(key) !== r : [...names.values()].includes(r)))
                    refuse(s, 'requires one distinct counter per loop depth, up to two');
                names.set(key, r);
                counters(s.body, depth + 1);
            }
            if (s.kind === 'if') { counters(s.yes, depth); counters(s.no, depth); }
            if (s.kind === 'inline-if') for (const clause of s.clauses) counters(clause, depth);
        }
    }
    counters(main);
    function number(node) {
        if (node.kind !== 'number' || !/^\d+$/.test(node.value) || +node.value > target.wideMax)
            refuse(node, `requires integer magnitudes up to ${target.wideMax}`);
        return String(+node.value);
    }
    function spare(node, used) {
        const free = ['A', 'B', 'C'].find(r => !used.has(r) && ![...names.values()].includes(r));
        if (!free) refuse(node, 'needs another register for this expression');
        used.add(free);
        return free;
    }
    function operand(node, used) {
        if (node.kind === 'variable') return variable(node);
        const temp = spare(node, used);
        assign(temp, node, used);
        return temp;
    }
    function assign(dst, node, used) {
        const put = rhs => emit(dst + '=' + rhs, node.t.line);
        if (node.kind === 'number') return put(number(node));
        if (node.kind === 'variable') {
            const src = variable(node);
            if (src !== dst) put(src);
            return;
        }
        if (node.kind === 'unary' && node.op === '-' && node.value.kind === 'number')
            return put('-' + number(node.value));
        if (node.kind === 'sumTerms') {
            // Each term can reuse the previous term's scratch registers.
            put('0');
            for (const term of node.terms) put(dst + '+' + operand(term, new Set(used)));
            return;
        }
        if (node.kind === 'binary' && node.op === '*') {
            // A literal multiplier becomes a sequence of doubles and adds.
            const negative = node.right.kind === 'unary' && node.right.op === '-';
            const factor = +number(negative ? node.right.value : node.right);
            let base = operand(node.left, used);
            if (!factor) return put('0');
            if (base === dst && (negative || (factor & (factor - 1)))) {
                base = spare(node, used);
                emit(base + '=' + dst, node.t.line);
            }
            if (negative) {
                put('0');
                put(dst + '-' + base);
            } else if (base !== dst) put(base);
            for (const bit of factor.toString(2).slice(1)) {
                put(dst + '+' + dst);
                if (bit === '1') put(dst + (negative ? '-' : '+') + base);
            }
            return;
        }
        if (node.kind !== 'binary' || !['+', '-'].includes(node.op))
            refuse(node, 'supports signed literals, addition and subtraction');
        // A literal on the right cannot depend on the old destination.
        // Reuse it for the product and release the multiplier's scratch
        // before loading the addend (e.g. v = v * 3 + coefficient).
        if (node.left.kind === 'binary' && node.left.op === '*' &&
            (node.right.kind === 'number' || (node.right.kind === 'unary' && node.right.value.kind === 'number'))) {
            assign(dst, node.left, new Set(used));
            put(dst + node.op + operand(node.right, used));
            return;
        }
        // Evaluate both operands before modifying the destination.
        let left = operand(node.left, used);
        let right = node.right.kind === 'number' && +node.right.value === 1
            ? '1' : operand(node.right, used);
        if (left === right && node.op === '-') return put('0');
        if (right === dst && left !== dst) {
            if (node.op === '+') [left, right] = [right, left];
            else {
                right = spare(node, used);
                emit(right + '=' + dst, node.t.line);
            }
        }
        if (left !== dst) put(left);
        put(dst + node.op + right);
    }
    function branch(s, condition, yes, no, inside) {
        if (inside) refuse(s, 'supports one active IF');
        let op = '<>', value = condition;
        if (condition.kind === 'binary' && Object.hasOwn(target.comparisons, condition.op)) {
            op = condition.op;
            value = condition.right.kind === 'number' && condition.right.value === '0'
                ? condition.left : {...condition, op: '-'};
        }
        emit('IF ' + operand(value, new Set()) + op + '0 THEN', s.t.line);
        const before = new Set(initialized);
        statements(yes, true);
        const assigned = initialized;
        initialized = before;
        if (no.length) {
            emit('ELSE', s.t.line);
            statements(no, true);
        }
        for (const key of initialized) if (!assigned.has(key)) initialized.delete(key);
        emit('ENDIF', s.t.line);
    }
    function statements(body, inside = false) {
        for (const s of body) {
            const used = new Set();
            switch (s.kind) {
            case 'noop': break;
            case 'assign': {
                const dst = variable(s.variable, true);
                if ('IJ'.includes(dst) || s.op !== '=') refuse(s, 'requires = and a writable data register');
                assign(dst, s.value, used);
                initialized.add(s.variable.name);
                break;
            }
            case 'if':
                branch(s, s.condition, s.yes, s.no, inside);
                break;
            case 'inline-if': {
                const [[guard, ...yes], no = []] = s.clauses;
                if (no[0]?.kind === 'inline-if-guard') refuse(s, 'supports one active IF');
                branch(s, guard.condition, yes, no, inside);
                break;
            }
            case 'for': {
                const reg = variable(s.variable, true);
                const start = number(s.start);
                if ((start !== '1' && !(reg === 'I' && start === '0')) ||
                    s.step.kind !== 'number' || s.step.value !== '1') refuse(s, 'requires STEP 1 and a start of 1 or outer 0');
                const limit = number(s.end);
                if (+limit < +start || +limit >= target.wideMax) refuse(s.end, 'needs room for the final counter increment');
                initialized.add(s.variable.name);
                emit('FOR ' + reg + '=' + start + ' TO ' + limit, s.t.line);
                statements(s.body, inside);
                emit('NEXT ' + reg, s.nextLine);
                break;
            }
            case 'print': {
                const {values, hold} = printItems(s, refuse);
                if (!values.length && !hold) emit('PRINT', s.t.line);
                for (const [i, item] of values.entries()) {
                    if (item.kind !== 'value') refuse(s, 'requires semicolon-separated PRINT items');
                    const end = hold || i + 1 < values.length ? ';' : '';
                    if (item.value.kind === 'string') {
                        const text = item.value.value;
                        if (/[^ -~£]|"/.test(text)) refuse(item.value, 'requires printable ASCII or £ without embedded quotes');
                        if (text || !end) emit('PRINT "' + text + '"' + end, s.t.line, text.length + (end ? 0 : 1));
                    } else {
                        emit('PRINT ' + (item.field ? ',' : ';') + operand(item.value, new Set()) + end, s.t.line);
                    }
                }
                break;
            }
            case 'end': emit('END', s.t.line); break;
            default: refuse(s, `does not support ${s.kind}`);
            }
        }
    }
    statements(main);
    const program = instructions.length ? 'WIDE:' + instructions.join(target.separator) : '';
    return {program, filename, lines, wide: true, needsScreen: false};
}
