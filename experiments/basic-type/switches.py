"""Execute independent Boolean updates before projecting conditional PRINTs."""

BASE = 0xF0200


def generate(glyph, define, lookup):
    # Each lane starts false. Each NOT becomes one flip glyph, even when
    # several flips address the same element. Scan from left to right.
    cmap = {BASE + i: glyph(name) for i, name in enumerate(
        ('bitOff', 'bitFlip', 'bitStop', 'bitOn'))}
    ink = [f'paperQ{i}' for i in range(32, 127)] + ['paperEol']
    text = [glyph(f'bitText{i}') for i in range(len(ink))]
    cmap.update({BASE + 4 + i: name for i, name in enumerate(text)})
    define('bitText', text)
    define('bitOutput', ink)
    lookup('flipBit', ["sub bitOff bitFlip' by bitOn;", "sub bitOn bitFlip' by bitOff;"])
    # The last state in each lane gates its own text. Suppressed letters
    # remain inert marks until the final cleanup.
    lookup('bitPrint', ["sub [bitOn @bitOutput] @bitText' by @bitOutput;"])
    lookup('bitClear', ["sub [bitOn bitOff @bitText] by NULL;"])
    lookup('bitDone', ["sub bitStop by tail;"])
    return cmap
