// SPDX-License-Identifier: BSD-3-Clause
// Compile read-only string-vector scans with an early EXIT FOR. Intern the
// strings so the byte machine can compare keys. Visit candidate positions
// backwards: the final successful store is the earliest in traversal order.
export function vectorSearch(main, refuse) {
    const tables = new Map(), bounds = new Map(), keys = new Map();
    const literal = (t, value) => ({kind: 'number', value: String(value), t});
    const assign = (variable, value, t) => ({kind: 'assign', op: '=', variable, value, t});
    function known(x) {
        if (x.kind === 'number' && /^\d+$/.test(x.value)) return +x.value;
        if (x.kind === 'unary' && x.op === '-') return -known(x.value);
        if (x.kind === 'variable' && !x.indices) return bounds.get(x.name);
        if (x.kind === 'array-query' && x.axis?.value === '1') return tables.get(x.variable.name)?.length - 1;
    }
    function key(text, t) {
        if (!keys.has(text)) keys.set(text, keys.size);
        if (keys.size > 256) refuse({t}, 'has too many distinct string keys');
        return literal(t, keys.get(text));
    }
    function scan(s) {
        const [guard] = s.body;
        if (s.body.length !== 1 || guard.kind !== 'if' || guard.no.length ||
            guard.yes.length !== 1 || guard.yes[0].kind !== 'exit' || guard.yes[0].loop !== 'for' ||
            guard.yes[0].variable || guard.condition.op !== '=') return;
        const {left, right} = guard.condition;
        const [needle, item] = left.kind === 'string' ? [left, right] : [right, left];
        const values = tables.get(item.name), {t, variable} = s;
        const first = known(s.start), last = known(s.end), step = known(s.step);
        if (!values || needle.kind !== 'string' || item.indices?.length !== 1 ||
            item.indices[0].kind !== 'variable' || item.indices[0].indices || item.indices[0].name !== variable.name ||
            !Number.isInteger(first) || !Number.isInteger(last) || Math.abs(step) !== 1 ||
            (last - first) * step < 0 || !values[first] || !values[last]) return;
        const sought = {kind: 'variable', name: Symbol('key'), indices: null, t};
        const init = last + step;
        if (init < 0 && !values.slice(last, first+1).some(v => v.value === needle.value))
            refuse(s, 'cannot represent a negative search result in byte mode');
        const result = [assign(sought, key(needle.value, t), t), assign(variable, literal(t, Math.max(0, init)), t)];
        for (let i = last; i !== first-step; i -= step) {
            result.push({kind: 'if', t, condition: {...guard.condition, left: sought, right: key(values[i].value, t)},
                yes: [assign(variable, literal(t, i), t)], no: []});
        }
        return result;
    }
    let changed = false;
    function block(body, nested = false) {
        return body.flatMap(s => {
            if (s.kind === 'array-assign' && !nested && s.values.every(v => v.kind === 'string'))
                tables.set(s.variable.name, s.values);
            if (s.kind === 'assign') {
                if (s.variable.indices) tables.delete(s.variable.name);
                else bounds.set(s.variable.name, !nested && s.op === '=' ? known(s.value) : undefined);
            }
            if (s.kind === 'for') {
                const replacement = scan(s);
                bounds.delete(s.variable.name);
                if (replacement) { changed = true; return replacement; }
                bounds.clear();
            }
            if (s.kind === 'if') return {...s, yes: block(s.yes, true), no: block(s.no, true)};
            return s;
        });
    }
    const result = block(main);
    return changed ? result : main;
}
