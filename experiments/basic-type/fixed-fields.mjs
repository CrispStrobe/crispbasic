// SPDX-License-Identifier: BSD-3-Clause
// Expand fixed field grids when custom field padding needs the length of
// each operand. Keep the arithmetic expression itself as a font instruction.
export function fieldLoops(main, refuse) {
    if (!main.some(s => s.kind === 'assign' && s.variable.name === '@%')) return main;
    const known = new Map(), active = new Set(), result = [];
    let remaining = 256;
    const literal = (t, value) => ({kind: 'number', t, value: String(value)});
    function resolve(v) {
        if (v.kind === 'variable' && !v.indices && known.has(v.name)) return literal(v.t, known.get(v.name));
        if (v.kind === 'binary') return {...v, left: resolve(v.left), right: resolve(v.right)};
        return v;
    }
    function constant(v) {
        if (v.kind === 'number' && /^\d+$/.test(v.value)) return +v.value;
        if (v.kind !== 'binary') return;
        const x = constant(v.left), y = constant(v.right);
        if (!Number.isInteger(x) || !Number.isInteger(y)) return;
        if (v.op === '*') return x*y;
        if (v.op === '+') return x+y;
        if (v.op === '-') return x-y;
    }
    function expand(s, nested) {
        if (--remaining < 0) refuse(s, 'Custom field grid is too large');
        if (s.kind === 'for') {
            const first = constant(resolve(s.start)), last = constant(resolve(s.end));
            const name = s.variable.name;
            if (!(first >= 0 && last >= first && last < 255 && constant(s.step) === 1) || active.has(name))
                refuse(s, 'Custom fields need fixed forward loops and distinct counters');
            active.add(name);
            for (let i = first; i <= last; i++) {
                known.set(name, i);
                for (const child of s.body) expand(child, true);
            }
            active.delete(name);
            known.set(name, last + 1);
            return;
        }
        if (s.kind === 'print') {
            const items = s.items.map(item => {
                if (item.kind === 'value') {
                    const value = resolve(item.value), n = constant(value);
                    if (value.kind === 'binary' && n >= 0 && n <= 255) value.fieldLength = String(n).length;
                    return {...item, value};
                }
                if (!item.args) return item;
                return {...item, args: item.args.map(arg => {
                    const n = constant(resolve(arg));
                    return n === undefined ? arg : literal(arg.t, n);
                })};
            });
            result.push({...s, items});
            return;
        }
        if (!nested && s.kind === 'assign' && s.variable.name === '@%' && s.op === '=' && s.value.kind === 'number') {
            known.set('@%', +s.value.value);
            result.push(s);
        } else if (!nested && s.kind === 'end') result.push(s);
        else if (s.kind !== 'noop') refuse(s, 'Custom field grids require PRINT-only loops');
    }
    // Ordinary dynamic statements stay on the original path.
    if (!main.some(s => s.kind === 'for')) return main;
    for (const s of main) expand(s, false);
    return result;
}

// Adjacent fields on the same row can share one queue dispatch. A comma
// field needs its own leading marker even if the previous print was compact.
export function combineFields(main) {
    const result = [];
    for (const s of main) {
        const last = result.at(-1);
        if (last?.printLayout?.hold && s.printLayout && last.printLayout.values.length + s.printLayout.values.length <= 48) {
            last.printLayout.values.push(...s.printLayout.values);
            last.printLayout.hold = s.printLayout.hold;
        } else result.push(s);
    }
    return result;
}
