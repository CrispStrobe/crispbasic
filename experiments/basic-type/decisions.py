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
