"""Select PRINT rows with bounded integer divisibility tests."""


def generate(glyph, define, lookup, base, size):
    text = [glyph(f'decisionText{c}') for c in range(32, 127)] + [glyph('decisionNewline')]
    chosen = [glyph(f'decisionInk{c}') for c in range(32, 127)] + [glyph('decisionLine')]
    cmap = {base + i: name for i, name in enumerate(text)}
    accept = cmap[base + 96] = glyph('decisionAccept')
    boundary = cmap[base + 97] = glyph('decisionBoundary')
    reject = glyph('decisionReject')
    skip = glyph('decisionSkip')
    discard = glyph('decisionDiscard')
    tests = []
    for divisor in range(1, size + 1):
        for value in range(size):
            name = glyph(f'decisionTest{divisor}_{value}')
            cmap[base + 128 + (divisor - 1) * size + value] = name
            tests.append(f'sub {name} by {reject if value % divisor else accept};')

    def run(name, rules, visible=None):
        lookup(name, rules, visible, phase='route')

    define('decisionText', text)
    define('decisionInk', chosen)
    controls = [accept, reject, skip, boundary]
    run('decisionTest', tests)
    # Once a branch matches, suppress later branches in the same row.
    run('decisionFirst', [f"sub [{accept} {skip}] [{accept} {reject}]' by {skip};"], controls)
    run('decisionWrite', [f"sub [{accept} @decisionInk] @decisionText' by @decisionInk;"],
        [*controls, '@decisionText', '@decisionInk'])
    run('decisionDiscard', ["sub [" + ' '.join([*controls, '@decisionText']) + f"] by {discard};"])
    # Reclaim the suppressed branches before the other interpreters scan
    # the stream. Accepted ink stays private until the display passes.
    run('decisionCollect', ['sub ' + (discard + ' ') * n + f'by {discard};'
                            for n in range(16, 1, -1)], [discard])
    define('decisionPaper', [f'paperQ{c}' for c in range(32, 127)] + ['paperEol'])
    lookup('decisionOutput', ["sub @decisionInk by @decisionPaper;",
                              f"sub {discard} by erased;"], phase='compact')
    return cmap


def letter_pairs():
    """Keep the encoding order in sync with packPairedDivision."""
    from string import ascii_letters, ascii_lowercase
    for a in ascii_letters:
        for b in ascii_lowercase:
            yield f'pairLetters{a}{b}', f'pairText{ord(a)} pairText{ord(b)}'


def paired(glyph, define, lookup, base, size, divisors):
    """Print two independent literal fields or the live candidate value."""
    incoming = [glyph(f'pairCandidate{n}') for n in range(size)]
    raw = [glyph(f'pairText{c}') for c in range(32, 127)]
    first = [glyph(f'pairFirstInk{c}') for c in range(32, 127)]
    second = [glyph(f'pairSecondInk{c}') for c in range(32, 127)]
    heads = [glyph(f'pairMatch{mask}') for mask in range(1, 4)]
    split = glyph('pairSplit')
    enabled = glyph('pairEnableSecond')
    end = glyph('pairEnd')
    cmap = dict(enumerate(incoming, base))
    cmap.update(enumerate(raw + [split, end], base + size))
    define('pairText', raw)
    define('pairFirstInk', first)
    define('pairSecondInk', second)
    define('pairHeads', heads)
    define('pairPaper', [f'paperQ{c}' for c in range(32, 127)])
    cases = []
    for n, seed in enumerate(incoming):
        mask = sum(1 << i for i, d in enumerate(divisors) if n % d == 0)
        if mask:
            cases.append(f'sub {seed} by {heads[mask - 1]};')
        else:
            cases.append(f'sub {seed} by ' + ' '.join(f'paperQ{c}' for c in str(n).encode()) + ';')
    # Delay expansion until the selector runs, so unrelated lookups
    # scan one glyph per pair instead of two.
    cases.extend(f'sub {name} by {text};' for name, text in letter_pairs())
    lookup('pairTest', cases, phase='compact')
    controls = ['@pairHeads', split, enabled, end]
    lookup('pairSelectSecond', [f"sub [{heads[1]} {heads[2]}] {split}' by {enabled};"],
           controls, phase='compact')
    lookup('pairWriteFirst', [
        f"sub [{heads[0]} {heads[2]} @pairFirstInk] @pairText' by @pairFirstInk;",
    ], [*controls, '@pairText', '@pairFirstInk'], phase='compact')
    lookup('pairWriteSecond', [
        f"sub [{enabled} @pairSecondInk] @pairText' by @pairSecondInk;",
    ], [*controls, '@pairText', '@pairSecondInk'], phase='compact')
    lookup('pairOutput', [
        'sub @pairFirstInk by @pairPaper;',
        'sub @pairSecondInk by @pairPaper;',
        f'sub {end} by paperEol;',
        f'sub [@pairHeads @pairText {split} {enabled}] by erased;',
    ], phase='compact')
    return cmap


def equality(glyph, define, lookup, base, size):
    """Compare two independent operands before the ordinary row selector."""
    keys = [glyph(f'decisionKey{n}') for n in range(size)]
    values = [glyph(f'decisionValue{n}') for n in range(size)]
    define('decisionKeys', keys)
    define('decisionValues', values)
    lookup('decisionEqual', [f"sub {key} {value}' by decisionAccept;" for key, value in zip(keys, values)],
           ['@decisionKeys', '@decisionValues', 'decisionAccept', 'decisionBoundary'], phase='keyEquality')
    lookup('decisionUnequal', ['sub @decisionValues by decisionReject;', 'sub @decisionKeys by erased;'],
           phase='keyEquality')
    return dict(enumerate(keys + values, base))
