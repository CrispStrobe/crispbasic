"""Indexed Q recurrence operands for 1 to 100,000, in 32-entry pages."""
SIZE = 32


def operands(limit):
    q = [0, 1, 1]
    terms, drops = [(1, 0), (1, 0)], [(0, 0), (0, 0)]
    count = before = 0
    for i in range(3, limit + 1):
        if (i - 1) % SIZE == 0:
            before = count
        a, b = q[i - q[-1]], q[i - q[-2]]
        terms.append((a, b))
        count += a + b < q[-1]
        q.append(a + b)
        drops.append((before, count - before))
    return terms, drops


def generate(glyph, define, lookup, base, limit):
    assert limit % SIZE == 0
    slots = [glyph(f'hqSlot{i}') for i in range(SIZE)]
    cmap = dict(enumerate(slots, base))
    # Each decimal column carries a pair of digits, one per addend.
    places = [10000, 1000, 100, 10, 1]
    raw, live = [], []
    for i in range(5):
        raw.append([glyph(f'hqRaw{i}P{j}') for j in range(100)])
        live.append([glyph(f'hqLive{i}P{j}') for j in range(100)])
        define(f'hqRaw{i}', raw[i])
        define(f'hqLive{i}', live[i])

    pages = []
    for records in operands(limit):
        for start in range(0, limit, SIZE):
            page = cmap[base + SIZE + len(pages)] = glyph(f'hqPage{len(pages)}')
            digits = [raw[i][a // scale % 10 * 10 + b // scale % 10]
                      for a, b in records[start:start + SIZE]
                      for i, scale in enumerate(places)]
            pages.append(f"sub {page} by {' '.join(digits)};")
    # Keep sequence offsets below 64 KiB in each extension subtable.
    for j in range(0, len(pages), 190):
        lookup(f'hqExpand{j}', pages[j:j+190], phase='compact')

    lookup('hqSelect', ['sub @hqRaw0 by @hqLive0;'], phase=None)
    lookup('hqAddress', [f"sub {slot} " + '@hqRaw0 ' * i + "@hqRaw0' lookup hqSelect;"
                         for i, slot in enumerate(slots)], slots + raw[0] + live[0], phase='compact')
    lookup('hqRead', [f"sub @hqLive{i-1} @hqRaw{i}' by @hqLive{i};"
                      for i in range(1, 5)], phase='compact')

    sums = [glyph(f'hqSum{i}') for i in range(20)]
    lookup('hqAdd', [f'sub {col[j]} by {sums[j//10 + j%10]};'
                     for col in live for j in range(100)], phase='compact')
    # Right-to-left propagation also handles a run of nines.
    define('hqOverflow', sums[10:])
    lookup('hqCarry', ["rsub [" + ' '.join(sums[:-1]) + "]' @hqOverflow by ["
                       + ' '.join(sums[1:]) + "];"], phase='compact')
    # A page begins with a slot marker or unselected columns. Keep the
    # final units digit even when the result is zero.
    hidden = glyph('hqHidden')
    define('hqBoundary', slots + raw[4] + [hidden])
    define('hqSums', sums)
    lookup('hqTrim', [f"sub @hqBoundary [{sums[0]} {sums[10]}]' @hqSums by {hidden};"],
           phase='compact')
    lookup('hqPrint', [f'sub {v} by paperQ{48 + i%10};' for i, v in enumerate(sums)]
           + ['sub [' + ' '.join(slots + [hidden] + sum(raw, [])) + '] by erased;'], phase='compact')
    return cmap
