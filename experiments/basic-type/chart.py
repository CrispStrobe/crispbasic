"""Line charts on a 450 by 360 plot area with a two-pixel pen."""
from fontTools.pens.ttGlyphPen import TTGlyphPen
from letters import ROWS
from bitmap import stroke


def generate(glyph, define, lookup, emit, glyphs, layers, base):
    cmap = {base: glyph('chartMode')}

    def shape(name, rectangles):
        pen = TTGlyphPen(None)
        for x, y, w, h in rectangles:
            left, top = x * 50, 800 - y * 50
            pen.moveTo((left, top))
            pen.lineTo((left + w * 50, top))
            pen.lineTo((left + w * 50, top - h * 50))
            pen.lineTo((left, top - h * 50))
            pen.closePath()
        glyphs[glyph(name)] = pen.glyph()
        return name

    # All tile, line and label placements are independent. One lookup
    # avoids scanning unrelated BASIC programs once per grid fragment.
    positions = []

    def place(name, path, colour, x, y):
        layers[glyph(name)] = [(path, colour)]
        positions.append(f'pos {name} <{50*x} {-50*y} 0 0>;')
        return name

    paper = [place(f'chartTile{i}', 'plotPaper', 15, 160*(i % 4), 128*(i // 4)) for i in range(16)]
    lookup('chartCanvas', ["sub chartMode by chartMode " + ' '.join(paper) + ";"], phase='compact')

    def label(value):
        return shape(f'chartLabel{value}', (
            (8*i + x, y, 1, 1) for i, digit in enumerate(str(value))
            for y, row in enumerate(ROWS[digit]) for x in range(5) if row & (16 >> x)))

    # Split long grid lines so Chromium paints the layers in order.
    vertical = shape('chartVertical', [(0, 0, 2, 122)])
    horizontal = shape('chartHorizontal', [(0, 0, 152, 2)])
    grid = []
    for axis, ticks in [('X', range(10)), ('Y', range(0, 181, 10))]:
        for v in ticks:
            key = cmap[base + (1 + v if axis == 'X' else 16 + v//10)] = glyph(f'chart{axis}{v}')
            parts = []
            for j in range(3):
                if axis == 'X':
                    path, x, y = vertical, 50 + v*50, 101 + j*120
                else:
                    path, x, y = horizontal, 50 + j*150, 461 - v*2
                parts.append(place(f'{key}Part{j}', path, 7 if v else 0, x, y))
            if v:
                x, y = (45 + v*50, 463) if axis == 'X' else (24 - 8*len(str(v)), 451 - v*2)
                parts.append(place(f'{key}Text', label(v), 0, x, y))
            grid.append(f"sub {key} by {key} {' '.join(parts)};")
    lookup('chartGrid', grid, phase='compact')
    emit('feature kern { lookup chartFixed { ' + ' '.join(positions) + ' } chartFixed; } kern;')

    # The y operand is in tenths. Retain the low bit of the graphics
    # coordinate even when two successive values occupy the same pixel.
    xs = [glyph(f'chartColumn{i}') for i in range(10)]
    ys = [glyph(f'chartHeight{i}') for i in range(721)]
    cmap.update(enumerate(xs, base + 48))
    scale = []
    for n in range(1801):
        key = cmap[base + 512 + n] = glyph(f'chartTenth{n}')
        scale.append(f'sub {key} by {ys[n * 4 // 10]};')
    lookup('chartScale', scale, phase='compact')

    strokes = []
    for delta in range(-128, 129):
        # Merge overlapping pen footprints into one run per scanline.
        rows = {}
        for x, y in stroke(50, delta):
            for row in (-y, 1-y):
                rows[row] = (rows.get(row, (x,))[0], x + 2)
        path = shape(f'chartPath{delta+128}', ((a, y, b-a, 1) for y, (a, b) in rows.items()))
        name = cmap[base + 128 + delta + 128] = glyph(f'chartStroke{delta+128}')
        layers[name] = [(path, 4)]
        strokes.append(name)
    end = cmap[base + 64] = glyph('chartEnd')
    layers[end] = [(shape('chartPoint', [(0, 0, 2, 2)]), 4)]
    define('chartMarks', strokes + [end])
    for axis, fields in enumerate((xs, ys)):
        emit(f'feature kern {{ lookup chartPlace{axis} {{')
        emit("lookupflag UseMarkFilteringSet [@chartMarks " + ' '.join(fields) + "];")
        for i, field in enumerate(fields):
            x, y = (50 + i*50, 0) if not axis else (0, i//2 - 461)
            emit(f'pos {field} <0 0 0 0> @chartMarks <{50*x} {50*y} 0 0>;')
        emit(f'}} chartPlace{axis}; }} kern;')
    return cmap
