"""Compact compare-and-swap passes for small nonnegative arrays."""


def generate(glyph, lookup, base, size, maximum):
    values = range(maximum + 1)
    cells = [[glyph(f'smallSort{slot}_{n}') for n in values] for slot in range(size)]
    width = maximum + 1
    cmap = {base + slot * width + n: name for slot, bank in enumerate(cells)
            for n, name in enumerate(bank)}
    # Odd-even transposition sorts any prefix of this register bank.
    # Each pass uses two top-level lookups and only compares disjoint pairs.
    for parity in range(2):
        test, swap = [], []
        for left in range(parity, size - 1, 2):
            right = left + 1
            for a in values:
                for b in range(a):
                    pair = glyph(f'smallSwap{left}_{a}_{b}')
                    test.append(f'sub {cells[left][a]} {cells[right][b]} by {pair};')
                    swap.append(f'sub {pair} by {cells[left][b]} {cells[right][a]};')
        lookup(f'smallSortCompare{parity}', test, phase=f'sort{parity}')
        lookup(f'smallSortSwap{parity}', swap, phase=f'sort{parity}')
    lookup('smallSortOutput', [
        f'sub {name} by paperV{n} paperEol;' for bank in cells for n, name in enumerate(bank)
    ], phase='compact')
    return cmap
