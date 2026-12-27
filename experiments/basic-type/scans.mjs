// SPDX-License-Identifier: BSD-3-Clause
// Compile index filters that compare prefix and suffix sums. A holds the
// difference, B is scratch, and C remembers whether a separator is due.
import target from './target.json' with {type: 'json'};

const reverse = {'=': '=', '<>': '<>', '>': '<', '<': '>', '>=': '<=', '<=': '>='};
const body = list => list.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const numeric = name => /^[a-z_]\w*%?$/i.test(name ?? '');
const array = v => v?.indices?.length === 0 && !v.struct ? v.name : undefined;
const builtin = (v, name) => v?.kind === 'builtin' && v.name === name && v.args.length === 1;
function literal(v) {
    if (v?.kind === 'unary' && v.op === '-') return -literal(v.value);
    return v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : NaN;
}

function filter(def) {
    if (!def?.name.startsWith('FN') || def.params.length !== 1 || def.params[0].returnParameter) return;
    const table = array(def.params[0]);
    const [locals, init, loop, result, ...rest] = body(def.body);
    if (!numeric(table) || rest.length || locals?.kind !== 'local' || init?.kind !== 'assign' || init.op !== '=' ||
        init.value.kind !== 'array-reduce' || init.value.name !== 'SUM' || array(init.value.variable) !== table ||
        loop?.kind !== 'for' || literal(loop.start) !== 0 || literal(loop.step) !== 1 ||
        loop.end.kind !== 'array-query' || array(loop.end.variable) !== table || literal(loop.end.axis) !== 1 ||
        result?.kind !== 'return' || !builtin(result.value, 'LEFT$')) return;

    const total = scalar(init.variable), index = scalar(loop.variable), text = scalar(result.value.args[0]);
    const [test, advance, ...extra] = body(loop.body);
    const prefix = scalar(advance?.variable);
    const names = [total, index, prefix, text];
    const cell = v => v?.kind === 'variable' && v.name === table && v.indices?.length === 1 &&
        scalar(v.indices[0]) === index;
    if (extra.length || !numeric(total) || !numeric(prefix) || !index?.endsWith('%') || !text?.endsWith('$') ||
        new Set([table, ...names]).size !== 5 || locals.variables.length !== 4 ||
        !names.every(name => locals.variables.some(v => scalar(v) === name)) ||
        advance.kind !== 'assign' || advance.op !== '+=' || !cell(advance.value)) return;
    if (test.kind !== 'inline-if' || test.clauses.length !== 1 || test.clauses[0].length !== 2) return;
    const [guard, append] = test.clauses[0];
    const cond = guard.condition, rhs = cond?.right, diff = rhs?.left;
    if (guard.kind !== 'inline-if-guard' || cond.kind !== 'binary' || !Object.hasOwn(reverse, cond.op) ||
        scalar(cond.left) !== prefix || rhs.kind !== 'binary' || rhs.op !== '-' || !cell(rhs.right) ||
        diff.kind !== 'binary' || diff.op !== '-' || scalar(diff.left) !== total || scalar(diff.right) !== prefix) return;
    const join = append.value;
    if (append.kind !== 'assign' || scalar(append.variable) !== text || append.op !== '+=' ||
        join.kind !== 'binary' || join.op !== '+' || !builtin(join.left, 'STR$') ||
        scalar(join.left.args[0]) !== index || join.right.kind !== 'string' || !/^[ -!#-~]$/.test(join.right.value)) return;
    return {op: reverse[cond.op], delimiter: join.right.value, table, line: test.t.line};
}

export function compileScan({main, parser}) {
    const [dim, load, print, end, ...rest] = body(main);
    if (dim?.kind !== 'dim' || dim.variables.length !== 1 || load?.kind !== 'array-assign' ||
        print?.kind !== 'print' || end?.kind !== 'end' || rest.length || parser.definitions.length !== 1) return;
    const [list] = dim.variables;
    const data = load.values.map(literal);
    if (!numeric(list.name) || list.indices?.length !== 1 || literal(list.indices[0]) !== data.length - 1 ||
        array(load.variable) !== list.name || !data.length || data.length > 40 ||
        !(data.reduce((sum, n) => sum + Math.abs(n), 0) <= target.wideMax)) return;
    const call = print.items.at(-1)?.value;
    const label = print.items.length === 2 ? print.items[0].value : {kind: 'string', value: ''};
    if (print.items.length > 2 || print.items.some(item => item.kind !== 'value') ||
        label.kind !== 'string' || /[^ -~]|"/.test(label.value) || label.value.length > target.columns ||
        call?.kind !== 'call' || call.args.length !== 1 || array(call.args[0]) !== list.name ||
        call.name !== parser.definitions[0].name) return;
    const scan = filter(parser.definitions[0]);
    if (!scan || scan.table.endsWith('%') !== list.name.endsWith('%')) return;

    const instructions = [], lines = [];
    function emit(line, ...ops) {
        instructions.push(...ops);
        for (const op of ops) {
            const count = op.startsWith('PRINT "') ? op.length - 9 : 1;
            for (let i = 0; i < count; i++) lines.push(line);
        }
    }
    if (label.value) emit(print.t.line, 'PRINT "' + label.value + '";');
    emit(load.t.line, 'A=0', 'C=0');
    for (const value of data) emit(load.t.line, 'B=' + value, 'A=A+B');
    // At the test A is suffix minus prefix, excluding the current value.
    // Split the two conditional prints so WIDE needs only one IF at a time.
    const guard = 'IF A' + scan.op + '0 THEN';
    for (const [i, value] of data.entries()) {
        emit(scan.line, 'B=' + value, 'A=A-B', 'B=0', guard, 'B=C', 'ENDIF',
            'IF B>0 THEN', 'PRINT "' + scan.delimiter + '";', 'ENDIF',
            guard, 'PRINT "' + i + '";', 'C=1', 'ENDIF', 'B=' + value, 'A=A-B');
    }
    emit(print.t.line, 'PRINT');
    return {wide: true, program: 'WIDE:' + instructions.join(target.separator), lines};
}
