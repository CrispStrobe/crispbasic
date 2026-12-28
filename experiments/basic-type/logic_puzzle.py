"""Filter bounded Boolean assignments one statement at a time."""


def evaluate(expression, bits):
    if isinstance(expression, int):
        return bits[expression - 1]
    operator, *args = expression
    if operator == 'size':
        return len(bits) == args[0]
    if operator == 'count':
        return sum(bits[i - 1] for i in args[1:]) == args[0]
    values = [evaluate(arg, bits) for arg in args]
    if operator == 'not':
        return not values[0]
    if operator == 'and':
        return all(values)
    if operator == 'or':
        return any(values)
    if operator == 'xor':
        return values[0] != values[1]
    raise ValueError(f'Unsupported Boolean operator {operator}')


def generate(glyph, define, lookup, base, statements):
    size = len(statements)
    candidates = 1 << size
    masks = [glyph(f'puzzleMask{n}') for n in range(candidates)]
    passed, rejected, end, discard = [glyph('puzzle' + name)
                                    for name in ('Pass', 'Reject', 'End', 'Discard')]
    misses = [glyph(f'puzzleMiss{i}') for i in range(1, size + 1)]
    endings = [glyph(f'puzzleReport{i}') for i in range(1, size + 1)]
    bits = [tuple(bool(n & (1 << i)) for i in range(size)) for n in range(candidates)]
    define('puzzleMasks', masks)
    define('puzzleMisses', misses)

    def run(name, rules, visible=None):
        lookup(name, rules, visible, phase='compact')

    run('puzzleStart', [f'sub {mask} by {passed} {mask} {end};' for mask in masks])
    # A lookup checks exactly one statement. The runtime keeps the first
    # failed statement number. A second failure discards that assignment.
    for i, expression in enumerate(statements):
        group = f'puzzleFailed{i + 1}'
        define(group, [mask for mask, assignment in zip(masks, bits)
                       if assignment[i] != evaluate(expression, assignment)])
        run(f'puzzleCheck{i + 1}', [
            f"sub @puzzleMisses' @{group} by {rejected};",
            f"sub {passed}' @{group} by {misses[i]};",
        ])
    run('puzzleReject', [f'sub {rejected} @puzzleMasks {end} by {discard};'])
    run('puzzleCollect', [
        'sub ' + (discard + ' ') * n + f'by {discard};' for n in range(32, 1, -1)
    ], [discard])
    run('puzzleTagReport', [
        f"sub {miss} @puzzleMasks {end}' by {tag};" for miss, tag in zip(misses, endings)
    ])
    for offset in range(0, candidates, 512):
        # Decode the bits of every possible mask. This table has no knowledge
        # of which assignments passed the statements.
        run(f'puzzleList{offset // 512}', [
            f'sub {mask} by ' + (' '.join(f'paperV{i + 1} paperQ32' for i, flag in enumerate(flags) if flag)
                                 or 'erased') + ';'
            for mask, flags in zip(masks[offset:offset + 512], bits[offset:offset + 512])
        ])

    def paper(text):
        return ' '.join(f'paperQ{ord(c)}' for c in text)

    run('puzzleOutput', [
        f'sub {passed} by {paper("Solution! with statements ")};',
        f'sub @puzzleMisses by {paper("Near miss with statements ")};',
        f'sub {end} by {paper("true.")} paperEol;',
        *[f'sub {tag} by {paper("true (failed ")} paperV{i} {paper(").")} paperEol;'
          for i, tag in enumerate(endings, 1)],
        f'sub {discard} by erased;',
    ])
    return dict(enumerate(masks, base))
