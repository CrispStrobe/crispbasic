// SPDX-License-Identifier: BSD-3-Clause
// Compile bounded set expressions to postfix gates in the font. Each
// membership test receives the original byte and the requested bit index.
const op = i => String.fromCodePoint(0xf0200 + i);
const gates = {AND: op(100), OR: op(101), EOR: op(102), NOT: op(103)};
const clean = list => list.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && v.indices == null ? v.name : undefined;
const int = v => v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : NaN;
const unsupported = Symbol('unsupported set expression');
function requireForm(ok) {
    if (!ok) throw unsupported;
}

function printer(def) {
    if (!def?.name.startsWith('FN') || def.params.length !== 2) return;
    const [table, parameter] = def.params;
    const mask = scalar(parameter);
    if (!table.array || !table.name.endsWith('$') || !mask?.endsWith('%') ||
        def.params.some(p => p.returnParameter)) return;
    const [local, loop, result, ...more] = clean(def.body);
    if (more.length || local?.kind !== 'local' || local.variables.length !== 2 ||
        loop?.kind !== 'for' || result?.kind !== 'return' || int(loop.start) !== 0 ||
        int(loop.step) !== 1 || !(int(loop.end) < 32)) return;
    const [test, ...extra] = clean(loop.body);
    if (extra.length || test?.kind !== 'inline-if' || test.clauses.length !== 1 ||
        test.clauses[0].length !== 2) return;
    const [guard, append] = test.clauses[0];
    const index = scalar(loop.variable), text = scalar(append.variable);
    const names = local.variables.map(scalar);
    if (!index?.endsWith('%') || !text?.endsWith('$') || !names.includes(index) || !names.includes(text) ||
        index === mask || text === table.name || append.kind !== 'assign' || append.op !== '+=') return;
    const cond = guard.condition, shift = cond?.right;
    if (guard.kind !== 'inline-if-guard' || cond?.op !== 'AND' || scalar(cond.left) !== mask ||
        shift?.op !== '<<' || int(shift.left) !== 1 || scalar(shift.right) !== index) return;
    const join = append.value, cell = join.left, sep = join.right;
    if (join.op !== '+' || cell.kind !== 'variable' || cell.name !== table.name ||
        cell.indices?.length !== 1 || scalar(cell.indices[0]) !== index ||
        sep.kind !== 'string' || /[^ -~]/.test(sep.value)) return;
    let value = result.value;
    for (let i = 0; i < sep.value.length; i++) {
        if (value.kind !== 'builtin' || value.name !== 'LEFT$' || value.args.length !== 1) return;
        value = value.args[0];
    }
    if (scalar(value) !== text) return;
    return {separator: sep.value, count: int(loop.end) + 1};
}

// Track an upper bound on the number of significant bits, not their values.
// A complemented byte is safe in a list call only after masking it down.
function expression(v, env, depth = 0) {
    requireForm(depth <= 16);
    const literal = int(v);
    if (literal <= 255) return {width: 32 - Math.clz32(literal), size: 2, depth: 0,
        bit: i => op(256 + literal) + op(108 + i)};
    if (env.has(scalar(v))) return env.get(scalar(v));
    if (v.kind === 'unary' && v.op === 'NOT') {
        const a = expression(v.value, env, depth + 1);
        return {width: 32, size: a.size + 1, depth: a.depth + 1, bit: i => a.bit(i) + gates.NOT};
    }
    requireForm(v.kind === 'binary' && ['AND', 'OR', 'EOR'].includes(v.op));
    const a = expression(v.left, env, depth + 1), b = expression(v.right, env, depth + 1);
    const width = (v.op === 'AND' ? Math.min : Math.max)(a.width, b.width);
    return {width, size: a.size + b.size + 1, depth: 1 + Math.max(a.depth, b.depth),
        bit: i => a.bit(i) + b.bit(i) + gates[v.op]};
}

function mask(v, env) {
    const m = expression(v, env);
    requireForm(m.width <= 8 && m.size <= 128 && m.depth <= 20);
    return m;
}

function predicate(v, env) {
    // Equality is a zero test on the XOR of all significant positions.
    const compare = v.kind === 'binary' && ['=', '<>'].includes(v.op);
    const m = mask(compare ? {...v, op: 'EOR'} : v, env);
    let code = m.bit(0);
    for (let i = 1; i < Math.max(1, m.width); i++) code += m.bit(i) + gates.OR;
    return compare && v.op === '=' ? code + gates.NOT : code;
}

export function compileSets({main, parser}) {
    const [dim, load, ...body] = clean(main);
    if (dim?.kind !== 'dim' || dim.variables.length !== 1 || load?.kind !== 'array-assign' ||
        parser.definitions.length !== 1) return;
    const [table] = dim.variables, def = parser.definitions[0], layout = printer(def);
    if (!layout || !table.name.endsWith('$') || table.indices?.length !== 1 ||
        int(table.indices[0]) !== load.values.length - 1 || load.values.length > 8 ||
        load.variable.name !== table.name || load.variable.indices?.length !== 0 ||
        load.values.some(v => v.kind !== 'string' || /[^ -~]/.test(v.value))) return;
    const env = new Map(), lines = [];
    let program = '', used = false;
    function put(code) {
        requireForm(program.length + code.length <= 16384);
        program += code;
    }
    function encode(s, offset) {
        requireForm(s.length <= 144 && !/[^ -~]/.test(s));
        return Array.from(s, c => op(offset + c.charCodeAt(0) - 32)).join('');
    }
    function print(s, condition = op(3)) {
        requireForm(s.kind === 'print');
        lines.push(s.t.line);
        for (const item of s.items) {
            if (item.kind === 'semicolon') continue;
            if (item.kind === 'newline') { put(condition + op(99)); continue; }
            requireForm(item.kind === 'value');
            const v = item.value;
            if (v.kind === 'string') put(condition + encode(v.value, 4));
            else {
                requireForm(v.kind === 'call' && v.name === def.name && v.args.length === 2 &&
                    v.args[0].kind === 'array-ref' && v.args[0].name === table.name);
                const m = mask(v.args[1], env);
                requireForm(Math.min(layout.count, m.width) <= load.values.length);
                put(op(104));
                for (const [i, label] of load.values.slice(0, layout.count).entries())
                    put(m.bit(i) + condition + gates.AND + op(105) + encode(layout.separator, 128) + encode(label.value, 4));
                used = true;
            }
        }
        if (s.items.at(-1)?.kind !== 'semicolon') put(condition + op(99));
    }
    try {
        if (body.at(-1)?.kind === 'end') body.pop();
        for (const s of body) {
            if (s.kind === 'assign' && s.op === '=' && scalar(s.variable)?.endsWith('%') && s.variable.name !== '@%')
                env.set(s.variable.name, mask(s.value, env));
            else if (s.kind === 'if') {
                const guard = predicate(s.condition, env);
                for (const child of clean(s.yes)) print(child, guard);
                for (const child of clean(s.no)) print(child, guard + gates.NOT);
            } else print(s);
        }
    } catch (error) {
        if (error === unsupported) return;
        throw error;
    }
    if (used) return {program: program + op(2), mode: 'sets', lines};
}
