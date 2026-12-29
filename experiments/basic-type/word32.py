"""A pair of 32-bit words with indexed nibble substitution and rotation."""


def generate(glyph, define, lookup, base):
    cmap = {}

    def group(name, count=16, offset=None):
        items = [glyph(f'word{name}{i}') for i in range(count)]
        define('word' + name, items)
        if offset is not None:
            cmap.update(enumerate(items, base + offset))
        return items

    left = group('Left')
    inputs = group('Input', 128, 128)
    addend = group('Addend', offset=16)
    table = group('Cell', 128, 256)
    mask = group('Mask', offset=48)
    slots = group('Slot', 8, 64)
    copies = group('Copy', 8, 80)
    shifts = group('Shift', 4, 72)
    field = cmap[base + 76] = glyph('wordField')
    saved = group('Saved', 128)
    sums = group('Sum', 32)
    chosen = group('Chosen', 128)
    digits = group('Digit')
    rotated = group('Rotated')
    space = glyph('wordSpace')

    def run(name, rules, visible=None):
        lookup('word' + name, rules, visible, phase='compact')

    # Preserve the first input for the second output field. A reverse pass
    # propagates carries through F digits and drops the final overflow.
    run('Save', [f'sub {a} by {saved[i]} {left[i%16]};' for i, a in enumerate(inputs)])
    run('Add', [f'sub {a} {b} by {sums[i+j]};'
                for i, a in enumerate(left) for j, b in enumerate(addend)])
    run('Carry', ["rsub [" + ' '.join(sums[:-1]) + "]' [" + ' '.join(sums[16:])
                  + "] by [" + ' '.join(sums[1:]) + "];"], sums)
    lookup('wordTake', ['sub @wordCell by @wordChosen;'], phase=None)
    run('Index', [f"sub [{sums[i]} {sums[i+16]}] " + '@wordCell ' * i +
                  "@wordCell' lookup wordTake;" for i in range(16)])

    # Row-specific marks keep each route to a single adjacent pair.
    # A filled slot leaves the filtering set so both reads of a digit
    # can use the same source, regardless of the rotation.
    for i, digit in enumerate(digits):
        lookup(f'wordWrite{i}', [f'sub {slot} by {digit};' for slot in slots + copies], phase=None)
    for source, values, targets in [('Chosen', chosen, slots), ('Saved', saved, copies)]:
        for j, slot in enumerate(targets):
            row = values[16*j:16*j+16]
            run(f'Route{source}{j}', [f"sub {v} {slot}' lookup wordWrite{i};"
                                     for i, v in enumerate(row)], row + [slot])

    run('Rotate', [f'sub {a} {b} {shift} by {rotated[((i << r) | (j >> (4-r))) & 15]};'
                   for i, a in enumerate(digits) for j, b in enumerate(digits)
                   for r, shift in enumerate(shifts)])
    run('Xor', [f'sub {a} {b} by {digits[i ^ j]};'
                for i, a in enumerate(rotated) for j, b in enumerate(mask)])
    run('Trim', [f"sub [{field} {space}] {digits[0]}' @wordDigit by {space};"])
    run('Hex', [f'sub {v} by paperQ{ord(format(i, "X"))};' for i, v in enumerate(digits)] +
        [f'sub {space} by paperQ32;', 'sub [@wordSum @wordCell @wordSaved @wordChosen] by erased;'])
    run('Padding', [f'sub {field} by paperQ32 paperQ32;'])
    return cmap
