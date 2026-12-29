"""Absolute graphics commands on the default 640 by 512 display."""
from fontTools.pens.ttGlyphPen import TTGlyphPen
from bitmap import stroke


def generate(glyph, define, lookup, emit, glyphs, layers, base):
    def shape(name, points, width=50, height=50):
        pen = TTGlyphPen(None)
        for x, y in points:
            left, top = x * 50, 800 + y * 50
            pen.moveTo((left, top))
            pen.lineTo((left + width, top))
            pen.lineTo((left + width, top - height))
            pen.lineTo((left, top - height))
            pen.closePath()
        glyphs[glyph(name)] = pen.glyph()
        return name

    cmap = {base: glyph('plotMode'), base + 1: glyph('plotInvert')}
    # Chromium can paint a single oversized colour glyph after smaller
    # glyphs, hiding the whole drawing. Keep each tile below 200 pixels.
    paper = shape('plotPaper', [(0, 0)], 8000, 6400)
    tiles = []
    positions = []
    for i in range(16):
        tile = glyph(f'plotTile{i}')
        tiles.append(tile)
        layers[tile] = [(paper, 0)]
        positions.append(f'pos {tile} <{8000 * (i % 4)} {-6400 * (i // 4)} 0 0>;')
    emit('feature kern { lookup plotFixed { ' + ' '.join(positions) + ' } plotFixed; } kern;')
    lookup('plotCanvas', [f"sub plotMode by plotMode {' '.join(tiles)};"], phase='compact')
    pixel = shape('plotPixel', [(0, 0)])
    vectors, rules = [], []
    for op in (4, 5, 6, 20, 21, 22, 68, 69, 70, 80):
        key = cmap[base + op] = glyph(f'plotOp{op}')
        vectors.append(key)
        if op % 4 or op == 80:  # 80 is an internal vertex, absent from the VDU stream.
            layers[key] = [(pixel, 15)]
            black = glyph(key + 'Black')
            vectors.append(black)
            layers[black] = [(pixel, 0)]
            rules.append(f'sub plotInvert {key} by {black};')
    lookup('plotFlip', rules, phase='compact')

    # Open segments leave both vertices to the point operations. Reuse
    # the same interior for every starting position on the screen.
    # Negative local x can leave a one-level grey fringe in Chromium.
    # Shift all outlines right and compensate once during positioning.
    strokes = []
    for dx in range(-24, 25):
        for dy in range(-24, 25):
            for dotted in (False, True):
                if dotted and dx and dy and abs(dx) != abs(dy):
                    continue
                points = [p for i, p in enumerate(stroke(dx, dy)) if i and not (dotted and i % 2)]
                if not points:
                    continue
                index = (dx + 24) * 49 + dy + 24 + 2401 * dotted
                key = cmap[base + 256 + index] = glyph(f'plotStroke{index}')
                layers[key] = [(shape(f'plotPath{index}', ((x + 24, y) for x, y in points)), 15)]
                strokes.append(key)
                vectors.append(key)
    define('plotStrokes', strokes)
    emit('feature kern { pos @plotStrokes <-1200 0 0 0>; } kern;')
    define('plotVectors', vectors)
    for i, count in enumerate([32, 20, 32, 16]):
        values = [glyph(f'plotField{i}V{n}') for n in range(count)]
        cmap.update(enumerate(values, base + 96 + 32 * i))
        emit(f'feature kern {{ lookup plotPlace{i} {{')
        emit("lookupflag UseMarkFilteringSet [@plotVectors " + ' '.join(values) + "];")
        for j, v in enumerate(values):
            amount = 50 * (j * (32 if i % 2 else 1) - (511 if i == 3 else 0))
            x, y = (amount, 0) if i < 2 else (0, amount)
            emit(f'pos {v} <0 0 0 0> @plotVectors <{x} {y} 0 0>;')
        emit(f'}} plotPlace{i}; }} kern;')
    return cmap


def colour_strokes(glyph, define, lookup, emit, glyphs, layers, base):
    """Expand direction and minor-axis step bits into four-pixel colour strokes."""
    cmap = {base: glyph('plotMode8')}
    lookup('plotStart8', ["sub plotMode8 by plotMode8 " +
           ' '.join(f'plotTile{i}' for i in range(16)) + ';'], phase='compact')
    pens = [glyph(f'plotPen{i}') for i in range(8)]
    cmap.update(enumerate(pens, base + 1))
    # Preserve the low graphics-unit bits even at odd MOVE/DRAW coordinates.
    vertices = [glyph(f'plotPoint{n}') for n in range(8)]
    cmap.update(enumerate(vertices, base + 9))
    strokes, rules = [], []
    for axis in range(4):
        for bits in range(1, 16):
            if bits == 1 and axis:
                continue
            index = axis * 16 + bits
            pen = TTGlyphPen(None)
            minor = 0
            for i in range(bits.bit_length()):
                x, y = (minor, i) if axis >= 2 else (i, minor)
                left, top = (x + 3) * 50, 800 + y * 50
                pen.moveTo((left, top))
                for p in [(left + 50, top), (left + 50, top - 50), (left, top - 50)]:
                    pen.lineTo(p)
                pen.closePath()
                if bits & (1 << i):
                    minor += -1 if axis % 2 else 1
            shape = glyph(f'plotRun{index}')
            glyphs[shape] = pen.glyph()
            key = cmap[base + 32 + index] = glyph(f'plotBits{index}')
            for i, colour in enumerate(pens):
                ink = glyph(f'plotInk{i}Run{index}')
                layers[ink] = [(shape, i)]
                strokes.append(ink)
                rules.append(f'sub {colour} {key} by {ink};')
    lookup('plotPaint', rules, phase='compact')
    define('plotColourRuns', strokes)
    emit('feature kern { pos @plotColourRuns <-150 0 0 0>; } kern;')
    define('plotColourMarks', vertices + strokes)
    for i, count in enumerate([32, 20, 32, 16]):
        fields = [f'plotField{i}V{n}' for n in range(count)]
        emit(f'feature kern {{ lookup plotOrigin{i} {{')
        emit("lookupflag UseMarkFilteringSet [@plotColourMarks " + ' '.join(fields) + "];")
        for j, field in enumerate(fields):
            amount = 50 * (j * (32 if i % 2 else 1) - (511 if i == 3 else 0))
            x, y = (amount, 0) if i < 2 else (0, amount)
            emit(f'pos {field} <0 0 0 0> @plotColourMarks <{x} {y} 0 0>;')
        emit(f'}} plotOrigin{i}; }} kern;')
    return cmap
