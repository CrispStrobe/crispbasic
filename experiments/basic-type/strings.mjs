// SPDX-License-Identifier: BSD-3-Clause
// Fold only expressions with known text. Byte offsets are one-based in
// BASIC. The compiler accepts £ and ASCII, including internal delimiter bytes.
export function foldText(node, refuse, positions = false) {
    const number = n => ({kind: 'number', value: String(n), t: node.t});
    const text = value => {
        if (value.length > 1024 || /[^\x00-\x7f£]/.test(value))
            refuse(node, 'requires at most 1024 bytes of ASCII or £');
        return {kind: 'string', value, t: node.t};
    };
    const integer = v => v?.kind === 'number' && /^-?\d+$/.test(v.value) && Math.abs(+v.value) <= 99999;
    if (node.kind === 'binary') {
        const {left, right, op} = node;
        if (left.kind === 'string' && right.kind === 'string') {
            if (op === '+') return text(left.value + right.value);
            if (op === '=' || op === '<>') return number((left.value === right.value) === (op === '=') ? -1 : 0);
        }
        // Only fold integer offsets inside constant string operations.
        if (positions && integer(left) && integer(right)) {
            const a = +left.value, b = +right.value;
            if (op === '+') return number(a + b);
            if (op === '-') return number(a - b);
            if (op === '=' || op === '<>') return number((a === b) === (op === '=') ? -1 : 0);
        }
        return node;
    }
    if (node.kind !== 'builtin') return node;
    const [a,b,c] = node.args;
    if (node.name === 'CHR$' && integer(a) && +a.value >= 0 && (+a.value <= 127 || +a.value === 163))
        return text(String.fromCharCode(+a.value));
    if (a?.kind !== 'string') return node;
    const s = text(a.value).value;
    if (node.name === 'LEN') return number(s.length);
    if (node.name === 'ASC' && s.length) return number(s.charCodeAt(0));
    if (node.name === 'INSTR' && b?.kind === 'string' && (!c || integer(c))) {
        if (!b.value) return number(0);
        return number(1 + s.indexOf(b.value, Math.max(0, +(c?.value ?? 1) - 1)));
    }
    if (b && (!integer(b) || +b.value < 0)) return node;
    if (node.name === 'LEFT$') return text(s.slice(0, b ? +b.value : -1));
    if (node.name === 'RIGHT$') return text(s.slice(Math.max(0, s.length - +(b?.value ?? 1))));
    if (node.name === 'MID$' && b && (!c || (integer(c) && +c.value >= 0))) {
        const start = Math.max(0, +b.value - 1);
        return text(s.slice(start, c ? start + +c.value : undefined));
    }
    return node;
}

// Specialize a straight-line string routine when all arguments are literals.
// Do not guess an answer for dynamic values. The ordinary inliner handles
// procedures with numeric work, arrays, loops or printing.
export function specializeText(def, args, refuse, recurse, spend) {
    if (!args.length || !def.params.every((p,i) => !p.indices && p.name.endsWith('$') && args[i].kind === 'string'))
        return;
    if (def.body.some(s => !['local','assign','inline-if','if','return','noop'].includes(s.kind))) return;
    const values = new Map(def.params.map((p,i) => [p.name, args[i]]));
    function expr(v) {
        if (v.kind === 'variable' && !v.indices) return values.get(v.name) ?? v;
        if (v.kind === 'call' && v.name === def.name && args.length === 1 && v.args.length === 1) {
            const arg = expr(v.args[0]);
            if (arg.kind !== 'string' || arg.value.length >= args[0].value.length)
                refuse(v, 'recursive string calls must shorten the argument');
            return recurse(arg) ?? v;
        }
        if (v.kind === 'binary') return foldText({...v, left: expr(v.left), right: expr(v.right)}, refuse, true);
        if (v.kind === 'builtin') return foldText({...v, args: v.args.map(expr)}, refuse);
        return v;
    }
    const queue = [...def.body];
    while (queue.length) {
        const s = queue.shift();
        spend(s);
        if (s.kind === 'noop') continue;
        if (s.kind === 'local') {
            for (const v of s.variables) {
                if (v.indices || values.has(v.name) || !/^[a-z_]\w*[%$]?$/i.test(v.name)) return;
                const str = v.name.endsWith('$');
                values.set(v.name, {kind: str ? 'string' : 'number', value: str ? '' : '0', t: v.t});
            }
        } else if (s.kind === 'assign') {
            const name = s.variable.name;
            if (s.variable.indices || !values.has(name) || !['=', '+=', '-='].includes(s.op)) return;
            let value = expr(s.value);
            if (s.op !== '=') value = foldText({...s, kind: 'binary', op: s.op[0],
                left: values.get(name), right: value}, refuse, true);
            if (value.kind !== (name.endsWith('$') ? 'string' : 'number')) return;
            values.set(name, value);
        } else if (s.kind === 'if' || s.kind === 'inline-if') {
            let {condition, yes, no} = s;
            if (s.kind === 'inline-if') {
                const [[guard, ...body], other = []] = s.clauses;
                if (other[0]?.kind === 'inline-if-guard') return;
                condition = guard.condition;
                yes = body;
                no = other;
            }
            const result = expr(condition);
            if (result.kind !== 'number' || !/^-?\d+$/.test(result.value)) return;
            queue.unshift(...(+result.value ? yes : no));
        } else if (s.kind === 'return') {
            const value = expr(s.value);
            if (value.kind !== 'string') return;
            return {value, values};
        } else return;
    }
    if (def.name.startsWith('PROC')) return {values};
}
