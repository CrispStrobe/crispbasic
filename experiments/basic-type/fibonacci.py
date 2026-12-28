"""Bounded additive recurrences with decimal bounds."""

BURST = 4
PASSES = 5


def generate(glyph, lookup, base, size, bounds):
    a, b = 0, 1
    for _ in range(BURST * PASSES):
        a, b = b, a + b
    assert max(bounds) <= a
    cmap = {}
    states = {}
    next_states = {}
    terms = {}
    stop = glyph('fibStop')
    for profile, bound in enumerate(bounds):
        pending = set()
        for b in range(1, size):
            for a in range(min(b + 1, bound)):
                pending.add((a, b))
                name = states[bound, a, b] = glyph(f'fibState{bound}_{a}_{b}')
                cmap[base + profile * size * size + a * size + b] = name
        # All operands stay in the glyph stream. Discover the state
        # alphabet from a fixed four-step transition over each seed.
        while pending:
            a, b = min(pending)
            pending.remove((a, b))
            state = states[bound, a, b]
            output = []
            for _ in range(BURST):
                if a >= bound:
                    break
                if a not in terms:
                    terms[a] = glyph(f'fibTerm{a}')
                output.append(terms[a])
                a, b = b, a + b
            destination = stop
            if a < bound:
                key = bound, a, b
                if key not in states:
                    states[key] = glyph(f'fibState{bound}_{a}_{b}')
                    pending.add((a, b))
                destination = states[key]
            next_states[state] = ' '.join([*output, destination])

    lookup('fibRun', [f'sub {state} by {result};' for state, result in next_states.items()], phase='fibonacci')
    lookup('fibOutput', [
        f'sub {term} by ' + ' '.join(f'paperQ{ord(c)}' for c in str(n)) + ' paperEol;'
        for n, term in terms.items()
    ] + [f'sub {stop} by tail;'], phase='compact')
    return cmap
