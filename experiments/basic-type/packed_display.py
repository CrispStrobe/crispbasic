"""Packed arithmetic, relative text cursor movement and colour text."""
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.pens.ttGlyphPen import TTGlyphPen


def arithmetic(glyph, lookup, base):
    # A binary instruction consumes the left operand and operator, then
    # the independent right operand. STR$ uses nine significant figures.
    right = [glyph(f'digitRight{n}') for n in range(10)]
    cmap = dict(enumerate(right, base))
    combine, expand, values = [], [], {}
    for op, function in enumerate((int.__add__, int.__sub__, int.__mul__, int.__truediv__, int.__pow__)):
        for a in range(10):
            left = cmap[base + 10 + op * 10 + a] = glyph(f'digitOp{op}Left{a}')
            for b, operand in enumerate(right):
                if op == 3 and not b:
                    continue
                text = format(function(a, b), '.9g')
                if text not in values:
                    name = values[text] = glyph(f'digitResult{len(values)}')
                    expand.append(f'sub {name} by ' + ' '.join(f'paperQ{ord(c)}' for c in text) + ';')
                combine.append(f'sub {left} {operand} by {values[text]};')
    lookup('digitArithmetic', combine, phase='compact')
    lookup('digitResult', expand, phase='compact')
    return cmap


def cursor(glyph, define, lookup, widths, marks, base, size):
    """Walk relative moves along each axis independently, preserving TAB bytes."""
    cmap = {}
    xs, ys = [], []
    for axis, positions in [('X', xs), ('Y', ys)]:
        steps = [glyph(f'move{axis}{n}') for n in range(3)]
        positions.extend(glyph(f'cursor{axis}{n}') for n in range(size))
        cmap.update(enumerate(steps, base + (0 if axis == 'X' else 3)))
        define('cursor' + axis, positions)
        lookup('walk' + axis, [
            f"sub {positions[i]} {step}' by {positions[i + delta]};"
            for i in range(size) for delta, step in zip((-1, 0, 1), steps) if 0 <= i + delta < size
        ] + [f"sub {steps[1]}' by {positions[0]};"], steps + positions, phase='compact')

    # A fixed-width field follows each TAB. Use the same column for the
    # forward advance and the return after the last digit.
    fields = []
    for width in (2, 3):
        start = cmap[base + 6 + width - 2] = glyph(f'fieldStart{width}')
        end = cmap[base + 8 + width - 2] = glyph(f'fieldEnd{width}')
        for col, x in enumerate(xs):
            shift = glyph(f'tabAdvance{width}_{col}')
            marks.remove(shift)
            widths[shift] = width * col * 600
            fields.extend([f"sub {x} {start}' by {shift};",
                           f"sub {x} {end}' by cr{width * (col + 1)};"])
    # Do the return first, before a non-mark advance would block the context.
    for offset, label in [(1, 'Return'), (0, 'Advance')]:
        lookup('field' + label, fields[offset::2], xs + [cmap[base + 6 + 2 * offset + i] for i in range(2)],
               phase='compact')
    # Resolve one field at a time. A direct ligature keeps the row
    # and value together even in renderers that skip chained placements.
    combine, expand = [], []
    for width, count, offset in [(2, 10, 10), (3, size * size, 20)]:
        for value in range(count):
            number = cmap[base + offset + value] = glyph(f'field{width}V{value}')
            for row, y in enumerate(ys):
                field = glyph(f'field{width}R{row}V{value}')
                combine.append(f'sub {y} {number} by {field};')
                cells = ' '.join(f'R{row}C{ord(ch)}' for ch in str(value).rjust(width))
                expand.append(f'sub {field} by {y} {cells};')
    lookup('fieldRow', combine, phase='compact')
    lookup('fieldOutput', expand, phase='compact')
    lookup('fieldCleanup', ['sub @cursorX by erased;'], phase='compact')
    return cmap


def colour(glyph, define, lookup, emit, glyphs, marks, base, rows, columns, palette_base, paper_count):
    """Two independent colour registers select a background and a letter."""
    cmap, layers, final = {}, {}, []
    pen = TTGlyphPen(None)
    pen.moveTo((0, -200))
    for point in [(0, 800), (600, 800), (600, -200)]:
        pen.lineTo(point)
    pen.closePath()
    glyphs[glyph('solidCell')] = pen.glyph()
    # MODE 8 supplies white ink without a synthetic COLOUR byte in the VDU.
    mode = cmap[palette_base] = glyph('colourMode8')
    for kind, offset, count, control in [('Paper', 128, rows, 128), ('Ink', 32, 95, 0)]:
        commands = [glyph(f'colour{control + i}') for i in range(paper_count if control else 16)]
        raw = [glyph(f'raw{kind}{j}') for j in range(count)]
        cmap.update(enumerate(commands[:16], base + (0 if kind == 'Ink' else 16)))
        cmap.update(enumerate(commands[16:], palette_base + 1))
        cmap.update(enumerate(raw, base + offset))
        define('raw' + kind, raw)
        rules = []
        for i, command in enumerate(commands):
            selected = []
            for j in range(count):
                if kind == 'Ink':
                    out = glyph(f'ink{i}C{j + 32}', chr(j + 32))
                    layers[out] = [(f'R0C{j + 32}', i)]
                else:
                    out = glyph(f'bg{i}R{j}')
                    marks.remove(out)
                    layers[out] = [('solidCell', i)]
                    # Keep paper invisible to the ink lookup until all
                    # foreground letters have inherited their colour.
                    token = glyph(f'selected{kind}{i}_{j}')
                    final.append(f'sub {token} by {out};')
                selected.append(out if kind == 'Ink' else token)
            group = f'@selected{kind}{i}'
            define(group[1:], selected)
            context = f'[{command} {group}]' if kind == 'Ink' else command
            rules.append(f"sub {context} @raw{kind}' by {group};")
        if kind == 'Ink':
            rules.append(f"sub {mode} @rawInk' by @selectedInk15;")
            commands.append(mode)
        lookup('select' + kind, rules, commands + raw, phase='compact')
    for n in range(columns + 1):
        token = cmap[base + 160 + n] = glyph(f'colourEol{n}')
        final.append(f'sub {token} by cr{n};')
    lookup('paintCells', final, phase='compact')
    define('allForegrounds', [name for name in layers if name.startswith('ink')])
    emit('feature kern { lookup colourRows {')
    for row in range(1, rows):
        define(f'backgrounds{row}', [f'bg{i}R{row}' for i in range(paper_count)])
        shift = f'<0 {-1000 * row} 0 0>'
        emit(f'pos @backgrounds{row} {shift} @allForegrounds {shift};')
    emit('} colourRows; } kern;')
    return cmap, layers


def palette(font, layers, colours, paper_count):
    font['COLR'] = buildCOLR(layers, version=0, glyphMap=font.getReverseGlyphMap())
    entries = [tuple(int(c, 16) / 15 for c in rgb[1:]) + (1.0,) for rgb in colours]
    # Match the interpreter's 3:3:2 palette above the legacy 16 entries.
    for i in range(len(entries), paper_count):
        entries.append(((i & 7) * 36 / 255, ((i >> 3) & 7) * 36 / 255, (i >> 6) * 85 / 255, 1.0))
    entries.extend((i / 255, i / 255, i / 255, 1.0) for i in range(256))
    entries.extend((i & 1, (i >> 1) & 1, (i >> 2) & 1, 1.0) for i in range(8))
    font['CPAL'] = buildCPAL([entries])


def ramps(glyph, lookup, emit, glyphs, widths, marks, layers, base, palette_start):
    """Expand a row count and direction into 640 pixels of COLR rectangles at 20px."""
    cmap = {base: glyph('rampMode'), base + 1: glyph('rampForward'), base + 2: glyph('rampReverse')}
    reset = glyph('rampReturn')
    marks.remove(reset)
    emit('feature kern { pos rampReturn <0 0 -32000 0>; } kern;')
    reverse, expand = [], []
    for row in range(4):
        top = 800 - 6400 * row
        for exponent in range(1, 7):
            count = 1 << exponent
            advance = 32000 // count
            pen = TTGlyphPen(None)
            pen.moveTo((0, top))
            for point in [(advance, top), (advance, top - 6400), (0, top - 6400)]:
                pen.lineTo(point)
            pen.closePath()
            tile = glyph(f'rampTile{row}N{count}')
            glyphs[tile] = pen.glyph()
            key = cmap[base + 8 + row * 8 + exponent] = glyph(f'rampRow{row}N{count}')
            flipped = glyph(f'rampFlip{row}N{count}')
            reverse.append(f"sub rampReverse {key}' by {flipped};")
            for command in (key, flipped):
                bars = []
                for i in range(count):
                    grey = 255 * i // (count - 1)
                    if command == flipped:
                        grey = 255 - grey
                    name = f'bar{row}W{advance}G{grey}'
                    if name not in layers:
                        glyph(name)
                        marks.remove(name)
                        widths[name] = advance
                        layers[name] = [(tile, palette_start + grey)]
                    bars.append(name)
                expand.append(f"sub {command} by {' '.join(bars)} {reset};")
    lookup('rampDirection', reverse, phase='compact')
    lookup('rampExpand', expand + ['sub [rampForward rampReverse] by erased;'], phase='compact')
    return cmap
