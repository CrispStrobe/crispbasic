"""Bounded integer recurrence executed by the shared font."""

STATE_MAX = 10_000
STEPS = 192
BURST = 16


def generate(glyph, define, lookup, base, seed_max):
    def transition(n):
        for step in range(1, BURST + 1):
            n = n // 2 if n % 2 == 0 else 3 * n + 1
            if n == 1:
                return 'done', step
            if n > STATE_MAX:
                return 'fault', 0
        return 'active', n

    # Only the input seeds and the image of one burst need glyphs. Any
    # later active value is in that same image regardless of its seed.
    seeds = range(1, seed_max + 1)
    transitions = {n: transition(n) for n in range(2, STATE_MAX + 1)}
    live = set(seeds)
    live.update(value for kind, value in transitions.values() if kind == 'active')
    states = {n: glyph(f'collatzN{n}') for n in sorted(live)}
    assert STEPS % BURST == 0
    counts = [glyph(f'collatzCount{n}') for n in range(STEPS // BURST + 1)]
    results = [glyph(f'collatzResult{n}') for n in range(STEPS + 1)]
    done = {n: glyph(f'collatzDone{n}') for n in range(1, BURST + 1)}
    fault = glyph('collatzFault')
    define('collatzActive', [name for n, name in states.items() if n != 1])
    define('collatzCount', counts)

    def run(name, rules):
        lookup(name, rules, phase='compact')

    # Fuse a fixed number of transitions into one lookup. A finished state
    # carries the exact number of transitions taken in its final burst.
    destinations = {'done': done, 'fault': {0: fault}, 'active': states}
    rules = []
    for n, state in states.items():
        if n == 1:
            continue
        kind, value = transitions[n]
        rules.append(f'sub {state} by {destinations[kind][value]};')
    lookup('collatzNext', rules, phase=None)
    lookup('collatzIncrement', [f'sub {a} by {b};'
                               for a, b in zip(counts, counts[1:])], phase=None)
    run('collatzOpen', [f'sub {states[n]} by {counts[0]} {states[n]};' for n in seeds])
    for burst in range(STEPS // BURST):
        # Document shapers apply these contextual lookups at the top level.
        run(f'collatzRun{burst}', ["sub @collatzCount' lookup collatzIncrement "
                                  "@collatzActive' lookup collatzNext;"])

    # Keep the ligature top-level for desktop shaping engines.
    run('collatzStop', [f'sub {counts[0]} {states[1]} by {results[0]};'] + [
        f'sub {count} {last} by {results[bursts * BURST + distance]};'
        for bursts, count in enumerate(counts[1:]) for distance, last in done.items()
    ])
    run('collatzStatus', ["sub @collatzCount' collatzFault by wideError;",
                            "sub @collatzCount' @collatzActive by wideBusy;"])
    run('collatzOutput', [
        f'sub {result} by ' + ' '.join(f'paperQ{ord(c)}' for c in str(n)) + ' paperEol tail;'
        for n, result in enumerate(results)
    ] + [f'sub [@collatzActive {fault}] by erased;'])
    return {base + n: states[n] for n in seeds}
