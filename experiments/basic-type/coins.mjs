// SPDX-License-Identifier: BSD-3-Clause
import {body, n, sourceLine, sequence, variable, num, binary, add, sub, cell, extent, assign,
    loop, branch, matches} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

const zero = num(0), one = num(1);
const whole = name => ({kind: 'variable', name, indices: []});
const product = (a, b) => binary('*', a, b);
const guard = condition => ({kind: 'inline-if-guard', condition});
const both = (a, b, step) => ({kind: 'inline-if', clauses: [[guard(a), guard(b), step]]});

// A circular buffer stores one row per subtotal and one column per coin.
// Check wraparound and the exclusion/inclusion recurrence before replacing
// this implementation with the equivalent split sum.
function circular(fn) {
    if (!fn.name.startsWith('FN') || fn.params.some(p => p.returnParameter)) return false;
    const [total, cap, coin, i, count, pos, prev, amount] =
        ['sum%', 'C%', 'D%', 'I%', 'N%', 'P%', 'Q%', 'S%'].map(variable);
    const table = index => cell('table', index), value = cell('coins%', i);
    const all = steps => loop(i, zero, sub(count, one), steps);
    return matches(fn, {params: [total, {...whole('coins%'), array: true}], body: sequence(
        {kind: 'local', variables: [cap, coin, i, count, pos, prev, amount, whole('table')]},
        assign(cap, zero), assign(count, add(extent('coins%'), one)),
        all([assign(coin, value), both(binary('<=', coin, total), binary('>=', coin, cap),
            assign(cap, add(coin, one)))]),
        assign(cap, count, '*='), {kind: 'dim', variables: [table(sub(cap, one))]},
        all([assign(table(i), one)]), assign(pos, count),
        loop(amount, one, total, [all([
            both(binary('=', i, zero), binary('>=', pos, cap), assign(pos, zero)),
            branch(binary('<=', value, amount), [
                assign(prev, sub(pos, product(value, count))),
                branch(binary('>=', prev, zero), [assign(table(pos), table(prev))],
                    [assign(table(pos), table(add(prev, cap)))]),
            ]),
            branch(i, [assign(table(pos), table(sub(pos, one)), '+=')]), assign(pos, one, '+='),
        ])]), {kind: 'return', value: table(sub(pos, one))}
    )});
}

function direct(rows) {
    if (rows.length !== 6 || rows[2].kind !== 'array-assign') return;
    const [amount, i, v] = ['amount%', 'i%', 'v%'].map(variable);
    const coins = rows[2].values.map(n), total = n(rows[0].value);
    const coin = cell('coin%', i), ways = index => cell('ways', index);
    if (!total || coins.some(c => !(c <= total)) || !matches(rows, [
        assign(amount, num(total)),
        {kind: 'dim', variables: [cell('coin%', num(coins.length - 1)), ways(amount)]},
        {kind: 'array-assign', variable: whole('coin%')}, assign(ways(zero), one),
        loop(i, zero, extent('coin%'), [loop(v, coin, amount, [
            assign(ways(v), ways(sub(v, coin)), '+=')])]),
        {kind: 'print', items: [{kind: 'value', value: ways(amount)}, {kind: 'value'}]},
    ])) return;
    return [{coins, total, print: rows[5]}];
}

function calls(rows, fn) {
    if (rows.at(-1)?.kind !== 'end' || !circular(fn)) return;
    const arrays = new Set(), jobs = [];
    let name, coins;
    for (let k = 0; k < rows.length - 1; k++) {
        const s = rows[k];
        if (s.kind === 'dim') {
            const load = rows[++k];
            name = s.variables[0]?.name;
            if (!name?.endsWith('%') || arrays.has(name) ||
                !matches(load, {kind: 'array-assign', variable: whole(name)})) return;
            arrays.add(name);
            coins = load.values.map(n);
            if (!matches(s, {kind: 'dim', variables: [cell(name, num(coins.length - 1))]})) return;
        } else {
            const total = n(s.items?.[0]?.value?.args?.[0]);
            if (!coins || !total || !matches(s, {kind: 'print', items: [
                {kind: 'value', value: {kind: 'call', name: fn.name, args: [num(total),
                    {kind: 'array-ref', name, indices: []}]}}, {kind: 'value'}]})) return;
            jobs.push({coins, total, print: s});
        }
    }
    return jobs;
}

function ways(coins, total) {
    const counts = Array(total + 1).fill(0);
    counts[0] = 1;
    for (const coin of coins) for (let s = coin; s <= total; s++)
        counts[s] += counts[s - coin];
    return counts;
}

// Every combination splits uniquely into its small-coin and large-coin
// parts. The compiler builds separate tables. WIDE multiplies the counts
// at complementary subtotals and sums them, carrying at 100,000.
function emitCount({coins, total, print}, emit) {
    const suffix = print.items[1].value;
    if (suffix?.kind !== 'string' || /[^ -~£]|"/.test(suffix.value) || suffix.value.length > 80 ||
        total > 1000 || coins.length < 2 || coins.length > 8 || coins[0] !== 1 ||
        coins.some((c, i) => !c || c > 1000 || (i && c <= coins[i - 1]))) return false;
    const active = coins.filter(c => c <= total);
    for (let split = 1; split < active.length; split++) {
        const right = ways(active.slice(split), total);
        const work = right.reduce((a, b) => a + b, 0);
        if (work > 80) continue;
        const left = ways(active.slice(0, split), total);
        const base = 100000;
        let maxHigh = 0;
        emit('A=0', 'B=0');
        for (const [s, count] of right.entries()) {
            if (!count) continue;
            const value = left[total - s];
            if (!Number.isSafeInteger(value) || value >= 1e9) return false;
            const hi = Math.floor(value / base), lo = value % base;
            maxHigh = Math.max(maxHigh, hi);
            function accumulate(register, term) {
                if (!term) return;
                emit('C=' + term);
                if (count > 1) emit('FOR I=1 TO ' + count);
                emit(register + '=' + register + '+C');
                if (count > 1) emit('NEXT I');
            }
            accumulate('A', lo);
            accumulate('B', hi);
        }
        // At most 80 products of a five-digit low part fit register A.
        // Bound the high part without computing the answer on the host.
        if (!maxHigh) emit('PRINT ,A;');
        else {
            if ((maxHigh + 1) * work >= base) return false;
            emit('C=' + base, 'FOR I=1 TO ' + work, 'A=A-C', 'IF A<0 THEN',
                'A=A+C', 'ELSE', 'B=B+1', 'ENDIF', 'NEXT I', 'MA=A', 'A=B');
            field(' ');
            emit('A=MA');
            field('0');
        }
        function field(pad) {
            emit('B=10', 'FOR I=1 TO 4', 'A=A-B', 'IF A<0 THEN', 'PRINT "' + pad + '";',
                'ENDIF', 'A=A+B', 'C=B', 'B=B+B', 'B=B+B', 'B=B+C', 'B=B+B', 'NEXT I', 'PRINT ;A;');
        }
        emit(suffix.value ? 'PRINT "' + suffix.value + '"' : 'PRINT');
        return true;
    }
    return false;
}

export function compileCoins({main, parser}) {
    const rows = body(main);
    const jobs = !parser.definitions.length ? direct(rows) :
        parser.definitions.length === 1 && rows[0]?.kind === 'dim' && calls(rows, parser.definitions[0]);
    if (!jobs?.length || jobs.length > 8) return;
    const code = [], lines = [];
    for (const job of jobs) {
        if (!emitCount(job, (...steps) => code.push(...steps)) || code.length > 750) return;
        while (lines.length < code.length) lines.push(sourceLine(job.print));
    }
    return {program: 'WIDE:' + code.join(target.separator), lines, wide: true};
}
