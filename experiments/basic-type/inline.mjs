// SPDX-License-Identifier: BSD-3-Clause
import {foldText, specializeText} from './strings.mjs';

// Inline numeric routines before lowering tables and choosing the numeric
// backend. Locals use private identities so identically named caller variables
// cannot be captured. Reuse that storage after the enclosing statement.
export function inlineCalls(main, definitions, refuse, info) {
    const strings = new Map(), textTables = new Map(), vectors = new Set();
    // Reserve a physical string register before folding any initializers.
    // In particular, a write on a later iteration must see the preceding one.
    let dynamic;
    function computedChar(v) {
        if (v.kind === 'binary') return computedChar(v.left) || computedChar(v.right);
        return v.kind === 'builtin' && v.name === 'CHR$' && v.args[0].kind !== 'number';
    }
    function scan(body) {
        for (const s of body) {
            if (['for', 'while', 'repeat'].includes(s.kind)) scan(s.body);
            if (s.kind === 'if') { scan(s.yes); scan(s.no); }
            if (s.kind === 'inline-if') s.clauses.forEach(scan);
            if (s.kind !== 'assign' || s.variable.indices || !s.variable.name?.endsWith('$') ||
                (body === main && !computedChar(s.value))) continue;
            if (dynamic && dynamic !== s.variable.name) refuse(s, 'supports one runtime string');
            dynamic = s.variable.name;
        }
    }
    scan(main);
    function spend(v) {
        if (--budget < 0) refuse(v, 'routine expansion exceeds 4096 calls and statements');
    }
    const active = new Set(), pool = [];
    let cursor = 0, budget = 4096;
    const assign = (variable, value, t) => ({kind: 'assign', op: '=', variable, value, t});
    function privateName(v) {
        pool[cursor] ??= Symbol(v.name);
        return {...v, name: pool[cursor++]};
    }
    function binding(v, scope, out) {
        if (!scope && dynamic && !v.indices && v.name === dynamic) return {...v, kind: 'runtime-string'};
        if (!scope && !v.indices && strings.has(v.name)) return strings.get(v.name);
        const key = v.name + (v.indices ? '()' : '');
        const local = scope?.get(key);
        if (scope && !local) refuse(v, 'routines require explicit parameters or LOCAL declarations');
        if (local?.pending) refuse(v, 'procedure reads must use initialized parameters');
        if (local?.literal) return local.literal;
        return {...v, name: local?.variable.name ?? v.name, localType: local?.variable.localType,
            indices: v.indices?.map(i => expr(i, scope, out)) ?? null};
    }
    function expr(v, scope, out) {
        switch (v.kind) {
        case 'call': return invoke(v, scope, out);
        case 'variable': case 'array-ref': return binding(v, scope, out);
        case 'array-query': case 'array-reduce':
            return {...v, variable: binding(v.variable, scope, out)};
        case 'builtin': {
            const folded = foldText({...v, args: v.args.map(a => expr(a, scope, out))}, refuse);
            if (folded.kind !== 'builtin') info.textSpecialized = true;
            return folded;
        }
        case 'binary': return foldText({...v, left: expr(v.left, scope, out), right: expr(v.right, scope, out)}, refuse);
        case 'unary': return {...v, value: expr(v.value, scope, out)};
        default: return v;
        }
    }
    function writes(body, name) {
        return body.some(s => s.variable?.name === name || s.kind === 'procedure' ||
            (['for', 'while', 'repeat'].includes(s.kind) && writes(s.body, name)) ||
            (s.kind === 'if' && (writes(s.yes, name) || writes(s.no, name))) ||
            (s.kind === 'inline-if' && s.clauses.some(c => writes(c, name))));
    }
    function invoke(call, caller, out) {
        spend(call);
        const def = definitions.find(d => d.name === call.name);
        const fn = call.kind === 'call';
        if (!def || def.params.length !== call.args.length) refuse(call, 'requires a matching routine definition');
        const args = call.args.map((arg, i) => {
            const p = def.params[i];
            if (p.returnParameter && p.name.endsWith('$')) {
                if (fn || caller || out !== result || (dynamic && arg.name === dynamic) || arg.kind !== 'variable' || arg.indices || !arg.name.endsWith('$'))
                    refuse(call, 'requires a top-level string RETURN target');
                return strings.get(arg.name) ?? {kind: 'string', value: '', t: arg.t};
            }
            return expr(arg, caller, out);
        });
        function specialize(actual, depth) {
            if (depth > 16) refuse(call, 'supports up to 16 nested string calls');
            return specializeText(def, actual, refuse, arg => specialize([arg], depth + 1)?.value, spend);
        }
        const folded = specialize(args, 1);
        if (folded) {
            info.textSpecialized = true;
            for (const [i, p] of def.params.entries()) {
                if (p.returnParameter) strings.set(call.args[i].name, folded.values.get(p.name));
            }
            return folded.value;
        }
        if (active.has(def)) refuse(call, 'cannot inline recursive calls');
        if (active.size >= 16) refuse(call, 'supports up to 16 nested calls');
        active.add(def);
        const scope = new Map(), outputs = [];
        for (const [i, p] of def.params.entries()) {
            const arg = args[i], key = p.name + (p.array ? '()' : '');
            if (scope.has(key)) refuse(p, 'requires distinct parameters');
            if (p.array) {
                if (arg.kind !== 'array-ref' || p.returnParameter ||
                    ((arg.localType ?? arg.name).match(/[%$]$/)?.[0] !== p.name.match(/[%$]$/)?.[0]))
                    refuse(p, 'requires a matching whole-array argument');
                scope.set(key, {variable: arg});
                continue;
            }
            if (p.name.endsWith('$') && arg.kind === 'string' && !p.returnParameter && !writes(def.body, p.name)) {
                scope.set(key, {literal: arg});
                continue;
            }
            if (!/^[a-z_]\w*%?$/i.test(p.name) || arg.kind === 'string')
                refuse(p, 'requires numeric parameters or known string arguments');
            if (arg.kind === 'number' && !p.returnParameter && !writes(def.body, p.name)) {
                scope.set(key, {literal: arg});
                continue;
            }
            const variable = privateName(p);
            scope.set(key, {variable, pending: !!p.returnParameter});
            if (p.returnParameter) {
                if (fn || arg.kind !== 'variable' || arg.indices) refuse(arg, 'requires a scalar RETURN target');
                outputs.push(assign(arg, variable, call.t));
            } else out.push(assign(variable, arg, call.t));
        }
        const body = fn ? def.body.slice(0, -1) : def.body;
        if (fn && def.body.at(-1)?.kind !== 'return') refuse(call, 'requires a final function result');
        for (const s of body) {
            if (s.kind === 'local') {
                for (const v of s.variables) {
                    if (v.indices?.length === 0 && !scope.has(v.name + '()')) {
                        scope.set(v.name + '()', {variable: {...v, name: Symbol(v.name), localType: v.name}});
                        continue;
                    }
                    if (v.indices || !/^[a-z_]\w*%?$/i.test(v.name) || scope.has(v.name))
                        refuse(v, 'requires distinct numeric LOCAL variables');
                    const variable = privateName(v);
                    scope.set(v.name, {variable});
                    out.push(assign(variable, {kind: 'number', value: '0', t: v.t}, v.t));
                }
            } else statement(s, scope, out, fn);
        }
        if ([...scope.values()].some(local => local.pending)) refuse(call, 'requires assignment to every RETURN parameter');
        out.push(...outputs);
        const value = fn ? expr(def.body.at(-1).value, scope, out) : undefined;
        active.delete(def);
        return value;
    }
    // A literal text table may feed a string procedure through a counted
    // loop. Resolve the arguments before inlining so RETURN updates carry
    // over to the next call. Keep the final BASIC counter value observable.
    let expanded = 0;
    function textLoop(s, out) {
        if (s.start.kind !== 'number' || s.start.value !== '0' || s.step.kind !== 'number' ||
            s.step.value !== '1' || s.end.kind !== 'array-query' || s.end.axis?.value !== '1' ||
            s.variable.indices || !s.body.length) return false;
        const count = textTables.get(s.end.variable.name)?.length;
        if (!count || count > 32) return false;
        const element = a => a.kind === 'variable' && a.indices?.length === 1 &&
            a.indices[0].kind === 'variable' && !a.indices[0].indices && a.indices[0].name === s.variable.name &&
            textTables.get(a.name)?.length === count;
        for (const call of s.body) {
            if (call.kind !== 'procedure' || !call.args.some(element)) return false;
            const def = definitions.find(d => d.name === call.name);
            if (!def || !def.params.every(p => p.name.endsWith('$') && !p.array)) return false;
            if (!call.args.every(a => element(a) || a.kind === 'string' ||
                (a.kind === 'variable' && !a.indices && a.name.endsWith('$')))) return false;
        }
        expanded += count;
        if (expanded > 128) refuse(s, 'supports up to 128 expanded table iterations');
        for (let i = 0; i < count; i++) {
            for (const call of s.body) {
                const args = call.args.map(a => element(a) ? textTables.get(a.name)[i] : a);
                invoke({...call, args}, null, out);
            }
        }
        out.push(assign(s.variable, {...s.start, value: String(count)}, s.t));
        return true;
    }
    function statement(s, scope, out, fn) {
        spend(s);
        const value = v => expr(v, scope, out);
        function block(statements) {
            const result = [];
            const nested = scope && new Map([...scope].map(([key, local]) => [key, {...local}]));
            for (const b of statements) statement(b, nested, result, fn);
            return result;
        }
        switch (s.kind) {
        case 'noop': return;
        case 'procedure':
            if (fn) refuse(s, 'does not allow procedure calls inside functions');
            invoke(s, scope, out);
            return;
        case 'dim':
            if (!scope && out === result) {
                for (const v of s.variables)
                    if (v.name.endsWith('$') && v.indices?.length === 1) vectors.add(v.name);
            }
            if (scope && s.variables.some(v => !scope.get(v.name + '()')?.variable.localType))
                refuse(s, 'requires LOCAL before a routine DIM');
            out.push(scope ? {...s, variables: s.variables.map(value)} : s);
            return;
        case 'array-assign':
            if (!scope && out === result && vectors.has(s.variable.name) &&
                s.values.every(v => v.kind === 'string')) textTables.set(s.variable.name, s.values);
            if (scope && !scope.get(s.variable.name + '()')?.variable.localType)
                refuse(s, 'whole-array assignment requires a local array');
            out.push({...s, variable: value(s.variable), values: s.values.map(value)});
            return;
        case 'array-expression-assign':
            if (s.operations.length !== 1 || s.operations[0].op !== '.' || !s.operations[0].left || !s.operations[0].right)
                refuse(s, 'requires a single dot product into a fresh numeric array');
            if (scope && !scope.get(s.variable.name + '()')?.variable.localType)
                refuse(s, 'array products require a local destination');
            out.push({...s, variable: value(s.variable), operations: s.operations.map(op =>
                ({...op, left: value(op.left), right: value(op.right)}))});
            return;
        case 'assign': {
            if (s.variable.kind !== 'variable' || typeof s.variable.name !== 'string')
                refuse(s, 'requires a named scalar or indexed assignment');
            if (!scope && !s.variable.indices && s.variable.name.endsWith('$')) {
                if (s.variable.name === dynamic) {
                    out.push({...s, variable: value(s.variable), value: value(s.value)});
                    return;
                }
                info.textSpecialized = true;
                if (out !== result || !['=', '+='].includes(s.op)) refuse(s, 'requires a straight-line string assignment');
                let text = value(s.value);
                if (s.op === '+=') text = foldText({...s, kind: 'binary', op: '+',
                    left: value(s.variable), right: text}, refuse);
                if (text.kind !== 'string') refuse(s, 'requires a known string value');
                strings.set(s.variable.name, text);
                return;
            }
            if (fn && s.variable.indices && !scope.get(s.variable.name + '()')?.variable.localType) refuse(s, 'functions cannot modify arrays');
            const rhs = value(s.value);
            if (s.op === '=' && !s.variable.indices) {
                const local = scope?.get(s.variable.name);
                if (local) local.pending = false;
            }
            out.push({...s, variable: value(s.variable), value: rhs});
            return;
        }
        case 'print': {
            if (fn) refuse(s, 'functions cannot print');
            let items = [], compact = false;
            for (const item of s.items) {
                if (item.kind === 'newline') {
                    // An apostrophe forces a row break even after a semicolon.
                    if (items.at(-1)?.kind === 'semicolon') items.pop();
                    out.push({...s, items});
                    items = compact ? [{kind: 'semicolon'}] : [];
                } else if (item.kind === 'value') items.push({...item, value: value(item.value)});
                else if (item.kind === 'tab') items.push({...item, args: item.args.map(value)});
                else {
                    if (item.kind === 'semicolon') compact = true;
                    if (item.kind === 'comma') compact = false;
                    items.push(item);
                }
            }
            if (s.items.at(-1)?.kind === 'newline') items = [];
            out.push({...s, items});
            return;
        }
        case 'while': case 'repeat': {
            // Re-arm the hardware loop by resetting its private counter.
            // NEXT increments 0 back to 1, or 1 to 2 on the last pass.
            const counter = {kind: 'variable', name: Symbol('loop'), indices: null, t: s.t};
            const number = value => ({kind: 'number', value, t: s.t});
            const again = assign(counter, number('0'), s.t);
            const test = [], condition = expr(s.condition, scope, test);
            const body = block(s.body);
            const guard = {kind: 'if', t: s.condition.t, condition,
                yes: s.kind === 'while' ? [...body, again] : [],
                no: s.kind === 'repeat' ? [again] : []};
            out.push({kind: 'for', t: s.t, variable: counter, start: number('1'), end: number('1'),
                step: number('1'), nextLine: s.untilLine ?? s.t.line,
                body: s.kind === 'while' ? [...test, guard] : [...body, ...test, guard]});
            return;
        }
        case 'for':
            if (!scope && out === result && textLoop(s, out)) return;
            out.push({...s, variable: value(s.variable), start: value(s.start), end: value(s.end),
                step: value(s.step), body: block(s.body)});
            return;
        case 'if':
            out.push({...s, condition: value(s.condition), yes: block(s.yes), no: block(s.no)});
            return;
        case 'inline-if': {
            const [[guard, ...yes], no = []] = s.clauses;
            if (no[0]?.kind === 'inline-if-guard') {
                out.push({kind: 'if', t: s.t, condition: value(guard.condition), yes: block(yes),
                    no: block([{...s, clauses: s.clauses.slice(1)}])});
                return;
            }
            out.push({...s, kind: 'if', condition: value(guard.condition), yes: block(yes), no: block(no)});
            return;
        }
        default:
            if (scope) refuse(s, 'unsupported routine statement (' + s.kind + ')');
            out.push(s);
        }
    }
    const result = [];
    // An immediate explicit ERROR with a straight-line ON ERROR handler
    // has a single statically known target. No runtime traps are implied.
    const commands = main.filter(s => s.kind !== 'noop');
    if (commands[0]?.kind === 'on-error' && !commands[0].isLocal &&
        commands[1]?.kind === 'error' && commands[1].value?.kind === 'string' &&
        commands[1].code?.kind === 'number' && commands[0].handler.at(-1)?.kind === 'end') {
        main = commands[0].handler.map(s => s.kind === 'procedure' ? {...s, args: s.args.map(a =>
            a.kind === 'err-code' ? commands[1].code : a.kind === 'report-string' ? commands[1].value : a)} : s);
        info.textSpecialized = true;
    }
    for (const s of main) {
        cursor = 0;
        statement(s, null, result, false);
    }
    return result;
}
