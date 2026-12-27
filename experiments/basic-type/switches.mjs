// SPDX-License-Identifier: BSD-3-Clause
// Schedule independent Boolean array updates by index. The font computes
// the parity of the NOT operations and gates each conditional PRINT.
const base = 0xf0200;
const op = i => String.fromCodePoint(base + i);
const clean = body => body.filter(s => s.kind !== 'noop');
const scalar = v => v?.kind === 'variable' && !v.indices && v.name.endsWith('%');
const cell = (node, name, counter) => node?.kind === 'variable' && node.name === name &&
    node.indices?.length === 1 && scalar(node.indices[0]) && node.indices[0].name === counter;

export function compileSwitches({main}, filename) {
    const commands = clean(main);
    if (commands.at(-1)?.kind === 'end') commands.pop();
    const [dim, ...loops] = commands;
    if (dim?.kind !== 'dim' || dim.variables.length !== 1 || loops.length < 2) return;
    const array = dim.variables[0];
    if (!array.name.endsWith('%') || array.indices?.length !== 1) return;
    const literal = v => v?.kind === 'number' && /^\d+$/.test(v.value) ? Number(v.value) : undefined;
    const size = literal(array.indices[0]);
    if (size === undefined || size > 255) return;
    const updates = Array.from({length: size + 1}, () => []);
    const bindings = new Map(), lines = [];
    let remaining = 4096;
    function visit(s, depth, action) {
        if (s.kind !== 'for' || !scalar(s.variable) || bindings.has(s.variable.name)) return false;
        const value = v => scalar(v) ? bindings.get(v.name) : literal(v);
        const first = value(s.start), last = value(s.end), step = value(s.step);
        if (!(first >= 0 && first <= last && last <= 255 && step > 0 && step <= 255)) return false;
        const body = clean(s.body);
        for (let i = first; i <= last; i += step) {
            bindings.set(s.variable.name, i);
            for (const child of body) {
                if (--remaining < 0) return false;
                if (child.kind === 'for' && depth < 3) {
                    if (!visit(child, depth + 1, action)) return false;
                } else if (!action(child, s.variable.name, i)) return false;
            }
        }
        bindings.delete(s.variable.name);
        return true;
    }
    const show = loops.pop();
    function toggle(s, name, i) {
        if (i > size || s.kind !== 'assign' || s.op !== '=' || s.value.kind !== 'unary' ||
            s.value.op !== 'NOT' || !cell(s.variable, array.name, name) ||
            !cell(s.value.value, array.name, name)) return false;
        updates[i].push(op(1));
        return true;
    }
    for (const s of loops) if (!visit(s, 0, toggle)) return;
    const program = [];
    function output(s, name, i) {
        if (i > size || s.kind !== 'inline-if' || s.clauses.length !== 1 ||
            s.clauses[0].length !== 2) return false;
        const [guard, print] = s.clauses[0];
        if (guard.kind !== 'inline-if-guard' || print.kind !== 'print') return false;
        const negate = guard.condition.kind === 'unary' && guard.condition.op === 'NOT';
        if (!cell(negate ? guard.condition.value : guard.condition, array.name, name)) return false;
        program.push(op(0), ...updates[i]);
        if (negate) program.push(op(1));
        let compact = false;
        for (const item of print.items) {
            if (item.kind === 'semicolon') { compact = true; continue; }
            if (item.kind !== 'value') return false;
            let text;
            const v = item.value;
            if (v.kind === 'string') text = v.value;
            else if (scalar(v) && v.name === name) text = String(i).padStart(compact ? 1 : 10);
            else return false;
            if (/[^ -~]/.test(text) || text.length > 144) return false;
            for (const c of text) program.push(op(4 + c.charCodeAt(0) - 32));
        }
        if (print.items.at(-1)?.kind !== 'semicolon') program.push(op(99));
        lines.push(s.t.line);
        return program.length <= 8192;
    }
    if (!visit(show, 0, output) || !lines.length) return;
    program.push(op(2));
    return {program: program.join(''), mode: 'switches', filename, lines, needsScreen: false};
}
