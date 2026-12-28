"""Compact PRINT rows with integer products and delimited text fields."""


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
