"""Small bitmap strokes and midpoint circles on a 200 by 200 canvas."""
from fontTools.pens.ttGlyphPen import TTGlyphPen


def circle(radius):
    yield from ((0, radius), (0, -radius), (radius, 0), (-radius, 0))
    x, y, error = 0, radius, 1 - radius
    while x < y:
        if error >= 0:
            y -= 1
            error -= 2 * y
        x += 1
        error += 2 * x + 1
        for a, b in ((x, y), (y, x)):
            yield from ((a, b), (-a, b), (a, -b), (-a, -b))


def stroke(dx, dy):
    # Half-open segments concatenate without duplicating a vertex.
    length = max(abs(dx), abs(dy))
    for step in range(length):
        def axis(delta):
            value = (2 * step * abs(delta) + length - 1) // (2 * length)
            return -value if delta < 0 else value
        yield axis(dx), axis(dy)


def generate(glyph, define, lookup, emit, glyphs, layers, base, palette):
    def square(name, side):
        pen = TTGlyphPen(None)
        pen.moveTo((0, 800))
        for point in [(side, 800), (side, 800-side), (0, 800-side)]:
            pen.lineTo(point)
        pen.closePath()
        glyphs[glyph(name)] = pen.glyph()
        return name

    cmap = {base: glyph('bitmapMode')}
    layers['bitmapMode'] = [(square('bitmapPaper', 10000), palette + 255)]
    pixel = square('bitmapCell', 50)
    inks = [glyph(f'bitmapInk{i}') for i in range(8)]
    pens = [glyph(f'bitmapPen{i}') for i in range(8)]
    cmap.update(enumerate(pens, base + 1))
    for i, ink in enumerate(inks):
        layers[ink] = [(pixel, palette + 256 + i)]
    define('bitmapInks', inks)
    blank = glyph('bitmapBlank')
    slots = [glyph(f'bitmapSlot{i}') for i in range(4)]
    fields, seeds = [], []
    for i in range(4):
        values = [glyph(f'bitmapField{i}V{n}') for n in range(16)]
        seeds.append([glyph(f'bitmapSeed{i}V{n}') for n in range(16)])
        cmap.update(enumerate(seeds[i], base + 16 * (i+1)))
        fields.append(values)
    dx, dy = [[glyph(f'bitmap{axis}{n+96}') for n in range(-96, 97)] for axis in 'XY']

    def expand(command, points):
        cells = ' '.join(f'{dx[x+96]} {dy[y+96]}' for x, y in points)
        return f'sub {command} by {cells};'

    # Keep each multiple-substitution subtable within 16-bit offsets.
    for start in range(1, 97, 12):
        rules = []
        for r in range(start, start + 12):
            key = cmap[base + 96 + r] = glyph(f'bitmapCircle{r}')
            rules.append(expand(key, circle(r)))
        lookup(f'bitmapCircles{start}', rules, phase='compact')
    rules = []
    for x in range(-12, 13):
        for y in range(-12, 13):
            index = (x + 12) * 25 + y + 12
            key = cmap[base + 256 + index] = glyph(f'bitmapLine{index}')
            rules.append(expand(key, stroke(x, y) if x or y else [(0, 0)]))
    lookup('bitmapLines', rules, phase='compact')
    lookup('bitmapSlots', [f"sub {item} by {item} {' '.join(slots)} {blank};" for item in dx], phase='compact')
    # Broadcast the two hexadecimal digits of each origin coordinate.
    for i, values in enumerate(fields):
        lookup(f'bitmapCopy{i}', [f"sub [{s} {v}] {slots[i]}' by {v};" for s, v in zip(seeds[i], values)],
               seeds[i] + values + [slots[i]], phase='compact')
    lookup('bitmapPaint', [f"sub [{pen} {ink}] {blank}' by {ink};" for pen, ink in zip(pens, inks)],
           pens + inks + [blank], phase='compact')

    # Each positioning lookup sees just one coordinate component and
    # the pixel. Placement sums the origin and signed local displacement.
    for i, values in enumerate(fields + [dx, dy]):
        emit(f'feature kern {{ lookup bitmapPlace{i} {{')
        emit("lookupflag UseMarkFilteringSet [@bitmapInks " + ' '.join(values) + "];")
        for j, v in enumerate(values):
            amount = (j - 96) if i >= 4 else j * (16 if i % 2 else 1)
            if i == 3:
                amount -= 199
            x, y = (amount * 50, 0) if i in (0, 1, 4) else (0, amount * 50)
            if i == 5:
                emit(f'pos @bitmapInks <{x} {y} 0 0> {v} <0 0 0 0>;')
            else:
                emit(f'pos {v} <0 0 0 0> @bitmapInks <{x} {y} 0 0>;')
        emit(f'}} bitmapPlace{i}; }} kern;')
    return cmap
