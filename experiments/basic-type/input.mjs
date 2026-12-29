// SPDX-License-Identifier: BSD-3-Clause
import {body, scalar, ascii, sourceLine, sequence, variable, num, str, binary, add, sub,
    cell, builtin, assign, branch, print, matches} from './patterns.mjs';
import target from './target.json' with {type: 'json'};

// A standalone layout has no keyboard. Bind supplied records before lowering,
// keeping the prompt and the arithmetic that uses the values in the export.
export function bindInput(parsed, input, refuse) {
    const statements = body(parsed.main);
    if (!statements.some(s => s.kind === 'input' || s.kind === 'repeat' && body(s.body).some(n => n.kind === 'input'))) return;
    const records = input.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    let cursor = 0;
    function read(node, limit) {
        const record = records[cursor++];
        if (!record?.trim()) refuse(node, 'Supply one line of program input for each INPUT');
        const fields = record.split(',').map(s => s.trim());
        if (fields.length !== node.variables.length || fields.some(s => !/^\d+$/.test(s) || +s > limit))
            refuse(node, 'INPUT needs ' + node.variables.length + ' comma-separated integers from 0 to ' + limit);
        return fields.map(Number);
    }
    const calendar = weekday(statements, read, refuse);
    if (calendar) return calendar;
    // Only unconditional, straight-line INPUT statements have a fixed
    // correspondence to input records. Nested reads are left unsupported.
    if (!statements.some(s => s.kind === 'input')) return;
    parsed.main = parsed.main.flatMap(s => {
        if (s.kind !== 'input') return [s];
        const items = [...s.items], prompt = items[0]?.kind === 'prompt' ? ascii(items.shift().value) : '';
        if (s.lineMode || prompt === undefined || !s.variables.length || items.length !== s.variables.length ||
            items.some((v, i) => v.kind !== 'variable' || !matches(v.variable, s.variables[i]) ||
                !/^[a-z_]\w*%?$/i.test(scalar(v.variable) ?? '')))
            refuse(s, 'Font INPUT supports numeric variables with an optional leading prompt');
        const numbers = read(s, target.maxValue);
        const text = prompt + (items[0].question ? '? ' : '');
        return [{...print({...str(text), t: s.t}), t: s.t, lineEntry: s.lineEntry},
            ...s.variables.map((v, i) => ({...assign(v, {kind: 'number', value: String(numbers[i]), t: s.t}), t: s.t}))];
    });
}

// Match the complete calendar calculation, including the two different
// century adjustments. Month and weekday labels come from the program.
function weekday(main, read, refuse) {
    const [dim, load, repeat, years, calc, remainder, date, select] = main;
    if (main.length !== 9 || repeat.kind !== 'repeat' || select.kind !== 'case' || load.kind !== 'array-assign') return;
    const request = body(repeat.body)[0], names = request?.variables?.map(scalar) ?? [];
    const months = load.variable.name, labels = load.values.map(ascii);
    const prompt = ascii(request?.items?.[0]?.value), factor = scalar(remainder.value?.left), day = scalar(select.value);
    const days = select.branches.map(b => ascii(body(b.body)[0]?.items?.[0]?.value));
    const printable = s => s && !s.includes('"') && s.length <= 48;
    if (names.length !== 3 || !names.every(n => n?.endsWith('%')) || !months.endsWith('$') ||
        !factor || !day || new Set([...names, months, factor, day]).size !== 6 || !printable(prompt) ||
        labels.length !== 13 || !labels.slice(1).every(printable) || days.length !== 7 || !days.every(printable)) return;
    const [d, m, y] = names.map(variable), f = variable(factor);
    const mul = (a, b) => binary('*', a, b), div = (a, b) => binary('DIV', a, num(b));
    const ratio = (a, b) => binary('/', a, num(b)), floor = a => builtin('INT', a);
    const range = (v, max) => [binary('>=', v, num(1)), binary('<=', v, num(max))];
    const valid = [...range(d, 31), ...range(m, 12)].reduce((a, b) => binary('AND', a, b));
    const previous = sub(y, num(1)), base = add(add(mul(num(365), y), d), mul(num(31), sub(m, num(1))));
    const correction = v => floor(mul(num(0.75), v));
    const winter = sub(add(base, div(previous, 4)), correction(floor(add(ratio(previous, 100), num(1)))));
    const offset = floor(add(mul(num(0.4), m), num(2.3)));
    const summer = sub(add(sub(base, offset), floor(ratio(y, 4))), correction(add(div(y, 100), num(1))));
    const field = value => [{kind: 'value', value}, {kind: 'semicolon'}];
    if (years.kind !== 'if' || years.sharedEndif || body(years.yes)[0]?.kind !== 'inline-if') return;
    if (!matches(main, [
        {kind: 'dim', variables: [cell(months, num(12))]},
        {kind: 'array-assign', variable: {kind: 'variable', name: months, indices: []}},
        {kind: 'repeat', condition: valid, body: sequence({kind: 'input', lineMode: false,
            items: [{kind: 'prompt', value: str(prompt)}, ...[d, m, y].map(variable => ({kind: 'variable', variable, question: false}))]})},
        {condition: binary('<=', y, num(99)), yes: sequence(
            branch(binary('<', y, num(70)), [assign(y, num(2000), '+=')], [assign(y, num(1900), '+=')])
        ), no: sequence()},
        branch(binary('<', m, num(3)), [assign(f, winter)], [assign(f, summer)]),
        assign(variable(day), sub(f, mul(div(f, 7), num(7)))),
        {kind: 'print', items: [cell(months, m), str(' '), d, str(', '), y, str(' is a ')].flatMap(field)},
        {kind: 'case', value: variable(day), branches: days.map((name, i) =>
            ({values: [num(i)], body: sequence(print(str(name)))})), otherwise: []},
        {kind: 'end'},
    ])) return;

    const instructions = [], lines = [];
    function emit(node, ...steps) {
        for (const step of steps) { instructions.push(step); lines.push(sourceLine(node)); }
    }
    let dd, mm, yy;
    do {
        if (lines.length >= target.rows - 1) refuse(request, 'Too many input attempts for one screen');
        [dd, mm, yy] = read(request, 9999);
        emit(request, 'PRINT "' + prompt + '"');
    } while (dd < 1 || dd > 31 || mm < 1 || mm > 12);
    // The front end marks trailing whitespace after THEN as a physical
    // empty statement. In that form the following year adjustment always runs.
    if (years.physicalEmptyThen || yy <= 99) yy += yy < 70 ? 2000 : 1900;
    if (yy > 9999) refuse(request, 'Expanded year must fit four digits');
    const early = mm < 3, adjusted = yy - Number(early);
    // Work modulo seven. 365 ≡ 1, 31 ≡ 3 and a century plus its 25 leap
    // days contributes 125 ≡ 6. The bias of 84 keeps subtraction unsigned.
    emit(request, 'A=' + dd, 'B=' + mm, 'C=' + Math.floor(adjusted / 100), 'Y=' + adjusted % 100);
    // floor(3*(C+1)/4) = C - floor(C/4), avoiding overflow for C >= 85.
    emit(calc, 'I=C MOD 7', 'I=I*6', 'J=Y MOD 7', 'S=Y DIV 4', 'S=S+J+I+A+84',
        'T=B-1', 'S=S+T*3', 'T=C DIV 4', 'T=C-T', 'S=S-T');
    if (early) emit(calc, 'S=S+1');
    else emit(calc, 'T=B*4+23', 'S=S-T DIV 10');
    emit(remainder, 'X=S MOD 7');
    emit(date, 'PRINT "' + labels[mm] + ' ";A;", ' + yy + ' is a ";');
    days.forEach((name, i) => emit(select, 'IF X=' + i + ' THEN', 'PRINT "' + name + '"', 'ENDIF'));
    return {program: instructions.join(target.separator), lines, needsScreen: false};
}
