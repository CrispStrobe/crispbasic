"""Compact PRINT rows with integer products and delimited text fields."""

from itertools import combinations_with_replacement, product
from math import isqrt, sqrt


def generate(glyph, define, lookup, base):
    cmap = {base + c - 32: f'paperQ{c}' for c in range(32, 127)}
    cmap[base + 95] = 'paperEol'
    end = cmap[base + 96] = glyph('packedPrintEnd')
    cmap.update({base + 112 + n: f'paperV{n}' for n in range(16)})
    left = [glyph(f'productLeft{n}') for n in range(16)]
    right = [glyph(f'productRight{n}') for n in range(16)]
    cmap.update({base + 128 + n: name for n, name in enumerate(left + right)})
    lookup('packedProducts', [f'sub {a} {b} by paperV{x * y};'
                              for x, a in enumerate(left) for y, b in enumerate(right)], phase='compact')
    start = cmap[base + 160] = glyph('packedFieldStart')
    separator = cmap[base + 161] = glyph('packedFieldSeparator')
    pads = [glyph(f'packedFieldPad{n}') for n in range(1, 10)]
    define('packedFieldText', [f'paperQ{c}' for c in range(32, 127)])
    lookup('packedMeasure', [
        f"sub {start} " + '@packedFieldText ' * width + f"{separator}' by "
        + (pads[9 - width] if 0 < width < 10 else 'erased') + ';'
        for width in range(11)
    ], phase='compact')
    lookup('packedPad', [f"sub {pad} by " + ' '.join(['paperQ32'] * n) + ';'
                         for n, pad in enumerate(pads, 1)] +
           [f'sub {start} by erased;', f'sub {end} by tail;'], phase='compact')
    return cmap


def product_rows(glyph, lookup, base):
    # A row showing an operand and its product needs only one pair token.
    # The compiler supplies the two operands and the font forms the product.
    pairs = {(a, b): glyph(f'packedProductRow{a}_{b}') for a in range(16) for b in range(16)}
    lookup('packedProductRows', [f'sub {name} by paperV{a} paperQ32 paperV{a * b} paperEol;'
                                 for (a, b), name in pairs.items()], phase='compact')
    return {base + 16 * a + b: name for (a, b), name in pairs.items()}


def aligned_fields(glyph, define, lookup, group, base, maximum):
    """Measure literal fields, find a shared width and right-pad each one."""
    text = [glyph(f'alignText{c}') for c in range(32, 127)]
    start, end = glyph('alignStart'), glyph('alignEnd')
    lengths = [glyph(f'alignLength{n}') for n in range(maximum + 1)]
    widths = [glyph(f'alignWidth{n}') for n in range(maximum + 1)]
    pads = [glyph(f'alignPad{n}') for n in range(maximum + 1)]
    measured = [glyph(f'alignMeasured{n}') for n in range(maximum + 1)]
    define('alignText', text)
    define('alignWidths', widths)
    define('alignPaper', [f'paperQ{c}' for c in range(32, 127)])
    lookup('alignMeasure', [
        f"sub {start} " + '@alignText ' * n + f"{end}' by {tag};"
        for n, tag in enumerate(measured)
    ], ['@alignText', start, end], phase='compact')
    lookup('alignDuplicateLength', [
        f'sub {tag} by {length} {width};'
        for tag, length, width in zip(measured, lengths, widths)
    ], phase='compact')
    lookup('alignSuffixMax', [
        f"rsub {group(widths[:n])}' {widths[n]} by {widths[n]};"
        for n in range(1, maximum + 1)
    ], ['@alignWidths'], phase='compact')
    lookup('alignShareWidth', [
        f"sub {widths[n]} {group(widths[:n])}' by {widths[n]};"
        for n in range(1, maximum + 1)
    ], ['@alignWidths'], phase='compact')
    lookup('alignPadding', [
        f'sub {lengths[actual]} {widths[width]} by {pads[width - actual]};'
        for width in range(maximum + 1) for actual in range(width + 1)
    ], phase='compact')
    lookup('alignOutput', [
        'sub @alignText by @alignPaper;',
        f'sub [{start} {pads[0]}] by erased;',
        *[f'sub {pad} by ' + ' '.join(['paperQ32'] * n) + ';' for n, pad in enumerate(pads) if n],
    ], phase='compact')
    return dict(enumerate(text + [start, end], base))


def iban_rows(glyph, define, lookup, group, base):
    """Advance the modulo-97 remainder at each decimal digit."""
    digits = [glyph(f'ibanDigit{n}') for n in range(10)]
    remainders = [glyph(f'ibanRemainder{n}') for n in range(97)]
    supplied = [glyph(f'ibanSupplied{n}') for n in range(100)]
    text = [glyph(f'ibanDiagnostic{c}') for c in range(32, 127)]
    ink = [glyph(f'ibanInk{c}') for c in range(32, 127)]
    correct = glyph('ibanCorrect')
    incorrect = [glyph(f'ibanIncorrect{n}') for n in range(2, 99)]
    end = glyph('ibanDiagnosticEnd')
    tens, ones = glyph('ibanTens'), glyph('ibanOnes')
    for name, members in [('Supplied', supplied), ('Diagnostic', text), ('Ink', ink), ('Incorrect', incorrect),
                          ('Paper', [f'paperQ{c}' for c in range(32, 127)])]:
        define('iban' + name, members)
    lookup('ibanAdvance', [
        f'sub {state} {digit} by {remainders[(10 * n + d) % 97]};'
        for n, state in enumerate(remainders) for d, digit in enumerate(digits)
    ], phase='checksum')
    checks = [98 - (remainder * 100) % 97 for remainder in range(97)]
    lookup('ibanAccept', [f'sub {state} {supplied[check]} by {correct};'
                          for state, check in zip(remainders, checks)], phase='compact')
    lookup('ibanReject', [
        *[f'sub {state} by {incorrect[check - 2]};' for state, check in zip(remainders, checks)],
        'sub @ibanSupplied by erased;',
        f'sub {end} by {tens} {ones};',
    ], phase='compact')
    status = ['@ibanIncorrect', correct, 'paperEol']
    lookup('ibanWriteDiagnostic', [
        "sub [@ibanIncorrect @ibanInk] @ibanDiagnostic' by @ibanInk;",
    ], [*status, '@ibanInk', '@ibanDiagnostic'], phase='compact')
    for suffix, place, divisor in [('Tens', tens, 10), ('Ones', ones, 1)]:
        lookup('ibanWrite' + suffix, [
            f"sub {group(f for n, f in enumerate(incorrect, 2) if n // divisor % 10 == digit)} "
            f"{place}' by {'erased' if digit == 0 and divisor == 10 else f'paperQ{48 + digit}'};"
            for digit in range(10)
        ], [*status, place], phase='compact')
    lookup('ibanOutput', [
        'sub @ibanInk by @ibanPaper;',
        f'sub {correct} by paperQ32 paperQ32;',
        'sub @ibanIncorrect by paperQ105 paperQ110;',
        f'sub [@ibanDiagnostic {tens} {ones}] by erased;',
    ], phase='compact')
    return dict(enumerate(digits + [remainders[0]] + supplied + text + [end], base))


def partition_rows(glyph, define, lookup, base, limit):
    """Select ordered partitions by the multiplicities of each candidate."""
    tuple_space = limit ** limit
    counts_space = (limit + 1) ** limit
    counts_base = base + limit * limit * tuple_space
    cmap, profiles = {}, {}
    candidates, matches, outputs = [], [], []
    for groups in range(1, limit + 1):
        for size in range(1, limit + 1):
            tuple_base = base + ((groups - 1) * limit + size - 1) * tuple_space
            for assignment in product(range(groups), repeat=size):
                offset = 0
                for group in assignment:
                    offset = offset * limit + group
                key = tuple_base + offset
                counts = [assignment.count(group) for group in range(groups)]
                signature = (groups - 1) * counts_space + sum(
                    count * (limit + 1) ** i for i, count in enumerate(counts)
                )
                if signature not in profiles:
                    profiles[signature] = cmap[counts_base + signature] = glyph(f'partitionCounts{signature}')
                candidate = cmap[key] = glyph(f'partitionCandidate{key - base}')
                selected = glyph(f'partitionChosen{key - base}')
                candidates.append(candidate)
                matches.append(f'sub {profiles[signature]} {candidate} by {selected};')
                paper = []
                for group in range(groups):
                    paper.extend(['paperQ32', 'paperQ40', 'paperQ32'])
                    for position, assigned in enumerate(assignment, 1):
                        if assigned == group:
                            paper.extend([f'paperV{position}', 'paperQ32'])
                    paper.append('paperQ41')
                outputs.append(f'sub {selected} by ' + ' '.join(paper) + ' paperEol;')
    define('partitionCounts', list(profiles.values()))
    define('partitionCandidates', candidates)
    lookup('partitionSelect', matches, phase='compact')
    lookup('partitionOutput', outputs, phase='compact')
    lookup('partitionDiscard', ['sub [@partitionCounts @partitionCandidates] by erased;'], phase='compact')
    return cmap


def number_names(glyph, define, lookup, base, words):
    """Spell decimal groups and select punctuation from the remaining value."""
    chunks = [glyph(f'nameChunk{i}') for i in range(1000)]
    scales = [glyph(f'nameScale{i}') for i in range(1, 4)]
    define('nameNonzero', chunks[1:])
    define('nameUnitsLow', chunks[1:100])
    define('nameUnitsHigh', chunks[100:])
    zero = chunks[0]
    zero_word = glyph('nameZero')
    lookup('nameZeroValue', [
        f'sub {zero} {scales[2]} {zero} {scales[1]} {zero} {scales[0]} {zero} by {zero_word};',
    ], phase='compact')

    def paper(text):
        return ' '.join(f'paperQ{ord(c)}' for c in text)

    suffixes = (', ', ' and ', '  ')
    punctuation, output = [], [f'sub {zero_word} by {paper("zero")};']
    for rank, (scale, word) in enumerate(zip(scales, reversed(words[:3])), 1):
        comma, conjunction, exact = [glyph(f'nameScale{rank}Form{i}') for i in range(len(suffixes))]
        punctuation.append(f"sub {zero} {scale}' by erased;")
        # A nonzero group above the units is at least 1,000. Otherwise
        # the units group determines whether to use a comma or "and".
        skipped = ''
        for later in reversed(scales[:rank - 1]):
            punctuation.append(f"sub @nameNonzero {scale}'{skipped} @nameNonzero {later} by {comma};")
            skipped += f' {zero} {later}'
        for units, form in [('nameUnitsHigh', comma), ('nameUnitsLow', conjunction), (zero, exact)]:
            group = units if units == zero else '@' + units
            punctuation.append(f"sub @nameNonzero {scale}'{skipped} {group} by {form};")
        output.extend(f'sub {form} by {paper(word + suffix)};'
                      for form, suffix in zip([comma, conjunction, exact], suffixes))
    lookup('namePunctuation', punctuation, phase='compact')

    hundreds = [[glyph(f'nameHundred{i}Form{form}') for form in range(2)] for i in range(1, 10)]
    rests = [glyph(f'nameRest{i}') for i in range(1, 100)]
    units = ['one'] + list(reversed(words[12:]))
    tens = list(reversed(words[4:12]))
    split = [f'sub {zero} by erased;']
    for i, chunk in enumerate(chunks[1:], 1):
        hundred, rest = divmod(i, 100)
        parts = ([hundreds[hundred - 1][bool(rest)]] if hundred else []) + ([rests[rest - 1]] if rest else [])
        split.append(f'sub {chunk} by ' + ' '.join(parts) + ';')
    lookup('nameSplitHundreds', split, phase='compact')
    for digit, forms in enumerate(hundreds):
        prefix = units[digit] + ' ' + words[3]
        output.extend(f'sub {form} by {paper(prefix + suffix)};'
                      for form, suffix in zip(forms, suffixes[1:][::-1]))
    for i, rest in enumerate(rests, 1):
        if i < 20:
            text = units[i - 1] + ' '
        else:
            ten, unit = divmod(i, 10)
            text = tens[ten - 2] + ('-' + units[unit - 1] + ' ' if unit else '  ')
        output.append(f'sub {rest} by {paper(text)};')
    lookup('nameWords', output, phase='compact')
    return dict(enumerate(chunks + scales, base))


def cumulative_deviation(glyph, define, lookup, base, maximum_count, maximum_value):
    """Accumulate squared differences and print each prefix's deviation."""
    left = [glyph(f'deviationLeft{i}') for i in range(maximum_value + 1)]
    right = [glyph(f'deviationRight{i}') for i in range(maximum_value + 1)]
    differences = [glyph(f'deviationDifference{i}') for i in range(maximum_value + 1)]
    counts = [glyph(f'deviationCount{i}') for i in range(1, maximum_count + 1)]
    maximum_sum = (maximum_count // 2) * ((maximum_count + 1) // 2) * maximum_value ** 2
    sums = [glyph(f'deviationSum{i}') for i in range(maximum_sum + 1)]
    define('deviationDifferences', differences)
    define('deviationSums', sums)
    lookup('deviationPair', [f'sub {a} {b} by {differences[abs(i - j)]};'
                             for i, a in enumerate(left) for j, b in enumerate(right)], phase='deviationPair')
    # Each pass consumes the next pair of every row. The next row's
    # initial accumulator prevents a lookup from crossing that boundary.
    accumulate = []
    # Split the ligature table into two subtables so its local offsets fit
    # without using extra subtable references on each repeated pass.
    block_size = (len(sums) + 1) // 2
    for start in range(0, len(sums), block_size):
        if start:
            accumulate.append('subtable;')
        for s in range(start, min(start + block_size, len(sums))):
            last = min(maximum_value, isqrt(maximum_sum - s))
            accumulate.extend(f'sub {sums[s]} {differences[d]} by {sums[s + d*d]};'
                              for d in range(last + 1))
    lookup('deviationAccumulate', accumulate, ['@deviationSums', '@deviationDifferences'], phase='deviationStep')

    select, output = [], []
    labels = {}
    for n, count in enumerate(counts, 1):
        reachable = set()
        for samples in combinations_with_replacement(range(maximum_value + 1), n):
            reachable.add(n * sum(value * value for value in samples) - sum(samples) ** 2)
        for total in sorted(reachable):
            text = format(sqrt(total) / n, '.9g')
            if text not in labels:
                label = labels[text] = glyph(f'deviationPrint{len(labels)}')
                output.append(f'sub {label} by ' + ' '.join(f'paperQ{ord(c)}' for c in text) + ';')
            select.append(f'sub {sums[total]} {count} by {labels[text]};')
    lookup('deviationSnapshot', select, phase='compact')
    lookup('deviationOutput', output, phase='compact')
    return dict(enumerate([sums[0]] + left + right + counts, base))
