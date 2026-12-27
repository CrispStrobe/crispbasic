// SPDX-License-Identifier: BSD-3-Clause
// Lower scoped PRINT formats for procedures with boolean parameters. Use 0/1
// registers for the predicates and select BASIC's 0/-1 display in the font.
const scalar = node => node?.kind === 'variable' && !node.indices;
const num = (value, t) => ({kind: 'number', value: String(value), t});
const binary = (op, left, right, t) => ({kind: 'binary', op, left, right, t});
const knownBoolean = node => node?.kind === 'constant' ? {TRUE: 1, FALSE: 0}[node.value] : undefined;
const int = node => node?.kind === 'number' && /^\d+$/.test(node.value) ? Number(node.value) : undefined;
const held = s => s.items.at(-1)?.kind === 'semicolon';

function predicate(node, bindings) {
    const {t} = node;
    const n = knownBoolean(node);
    if (n !== undefined) return num(n, t);
    if (scalar(node)) return bindings.get(node.name);
    if (node.kind === 'unary' && node.op === 'NOT') {
        const value = predicate(node.value, bindings);
        return value && binary('-', num(1, t), value, t);
    }
    if (node.kind !== 'binary' || !['AND', 'OR', 'EOR'].includes(node.op)) return;
    const left = predicate(node.left, bindings), right = predicate(node.right, bindings);
    if (!left || !right) return;
    const product = binary('*', left, right, t);
    if (node.op === 'AND') return product;
    const sum = binary('+', left, right, t);
    return binary('-', sum, node.op === 'OR' ? product : binary('*', product, num(2, t), t), t);
}

export function booleanFields(main, definitions, columns) {
    const routines = new Map(definitions.filter(def => def.paren && def.name.startsWith('PROC')).map(def => [def.name, def]));
    const variables = new Map(), result = [];
    let column = 0, lowered = false;
    const print = (text, t, hold = true) => ({kind: 'print', t, items: [], printLayout: {
        hold, values: text ? [{kind: 'value', value: {kind: 'string', value: text, t}}] : []
    }});
    function position(stop, t) {
        if (column > stop) {
            result.push(print('', t, false));
            column = 0;
        }
        if (stop > column) result.push(print(' '.repeat(stop - column), t));
        column = stop;
    }
    function call(s, def) {
        if (!def || !def.params.length || def.params.length !== s.args.length ||
            !def.params.every(p => p.kind === 'variable' && !p.indices && !p.returnParameter && p.name.endsWith('%'))) return false;
        const body = def.body.filter(node => node.kind !== 'noop');
        const [local, format, ...output] = body;
        if (local?.kind !== 'local' || local.variables.length !== 1 || local.variables[0].name !== '@%' ||
            format?.kind !== 'assign' || format.op !== '=' || !scalar(format.variable) || format.variable.name !== '@%' ||
            !output.length || !output.every(node => node.kind === 'print')) return false;
        const width = int(format.value);
        if (!Number.isInteger(width) || width < 2 || width > 10) return false;
        const bindings = new Map();
        for (const [index, param] of def.params.entries()) {
            const n = knownBoolean(s.args[index]);
            if (n === undefined) return false;
            if (!variables.has(index)) variables.set(index, {kind: 'variable', name: Symbol('boolean'), t: s.t});
            const variable = {...variables.get(index), t: s.t};
            bindings.set(param.name, variable);
            result.push({kind: 'assign', variable, op: '=', value: num(n, s.t), t: s.t});
        }
        for (const entry of output) {
            let field = width;
            for (const item of entry.items) {
                const t = item.t ?? entry.t;
                if (item.kind === 'semicolon') field = 0;
                else if (item.kind === 'newline') {
                    result.push(print('', t, false));
                    column = 0;
                } else if (item.kind === 'comma') {
                    position(Math.ceil(column / width) * width, t);
                    field = width;
                } else if (item.kind === 'tab' && item.args.length === 1) {
                    const stop = int(item.args[0]);
                    if (stop === undefined || stop >= columns) return false;
                    position(stop, t);
                } else if (item.kind === 'value' && item.value.kind === 'string') {
                    const text = item.value.value;
                    if (!/^[ -~]*$/.test(text)) return false;
                    column += text.length;
                    if (text) result.push(print(text, t));
                } else if (item.kind === 'value' && field >= 2) {
                    const condition = predicate(item.value, bindings);
                    if (!condition) return false;
                    column += field;
                    result.push({kind: 'if', condition, t,
                        yes: [print('-1'.padStart(field), t)], no: [print('0'.padStart(field), t)]});
                } else return false;
                if (column >= columns) return false;
            }
            if (!held(entry)) {
                result.push(print('', entry.t, false));
                column = 0;
            }
        }
        return true;
    }
    for (const s of main) {
        if (s.kind === 'noop' || s.kind === 'end') result.push(s);
        else if (s.kind === 'procedure' && s.paren && call(s, routines.get(s.name))) lowered = true;
        else return;
        if (result.length > 512) return;
    }
    return lowered ? result : undefined;
}
