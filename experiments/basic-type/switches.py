"""Execute Boolean updates, postfix bit expressions and conditional PRINTs."""

BASE = 0xF0200
DEPTH = 32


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

    # A byte and an index are separate operands. Changing either after
    # compilation changes which flag reaches the following gates.
    gates = ['bitAnd', 'bitOr', 'bitXor', 'bitNot', 'bitBoundary', 'bitItem']
    cmap.update({BASE + 100 + i: glyph(name) for i, name in enumerate(gates)})
    masks = [glyph(f'bitMask{i}') for i in range(256)]
    indices = [glyph(f'bitIndex{i}') for i in range(8)]
    cmap.update({BASE + 256 + i: name for i, name in enumerate(masks)})
    cmap.update({BASE + 108 + i: name for i, name in enumerate(indices)})
    flags = ['bitOff', 'bitOn']
    lookup('bitTest', [f'sub {mask} {index} by {flags[(n >> i) & 1]};'
                       for n, mask in enumerate(masks) for i, index in enumerate(indices)])
    rules = [f'sub {flag} bitNot by {flags[1-i]};' for i, flag in enumerate(flags)]
    for i, left in enumerate(flags):
        for j, right in enumerate(flags):
            for op, value in zip(gates, (i & j, i | j, i ^ j)):
                rules.append(f'sub {left} {right} {op} by {flags[value]};')
    lookup('bitGate', rules, phase='logic')

    # A selected item sees only earlier selected items up to the nearest
    # boundary. Its separator is printed only if there was an earlier one.
    def finish(name, rules, visible=None):
        lookup(name, rules, visible, phase='logicFinish')

    glyph('bitFirst')
    glyph('bitLater')
    join = [glyph(f'bitJoin{i}') for i in range(len(ink))]
    cmap.update({BASE + 128 + i: name for i, name in enumerate(join)})
    define('bitJoin', join)
    finish('bitChoose', ["sub bitOn bitItem' by bitFirst;"])
    finish('bitPrevious', ["sub [bitFirst bitLater] bitFirst' by bitLater;"],
           ['bitBoundary', 'bitFirst', 'bitLater'])
    finish('bitSeparator', ["sub [bitLater @bitOutput] @bitJoin' by @bitOutput;"])
    finish('bitTrim', ["sub @bitJoin by NULL;"])
    finish('bitPrint', ["sub [bitOn bitFirst bitLater @bitOutput] @bitText' by @bitOutput;"])
    finish('bitClear', ["sub [bitOn bitOff bitBoundary bitItem bitFirst bitLater @bitText] by NULL;"])
    finish('bitDone', ["sub bitStop by tail;"])
    return cmap
