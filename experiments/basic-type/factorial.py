"""Decimal multiplication for bounded factorial calls."""

from math import factorial as integer_factorial

DIGITS = 7


def generate(glyph, define, lookup, base, maximum):
    assert integer_factorial(maximum) < 10 ** DIGITS
    states = [glyph(f'factorialCall{n}') for n in range(maximum + 1)]
    arguments = [glyph(f'factorialArgument{n}') for n in range(maximum + 1)]
    lead = glyph('factorialLead')
    blank = glyph('factorialBlank')
    slots = [glyph(f'factorialSlot{k}') for k in range(DIGITS)]
    output = [glyph(f'factorialInk{digit}') for digit in range(10)]
    banks = [[[
        glyph(f'factorialDigit{bank}_{carry}_{digit}') for digit in range(10)
    ] for carry in range(maximum)] for bank in range(2)]
    for bank, rows in enumerate(banks):
        for carry, cells in enumerate(rows):
            define(f'factorialCarry{bank}_{carry}', cells)
        for digit in range(10):
            define(f'factorialValue{bank}_{digit}', [row[digit] for row in rows])
    digits = [name for bank in banks for row in bank for name in row]
    define('factorialMath', digits)
    define('factorialArguments', arguments)
    define('factorialSlots', slots)
    define('factorialInk', output)

    def run(name, rules):
        lookup(name, rules, phase='compact')

    place = ' '.join(reversed(slots))
    initial = ' '.join([banks[0][0][1]] + [banks[0][0][0]] * (DIGITS - 1))
    run('factorialOpen', [f'sub {state} by {lead} {place} {arg} {initial};'
                          for state, arg in zip(states, arguments)])
    for factor in range(2, maximum + 1):
        old, fresh = (factor - 2) % 2, (factor - 1) % 2
        allowed = '[' + ' '.join(arguments[factor:]) + ']'
        rules = []
        # The argument admits each multiplication. Only the first digit
        # reads it directly. Later digits consume the newly computed carry.
        for digit in range(10):
            source = f"@factorialValue{old}_{digit}'"
            for carry in range(factor):
                result, remainder = divmod(digit * factor + carry, 10)
                out = banks[fresh][result][remainder]
                rules.append(f'sub @factorialCarry{fresh}_{carry} {source} by {out};')
            carry, remainder = divmod(digit * factor, 10)
            rules.append(f'sub {allowed} {source} by {banks[fresh][carry][remainder]};')
        run(f'factorialMultiply{factor}', rules)

    places = []
    for k in range(DIGITS):
        row = [glyph(f'factorialPlace{k}_{digit}') for digit in range(10)]
        places.append(row)
        define(f'factorialPlace{k}', row)
        lookup(f'factorialTag{k}', [
            f'sub {name} by {row[digit]};'
            for bank in banks for carry in bank for digit, name in enumerate(carry)
        ], phase=None)
    run('factorialTagResult', ["sub @factorialArguments' " + ' '.join(
        f"@factorialMath' lookup factorialTag{k}" for k in range(DIGITS)
    ) + ';'])
    for digit, name in enumerate(output):
        lookup(f'factorialWrite{digit}', [f'sub @factorialSlots by {name};'], phase=None)
    for k in reversed(range(DIGITS)):
        run(f'factorialCopy{k}', [
            f"sub {slots[k]}' lookup factorialWrite{digit} " + '@factorialSlots ' * k + '@factorialArguments ' +
            ''.join(f'@factorialPlace{j} ' for j in range(k)) + f'{cell};'
            for digit, cell in enumerate(places[k])
        ])
    run('factorialTrim', [f"sub [{lead} {blank}] {output[0]}' @factorialInk by {blank};"])
    define('factorialPaper', [f'paperQ{48 + digit}' for digit in range(10)])
    scratch = ' '.join(f'@factorialPlace{k}' for k in range(DIGITS))
    run('factorialOutput', [
        'sub @factorialInk by @factorialPaper;',
        'sub @factorialArguments by paperEol;',
        f'sub [{lead} {blank} {scratch}] by erased;',
    ])
    return {base + n: state for n, state in enumerate(states)}
