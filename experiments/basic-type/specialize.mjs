// SPDX-License-Identifier: BSD-3-Clause
// Evaluate state-only operations with known inputs. Output statements are
// handed back as AST nodes for the compiler to lower to font instructions.
import {numberText} from './numeric-format.mjs';

const maxSteps = 4000000, maxDepth = 32, maxLocals = 4096, maxCells = 16384, maxString = 1024;
const arrayKey = name => name + '()';
const routineKey = node => node.key ?? node.name + ((node.paren ?? !!(node.params ?? node.args).length) ? '(' : '');
const staticInteger = name => /^[A-Z]%$/.test(name);
const stringType = name => name.endsWith('$');
const zero = name => stringType(name) ? '' : 0;

export function literal(value, node) {
    if (typeof value === 'string') return {kind: 'string', value, t: node.t};
    const number = {kind: 'number', value: String(Math.abs(value)), t: node.t};
    return value < 0 || Object.is(value, -0) ? {kind: 'unary', op: '-', value: number, t: node.t} : number;
}

// Scalar bindings are numbers or Latin-1 strings. Array bindings use name()
// and hold a row-major values array plus the length of each dimension.
export function createSpecializer(definitions, refuse, onPrint, dataEntries = [], lines, onPlot) {
    const routines = new Map(definitions.map(def => [routineKey(def), def]));
    const privateSites = new WeakMap();
    const basicLines = new Set((lines ?? dataEntries).map(line => line.basicLine));
    const positions = lines && new Map(lines.map(({line}, index) => [line, index]));
    let dataCursor = {record: 0, offset: 0};
    let steps = maxSteps, depth = 0;
    function charge(node, cost = 1) {
        steps -= cost;
        if (steps < 0) refuse(node, 'routine specialization exceeds its operation limit');
    }
    function numeric(value, node) {
        if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
            refuse(node, 'requires a known numeric value in the safe range');
        return value;
    }
    const integer = (value, node) => Math.trunc(numeric(value, node));
    function text(value, node) {
        if (typeof value !== 'string' || value.length > maxString || /[^\x00-\xff]/.test(value))
            refuse(node, 'requires a known Latin-1 string of at most 1024 bytes');
        return value;
    }
    function typed(name, value, node) {
        if (stringType(name)) return text(value, node);
        if (name.endsWith('&')) return integer(value, node) & 255;
        if (name.endsWith('%%')) return integer(value, node);
        if (name.endsWith('%')) {
            const n = integer(value, node);
            if (n < -2147483648 || n > 2147483647) refuse(node, 'integer assignment is out of range');
            return n;
        }
        if (!/^[a-z_]\w*$/i.test(name)) refuse(node, 'requires a scalar or array of a supported type');
        return numeric(value, node);
    }
    function nameOf(node) {
        if (!['variable', 'array-ref'].includes(node.kind) || typeof node.name !== 'string' ||
            (!/^[a-z_]\w*(?:[$&]|%%?)?$/i.test(node.name) && (node.name !== '@%' || node.indices)))
            refuse(node, 'requires a named scalar or array');
        return node.name;
    }
    function dataNumber(source, node) {
        const match = /^([+-]?) *(&(?:[\da-fA-F]+)|%[01]+|(?:\d+(?:\.\d*)?|\.\d*)(?:E[+-]?\d+)?) *$/.exec(source);
        if (!match) return refuse(node, 'numeric READ requires a literal DATA value');
        const [, sign, value] = match;
        let n;
        if (value[0] === '&' || value[0] === '%') {
            const hex = value[0] === '&', limit = hex ? 8 : 32;
            const digits = value.slice(Math.max(1, value.length - limit));
            n = parseInt(digits, hex ? 16 : 2) | 0;
        } else n = Number(value.replace(/^\.(?=E|$)/, '0.'));
        return numeric(sign === '-' ? -n : n, node);
    }
    function readData(variable, bindings) {
        const target = slot(variable, bindings);
        const {record, offset} = dataCursor;
        const entry = dataEntries[record];
        if (!entry) return refuse(variable, 'out of literal DATA');
        const source = entry.value;
        let end = offset;
        while (source[end] === ' ') end++;
        const string = stringType(variable.name);
        let value;
        if (string && source[end] === '"') {
            end++;
            value = '';
            while (true) {
                if (end === source.length) return refuse(variable, 'unterminated quoted DATA');
                const ch = source[end++];
                if (ch === '"') {
                    if (source[end] !== '"') break;
                    end++;
                }
                if (value.length >= maxString) return refuse(variable, 'quoted DATA exceeds 1024 bytes');
                value += ch;
            }
            while (source[end] === ' ') end++;
        } else {
            const start = end;
            while (end < source.length && source[end] !== ',' && (string || source[end] !== ':')) end++;
            const field = source.slice(start, end);
            value = string ? field : dataNumber(field, variable);
        }
        charge(variable, end - offset);
        const comma = source[end] === ',';
        if (!comma && end !== source.length && source[end] !== ':') return refuse(variable, 'invalid quoted DATA separator');
        target.set(value);
        dataCursor = comma ? {record, offset: end + 1} : {record: record + 1, offset: 0};
    }
    function restoreData(s, bindings) {
        let record = 0;
        if (s.kind === 'restore-relative') {
            const count = integer(expr(s.count, bindings), s.count);
            if (count < -2147483648 || count > 2147483647) refuse(s, 'RESTORE offset is out of range');
            const position = line => positions ? positions.get(line) : line;
            const target = position(s.t.line) + Math.max(1, count);
            charge(s, dataEntries.length);
            record = dataEntries.findIndex(entry => position(entry.line) >= target);
        } else if (s.line) {
            const target = integer(expr(s.line, bindings), s.line) & 65535;
            if (!basicLines.has(target)) refuse(s, 'RESTORE target line does not exist in source');
            charge(s, dataEntries.length);
            record = dataEntries.findIndex(entry => entry.basicLine >= target);
        }
        dataCursor = {record: record < 0 ? dataEntries.length : record, offset: 0};
    }
    function array(node, bindings) {
        const table = bindings.get(arrayKey(nameOf(node)));
        if (!table || !table.shape || !table.values) refuse(node, 'requires a known dimensioned array');
        return table;
    }
    function slot(node, bindings) {
        const name = nameOf(node);
        if (node.indices) {
            const {shape, values} = array(node, bindings);
            if (shape.length !== node.indices.length) refuse(node, 'requires one index per array dimension');
            const offset = node.indices.reduce((base, index, axis) => {
                const n = integer(expr(index, bindings), index);
                if (n < 0 || n >= shape[axis]) refuse(index, 'array index is out of range');
                return base * shape[axis] + n;
            }, 0);
            return {get: () => typed(name, values[offset], node), set: value => { values[offset] = typed(name, value, node); }};
        }
        return {
            get(returnTarget = false) {
                if (bindings.has(name)) return typed(name, bindings.get(name), node);
                if (name === '@%') return 0x90A;
                if (returnTarget || staticInteger(name)) return zero(name);
                refuse(node, 'requires a known value for ' + name);
            },
            set(value, returnTarget = false) {
                bindings.set(name, typed(name, value, node));
            }
        };
    }
    function binary(op, a, b, node) {
        if (op === '+' && typeof a === 'string' && typeof b === 'string') return text(a + b, node);
        if (['=', '<>', '<', '>', '<=', '>='].includes(op)) {
            if (typeof a !== typeof b) refuse(node, 'requires matching comparison operand types');
            return {'=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b}[op] ? -1 : 0;
        }
        const x = numeric(a, node), y = numeric(b, node);
        switch (op) {
        case '+': return numeric(x + y, node);
        case '-': return numeric(x - y, node);
        case '*': return numeric(x * y, node);
        case '/': return numeric(x / y, node);
        case '^': return numeric(x ** y, node);
        case 'DIV': case 'MOD': {
            const left = BigInt(Math.trunc(x)), right = BigInt(Math.trunc(y));
            if (!right) return refuse(node, 'division by zero');
            return Number(op === 'DIV' ? left / right : left % right);
        }
        case 'AND': return numeric(Number(BigInt(Math.trunc(x)) & BigInt(Math.trunc(y))), node);
        case 'OR': return numeric(Number(BigInt(Math.trunc(x)) | BigInt(Math.trunc(y))), node);
        case 'EOR': return numeric(Number(BigInt(Math.trunc(x)) ^ BigInt(Math.trunc(y))), node);
        case '<<': case '>>': case '>>>': {
            const shift = Math.trunc(y), value = BigInt(Math.trunc(x));
            const amount = BigInt(shift & 63);
            if (op === '<<') return shift > 63 ? 0 : Number(BigInt.asIntN(32, value << amount));
            if (op === '>>') return Number(value >> (shift > 63 ? 63n : amount));
            return shift > 63 ? 0 : shift === 0 ? Number(value) : Number(BigInt.asUintN(32, value) >> amount);
        }
        default: refuse(node, 'cannot specialize operator ' + op);
        }
    }
    function builtin(node, args, bindings) {
        const [a, b, c] = args;
        const int = n => integer(n, node), number = n => numeric(n, node), str = s => text(s, node);
        switch (node.name) {
        case 'LEN': return str(a).length;
        case 'ASC': return str(a).length ? a.charCodeAt(0) : -1;
        case 'CHR$': return String.fromCharCode(int(a) & 255);
        case 'LEFT$': { const s = str(a), n = b === undefined ? s.length - 1 : int(b); return n < 0 ? s : s.slice(0, n); }
        case 'RIGHT$': { const s = str(a), n = b === undefined ? 1 : int(b); return n < 0 ? s : s.slice(Math.max(0, s.length - n)); }
        case 'MID$': {
            const s = str(a), start = Math.max(0, int(b) - 1), n = c === undefined ? -1 : int(c);
            return s.slice(start, n < 0 ? undefined : start + n);
        }
        case 'INSTR': {
            const s = str(a), needle = str(b);
            return needle ? s.indexOf(needle, Math.max(0, (c === undefined ? 1 : int(c)) - 1)) + 1 : 0;
        }
        case 'STRING$': {
            const n = Math.max(0, int(a)), s = str(b);
            if (n * s.length > maxString) refuse(node, 'specialized string exceeds 1024 bytes');
            return s ? s.repeat(n) : '';
        }
        case 'STR$': {
            const format = bindings.has('@%') ? int(bindings.get('@%')) : 0x90A;
            if (node.hex) {
                const n = int(a);
                if (n < -2147483648 || n > 2147483647) refuse(node, 'STR$ hexadecimal value is out of range');
                return (n >>> 0).toString(16).toUpperCase();
            }
            const result = numberText(number(a), format & 0xFF000000 ? format & 0xFFFF00 : 0x900);
            if (result === undefined) refuse(node, 'cannot specialize this STR$ format');
            return result;
        }
        case 'VAL': {
            const match = /^ *[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?/.exec(str(a));
            return number(match ? Number(match[0]) : 0);
        }
        case 'ABS': return Math.abs(number(a));
        case 'SGN': return Math.sign(number(a));
        case 'INT': return Math.floor(number(a));
        case 'SQR': return number(Math.sqrt(number(a)));
        case 'SIN': return Math.sin(number(a));
        case 'COS': return Math.cos(number(a));
        case 'TAN': return number(Math.tan(number(a)));
        case 'ASN': return number(Math.asin(number(a)));
        case 'ACS': return number(Math.acos(number(a)));
        case 'ATN': return Math.atan(number(a));
        case 'LN': return number(Math.log(number(a)));
        case 'LOG': return number(Math.log10(number(a)));
        case 'EXP': return number(Math.exp(number(a)));
        case 'RAD': return number(a) * (Math.PI / 180);
        case 'DEG': return number(number(a) * (180 / Math.PI));
        default: refuse(node, 'cannot specialize ' + node.name);
        }
    }
    function expr(node, bindings) {
        charge(node);
        switch (node.kind) {
        case 'number': return numeric(Number(node.value), node);
        case 'string': return text(node.value, node);
        case 'variable': return slot(node, bindings).get();
        case 'constant':
            if (node.value === 'TRUE') return -1;
            if (node.value === 'FALSE') return 0;
            if (node.value === 'PI') return Math.PI;
            return refuse(node, 'cannot specialize ' + node.value);
        case 'unary': {
            const value = expr(node.value, bindings);
            if (node.op === 'NOT') return numeric(Number(~BigInt(integer(value, node))), node);
            if (node.op === '+' || node.op === '-') return numeric(value, node) * (node.op === '-' ? -1 : 1);
            return refuse(node, 'cannot specialize unary ' + node.op);
        }
        case 'binary': return binary(node.op, expr(node.left, bindings), expr(node.right, bindings), node);
        case 'builtin': return builtin(node, node.args.map(arg => expr(arg, bindings)), bindings);
        case 'call': return invoke(node, bindings);
        case 'array-query': {
            const table = array(node.variable, bindings);
            if (!node.axis) return table.shape.length;
            const axis = integer(expr(node.axis, bindings), node.axis) - 1;
            if (!(axis >= 0 && axis < table.shape.length)) refuse(node, 'array dimension is out of range');
            return table.shape[axis] - 1;
        }
        case 'array-reduce': {
            const {values} = array(node.variable, bindings);
            charge(node, values.length);
            if (node.name === 'SUMLEN') return values.reduce((sum, v) => sum + text(v, node).length, 0);
            if (node.name === 'MOD') return Math.sqrt(values.reduce((sum, v) => binary('+', sum, binary('*', v, v, node), node), 0));
            if (node.name === 'SUM') return values.reduce((sum, v) => binary('+', sum, v, node), zero(node.variable.name));
            return refuse(node, 'cannot specialize array reduction ' + node.name);
        }
        default: return refuse(node, 'cannot specialize expression ' + node.kind);
        }
    }
    function invoke(node, bindings) {
        const def = routines.get(routineKey(node));
        if (!def || def.params.length !== node.args.length) refuse(node, 'requires a matching routine definition');
        if (depth >= maxDepth) refuse(node, 'routine specialization exceeds its call depth limit');
        const outputs = [];
        const args = def.params.map((p, index) => {
            const arg = node.args[index];
            if (p.struct || p.structArray) refuse(p, 'cannot specialize structure parameters');
            if (p.array) {
                const name = nameOf(arg);
                if (arg.indices?.length !== 0 ||
                    p.name.match(/(?:[$&]|%%?)$/)?.[0] !== name.match(/(?:[$&]|%%?)$/)?.[0])
                    refuse(arg, 'requires a matching whole-array argument');
                if (p.returnParameter) {
                    const key = arrayKey(name);
                    outputs.push({name: arrayKey(p.name), target: {set(value) {
                        if (!value) refuse(arg, 'RETURN array needs a dimension');
                        bindings.set(key, value);
                    }}});
                    return bindings.get(key) ?? null;
                }
                return array(arg, bindings);
            }
            if (p.returnParameter) {
                const target = slot(arg, bindings);
                outputs.push({name: p.name, target});
                return typed(p.name, target.get(true), p);
            }
            return typed(p.name, expr(arg, bindings), p);
        });
        const unwind = [];
        function defer(undo) {
            if (unwind.length >= maxLocals) refuse(node, 'routine specialization exceeds its local binding limit');
            unwind.push(undo);
        }
        function bind(key, value) {
            const existed = bindings.has(key), prior = bindings.get(key);
            defer(() => {
                if (existed) bindings.set(key, prior);
                else bindings.delete(key);
            });
            bindings.set(key, value);
        }
        let complete = false;
        const frame = {
            local: bind,
            localData() {
                const prior = dataCursor;
                defer(() => { dataCursor = prior; });
            },
            private(s) {
                const site = privateSites.get(s) ?? {active: false, values: s.variables.map(v => v.indices ? null : zero(nameOf(v)))};
                if (site.active) return;
                const keys = s.variables.map(v => v.indices ? arrayKey(nameOf(v)) : nameOf(v));
                if (new Set(keys).size !== keys.length) refuse(s, 'PRIVATE requires distinct bindings');
                if (unwind.length + keys.length + 1 > maxLocals)
                    refuse(s, 'routine specialization exceeds its local binding limit');
                privateSites.set(s, site);
                site.active = true;
                keys.forEach((key, index) => bind(key, site.values[index]));
                defer(() => {
                    if (complete) site.values = keys.map(key => bindings.get(key));
                    site.active = false;
                });
            }
        };
        let result, returned;
        depth++;
        try {
            def.params.forEach((p, i) => bind(p.array ? arrayKey(p.name) : p.name, args[i]));
            result = block(def.body, bindings, frame);
            returned = outputs.map(({name}) => bindings.get(name));
            complete = true;
        } finally {
            for (let i = unwind.length - 1; i >= 0; i--) unwind[i]();
            depth--;
        }
        if (result?.kind === 'exit' || result?.kind === 'next-clause') refuse(node, 'unexpected control transfer in routine');
        outputs.forEach(({target}, index) => target.set(returned[index], true));
        if (node.kind === 'call') {
            if (result?.kind !== 'return' || result.value === undefined) refuse(node, 'function requires a result');
            return result.value;
        }
    }
    const truth = (node, bindings) => integer(expr(node, bindings), node) !== 0;
    const matchesExit = (flow, loop) => flow?.kind === 'exit' && flow.loop === loop.kind &&
        (!flow.variable || flow.variable.name === loop.variable?.name);
    function block(body, bindings, frame) {
        for (const s of body) {
            const flow = statement(s, bindings, frame);
            if (flow) return flow;
        }
    }
    function arrayAssignment(s, bindings) {
        const table = array(s.variable, bindings), name = s.variable.name;
        const count = table.values.length;
        charge(s, count);
        const scalar = (value, op, firstOnly, staged) => staged.map((v, i) => firstOnly && i ? v :
            typed(name, op === '=' ? value : binary(op, v, value, s), s));
        let values = [], operation = '=';
        if (s.kind === 'array-assign') {
            values = s.values.slice(0, count).map(v => typed(name, expr(v, bindings), s));
            if (values.length === 1) values = Array(count).fill(values[0]);
        } else {
            operation = s.op === '=' ? '=' : s.op.slice(0, -1);
            values = Array(count).fill(zero(name));
            for (const op of s.operations) {
                charge(s, count);
                if (op.op === '.') {
                    const left = array(op.left, bindings), right = array(op.right, bindings);
                    const inner = left.shape.at(-1), rows = left.shape.length === 1 ? 1 : left.shape[0];
                    const cols = right.shape[1] ?? 1;
                    if (left.shape.length > 2 || right.shape.length > 2 || inner !== right.shape[0] || rows * cols !== count)
                        refuse(s, 'requires conformable matrix dimensions');
                    charge(s, count * inner);
                    values = values.map((_, i) => {
                        let sum = 0;
                        for (let k = 0; k < inner; k++) {
                            const product = binary('*', left.values[Math.floor(i / cols) * inner + k], right.values[k * cols + i % cols], s);
                            sum = binary('+', sum, product, s);
                        }
                        return typed(name, sum, s);
                    });
                } else if (op.array) {
                    const rhs = array(op.array, bindings).values;
                    if (rhs.length !== count) refuse(s, 'array operands need equal element counts');
                    values = values.map((v, i) => typed(name, op.op === '=' ? rhs[i] : binary(op.op, v, rhs[i], s), s));
                } else values = scalar(expr(op.value, bindings), op.op, op.firstOnly, values);
            }
            if (s.values.length) {
                values = [values[0], ...s.values.slice(0, count - 1).map(v => typed(name, expr(v, bindings), s))];
            }
        }
        values.forEach((v, i) => { table.values[i] = typed(name, operation === '=' ? v : binary(operation, table.values[i], v, s), s); });
    }
    function statement(s, bindings, frame) {
        charge(s);
        switch (s.kind) {
        case 'noop': return;
        case 'vdu-plot': case 'vdu-gcol':
            if (onPlot) {
                const args = s.kind === 'vdu-plot' ? [s.k, s.x, s.y] : s.args;
                onPlot(s, args.map(arg => integer(expr(arg, bindings), arg)));
                return;
            }
            return refuse(s, 'cannot specialize statement ' + s.kind);
        case 'print':
            if (onPrint) { onPrint(s, bindings); return; }
            return refuse(s, 'cannot specialize PRINT');
        case 'on-error':
            // A local handler cannot affect this path unless a fault occurs.
            // Static failures still abort specialization at the fault site.
            if (s.isLocal && frame) return;
            return refuse(s, 'cannot specialize a global error handler');
        case 'read':
            for (const variable of s.variables) readData(variable, bindings);
            return;
        case 'restore': case 'restore-relative': restoreData(s, bindings); return;
        case 'local':
            if (!frame) return refuse(s, 'LOCAL requires a routine');
            for (const v of s.variables) {
                if (v.kind === 'local-data') { frame.localData(); continue; }
                const name = nameOf(v);
                if (v.indices?.length) refuse(v, 'LOCAL arrays require empty ()');
                frame.local(v.indices ? arrayKey(name) : name, v.indices ? null : zero(name));
            }
            return;
        case 'private':
            if (!frame || frame.inLoop) return refuse(s, 'PRIVATE requires an active routine outside loops');
            frame.private(s);
            return;
        case 'dim':
            for (const v of s.variables) {
                const key = arrayKey(nameOf(v));
                if (!v.indices?.length || v.indices.length > 4 || (depth && !bindings.has(key)))
                    refuse(v, 'requires an array with known scope and dimensions');
                const shape = v.indices.map(n => integer(expr(n, bindings), n) + 1);
                const prior = bindings.get(key);
                if (prior) {
                    if (shape.length !== prior.shape.length || shape.some((n, i) => n !== prior.shape[i]))
                        refuse(v, 'repeated DIM requires the original array shape');
                    continue;
                }
                const size = shape.reduce((a, b) => a * b, 1);
                if (shape.some(n => n < 1) || size > maxCells) refuse(v, 'specialized array exceeds its bounds or size limit');
                charge(v, size);
                bindings.set(key, {shape, values: Array(size).fill(zero(v.name))});
            }
            return;
        case 'array-assign': case 'array-expression-assign': arrayAssignment(s, bindings); return;
        case 'assign': {
            const target = slot(s.variable, bindings);
            const value = expr(s.value, bindings);
            target.set(s.op === '=' ? value : binary(s.op.slice(0, -1), target.get(), value, s));
            return;
        }
        case 'swap': {
            const left = slot(s.left, bindings), right = slot(s.right, bindings);
            const a = left.get(), b = right.get();
            left.set(b);
            right.set(a);
            return;
        }
        case 'procedure': invoke(s, bindings); return;
        case 'return': return {kind: 'return', value: s.value ? expr(s.value, bindings) : undefined};
        case 'exit': return s;
        case 'if': {
            const take = truth(s.condition, bindings);
            return block(take || s.physicalEmptyThen ? s.yes : s.no, bindings, frame);
        }
        case 'inline-if': {
            for (const clause of s.clauses) {
                const flow = block(clause, bindings, frame);
                if (flow?.kind !== 'next-clause') return flow;
                const last = clause.at(-1);
                if (s.clauses.length === 1 && last.kind === 'if' && last.block && !last.physicalEmptyThen)
                    return block(last.no, bindings, frame);
            }
            return;
        }
        case 'inline-if-guard': return truth(s.condition, bindings) ? undefined : {kind: 'next-clause'};
        case 'case': {
            const value = expr(s.value, bindings);
            for (const branch of s.branches) {
                if (branch.values.some(v => binary('=', value, expr(v, bindings), v)))
                    return block(branch.body, bindings, frame);
            }
            return block(s.otherwise, bindings, frame);
        }
        case 'for': {
            const target = slot(s.variable, bindings);
            target.set(expr(s.start, bindings));
            const end = numeric(expr(s.end, bindings), s.end), step = numeric(expr(s.step, bindings), s.step);
            if (!step) refuse(s, 'FOR requires a nonzero step');
            const loopFrame = frame && {...frame, inLoop: true};
            while (true) {
                charge(s);
                const flow = block(s.body, bindings, loopFrame);
                if (matchesExit(flow, s)) return;
                if (flow) return flow;
                const next = binary('+', target.get(), step, s);
                target.set(next);
                if (step > 0 ? next > end : next < end) return;
            }
        }
        case 'while': case 'repeat': {
            const loopFrame = frame && {...frame, inLoop: true};
            while (s.kind === 'repeat' || truth(s.condition, bindings)) {
                charge(s);
                const flow = block(s.body, bindings, loopFrame);
                if (matchesExit(flow, s)) return;
                if (flow) return flow;
                if (s.kind === 'repeat' && truth(s.condition, bindings)) return;
            }
            return;
        }
        default: return refuse(s, 'cannot specialize statement ' + s.kind);
        }
    }
    return {expr, statement};
}
