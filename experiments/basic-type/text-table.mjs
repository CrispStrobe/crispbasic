// SPDX-License-Identifier: BSD-3-Clause
import {ascii, body, n, scalar, sourceLine} from './patterns.mjs';
import {foldText} from './strings.mjs';
import target from './target.json' with {type: 'json'};

// Expand bounded visits to a read-only table. Each CASE sends the selector,
// match keys and every alternative to the existing font row selector.
export function compileTextTable({main, parser}) {
    const [dim, load, ...steps] = body(main);
    if (dim?.kind !== 'dim' || dim.variables.length !== 1 || load?.kind !== 'array-assign' ||
        parser.definitions.length !== 1 || steps.pop()?.kind !== 'end') return;
    const table = dim.variables[0], proc = parser.definitions[0];
    if (!table.name.endsWith('$') || table.indices?.length !== 2 ||
        load.variable.name !== table.name || load.variable.indices?.length !== 0 ||
        !proc.name.startsWith('PROC') || proc.params.some(p => p.array || p.returnParameter ||
            p.indices || !p.name.endsWith('$')) || new Set(proc.params.map(p => p.name)).size !== proc.params.length) return;
    const [height, width] = table.indices.map(v => n(v) + 1);
    const [choice, ...more] = body(proc.body);
    if (choice?.kind !== 'case' || more.length || height * width !== load.values.length ||
        load.values.length > 128 || load.values.some(v => ascii(v) === undefined || v.value.length > 255)) return;

    const {decisionBase: base, decisionEqualityBase: eq, decisionEqualitySize: size} = target;
    const counters = new Map(), codes = [], lines = [];
    const unsupported = Symbol();
    function check(ok) { if (!ok) throw unsupported; }
    let budget = 1024, calls = 0;
    function integer(v) {
        if (v.kind === 'number') return n(v);
        if (v.kind === 'variable' && counters.has(scalar(v))) return counters.get(v.name);
        if (v.kind === 'unary' && v.op === '-') return -integer(v.value);
        check(v.kind === 'binary' && ['+', '-'].includes(v.op));
        const a = integer(v.left), b = integer(v.right);
        return v.op === '+' ? a + b : a - b;
    }
    function condition(v) {
        check(v.kind === 'binary');
        if (v.op === 'AND') return condition(v.left) && condition(v.right);
        const a = integer(v.left), b = integer(v.right);
        check(Number.isSafeInteger(a) && Number.isSafeInteger(b));
        if (v.op === '>') return a > b;
        if (v.op === '<') return a < b;
        if (v.op === '=') return a === b;
        throw unsupported;
    }
    function value(v, scope) {
        if (v.kind === 'string' || v.kind === 'number') return v;
        if (scope && scope.has(scalar(v))) return scope.get(v.name);
        if (!scope && v.kind === 'variable' && v.name === table.name && v.indices?.length === 2) {
            const [r, c] = v.indices.map(integer);
            check(r >= 0 && r < height && c >= 0 && c < width);
            return load.values[r * width + c];
        }
        check(v.kind === 'builtin' && ['LEFT$', 'MID$', 'RIGHT$'].includes(v.name));
        return foldText({...v, args: v.args.map(a => value(a, scope))}, () => check(false));
    }
    function text(v, scope) {
        const s = ascii(value(v, scope));
        check(s !== undefined);
        return s;
    }
    function write(s, scope) {
        check(s.kind === 'print');
        for (const item of s.items) {
            if (item.kind === 'semicolon') continue;
            check(item.kind === 'value');
            for (const ch of text(item.value, scope)) codes.push(base + ch.charCodeAt(0) - 32);
            check(codes.length <= 12000);
        }
        if (s.items.at(-1)?.kind !== 'semicolon') codes.push(base + 95);
    }
    function template(block, scope) {
        for (const s of body(block)) {
            check(--budget >= 0);
            if (s.kind !== 'inline-if') { write(s, scope); continue; }
            const [[guard, ...yes], no = []] = s.clauses;
            const test = guard.condition;
            check(s.clauses.length <= 2 && test?.kind === 'binary' && test.op === '=');
            template(text(test.left, scope) === text(test.right, scope) ? yes : no, scope);
        }
    }
    function dispatch(call) {
        check(call.name === proc.name && call.args.length === proc.params.length);
        const scope = new Map(proc.params.map((p, i) => [p.name, value(call.args[i])]));
        for (const v of scope.values()) check(v.kind === 'string');
        const keys = choice.branches.map(b => {
            check(b.values.length === 1);
            return text(b.values[0], scope);
        });
        check(keys.length > 0 && keys.length < size && new Set(keys).size === keys.length);
        // Intern the selector and labels together. Reserve one code for a
        // value outside the label set, so OTHERWISE remains live in layout.
        const dictionary = new Map(keys.map((key, i) => [key, i]));
        const selector = dictionary.get(text(choice.value, scope)) ?? keys.length;
        for (const [i, branch] of choice.branches.entries()) {
            codes.push(eq + i, eq + size + selector);
            template(branch.body, scope);
        }
        codes.push(base + 96);
        template(choice.otherwise ?? [], scope);
        codes.push(base + 97);
        calls++;
    }
    function visit(block) {
        for (const s of body(block)) {
            check(--budget >= 0);
            if (s.kind === 'for') {
                const name = scalar(s.variable);
                const start = integer(s.start), end = integer(s.end), step = integer(s.step);
                check(name?.endsWith('%') && !counters.has(name) && Math.abs(step) === 1 &&
                    Math.abs(start) <= 255 && Math.abs(end) <= 255 && (end - start) * step >= 0);
                for (let i = start; (end - i) * step >= 0; i += step) {
                    check(--budget >= 0);
                    counters.set(name, i);
                    visit(s.body);
                }
                counters.delete(name);
            } else if (s.kind === 'if') visit(condition(s.condition) ? s.yes : s.no);
            else {
                if (s.kind === 'procedure') dispatch(s);
                else {
                    codes.push(base + 96);
                    write(s);
                    codes.push(base + 97);
                }
                lines.push(sourceLine(s));
            }
        }
    }
    try { visit(steps); } catch (error) {
        if (error !== unsupported) throw error;
        return;
    }
    if (!calls || codes.length > 12000) return;
    return {program: String.fromCodePoint(...codes, target.packedPrintBase + 96),
        lines, mode: 'text-table', textSpecialized: true};
}
