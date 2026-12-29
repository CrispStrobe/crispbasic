"""Shape one compiled line, emitting only the verified VDU stream."""
import json
from pathlib import Path
import re
import sys
import uharfbuzz as hb

root = Path(__file__).resolve().parents[2]
target = json.loads(Path(__file__).with_name('target.json').read_text())
font = hb.Font(hb.Face((root / '.build/basic-type/CrispBASICFont.ttf').read_bytes()))
buffer = hb.Buffer()
buffer.add_str(sys.stdin.buffer.read().decode('utf-8'))
buffer.guess_segment_properties()
hb.shape(font, buffer)
data = bytearray()
row = column = 0
ink = paper = None
pending_paper = pending_tab = ramps = bitmap = plot = chart = False
height = None
next_point = None
chart_done = False


def chart_plot(op, x, y):
    data.extend((25, op))
    data.extend(x.to_bytes(2, 'little', signed=True))
    data.extend(y.to_bytes(2, 'little', signed=True))



for info, pos in zip(buffer.glyph_infos, buffer.glyph_positions):
    name = font.get_glyph_name(info.codepoint)
    if name == 'erased' and pos.x_advance == 0:
        continue
    if name == 'chartMode' and not data and not (pos.x_advance or pos.x_offset or pos.y_offset):
        chart = True
        data.extend((29, 100, 0, 100, 0, 23, 23, 2, 0, 0, 0, 0, 0, 0, 0, 5))
        continue
    if chart and name != 'tail':
        if pos.x_advance or chart_done:
            sys.exit('Invalid chart sequence')
        axis = re.fullmatch(r'chart([XY])(\d+)', name)
        level = re.fullmatch(r'chartHeight(\d+)', name)
        if axis:
            x_tick, value = axis[1] == 'X', int(axis[2])
            if not value:
                chart_plot(4, 0, 0)
                chart_plot(5, 0 if x_tick else 900, 720 if x_tick else 0)
                continue
            data.extend((18, 0, 7))
            if x_tick:
                chart_plot(4, value * 100, 720)
                chart_plot(5, value * 100, 0)
            else:
                chart_plot(4, 900, value * 4)
                chart_plot(5, 0, value * 4)
            data.extend((18, 0, 0))
            chart_plot(0, -10 if x_tick else -212, -4 if x_tick else 20)
            data.extend(str(value).rjust(1 if x_tick else 10).encode('ascii'))
        elif level:
            height = int(level[1])
        elif re.fullmatch(r'chart(Stroke\d+|End)', name):
            x = pos.x_offset - 2500
            if (height is None or pos.y_offset != (height // 2 - 461) * 50
                    or x % 2500 or not 0 <= x <= 22500):
                sys.exit('Invalid chart location')
            if next_point is None:
                data.extend((18, 0, 4))
            elif next_point != (pos.x_offset, pos.y_offset):
                sys.exit('Disconnected chart stroke')
            chart_plot(4 if next_point is None else 5, x // 25, height)
            chart_done = name == 'chartEnd'
            if not chart_done:
                rise = int(name.removeprefix('chartStroke')) - 128
                next_point = pos.x_offset + 2500, pos.y_offset + rise * 50
            height = None
        elif not re.fullmatch(r'chart(Tile\d+|Column\d+|[XY]\d+(Part\d|Text))', name):
            sys.exit('Invalid chart command')
        continue
    if chart and not chart_done:
        sys.exit('Incomplete chart')
    if name in ('plotMode', 'plotMode8') and not data and not (pos.x_advance or pos.x_offset or pos.y_offset):
        plot = True
        data.extend([12] if name == 'plotMode' else [22, 8])
        continue
    if plot and name != 'tail':
        if pos.x_advance:
            sys.exit('Invalid PLOT advance')
        tile = re.fullmatch(r'plotTile(\d+)', name)
        if tile:
            i = int(tile[1])
            if (pos.x_offset, pos.y_offset) != (8000 * (i % 4), -6400 * (i // 4)):
                sys.exit('Misplaced PLOT tile')
            continue
        if re.fullmatch(r'plotField[0-3]V\d+', name) and not (pos.x_offset or pos.y_offset):
            continue
        if data[0] == 22:
            pen = re.fullmatch(r'plotPen([0-7])', name)
            if pen:
                data.extend([18, 0, int(pen[1])])
                continue
            if re.fullmatch(r'plotInk[0-7]Run\d+', name):
                continue
            vertex = re.fullmatch(r'plotPoint([0-7])', name)
            if not vertex or pos.x_offset % 50 or pos.y_offset % 50:
                sys.exit('Invalid MODE 8 vertex')
            bits = int(vertex[1])
            chart_plot(4 + (bits >> 2), pos.x_offset // 25 + (bits & 1),
                       1022 + pos.y_offset // 25 + ((bits >> 1) & 1))
            continue
        x, y = pos.x_offset, pos.y_offset + 25550
        if name.startswith('plotStroke'):
            x += 1200
        if x % 50 or y % 50 or not (0 <= x < 32000 and 0 <= y < 25600):
            sys.exit('Invalid PLOT location')
        if re.fullmatch(r'plotStroke\d+|plotOp80(Black)?', name):
            continue
        op = re.fullmatch(r'plotOp(4|5|6|20|21|22|68|69|70)(Black)?', name)
        if not op:
            sys.exit('Invalid PLOT glyph')
        data.extend((25, int(op[1])))
        data.extend((x // 25).to_bytes(2, 'little'))
        data.extend((y // 25).to_bytes(2, 'little'))
        continue
    if name == 'bitmapMode' and not data and not (pos.x_advance or pos.x_offset or pos.y_offset):
        bitmap = True
        data.extend((23, 22, 200, 0, 200, 0, 8, 16, 16, 128))
        continue
    if bitmap and name != 'tail':
        if pos.x_advance:
            sys.exit('Invalid bitmap advance')
        ink = re.fullmatch(r'bitmapInk([0-7])', name)
        if ink:
            px, py = pos.x_offset, pos.y_offset + 9950
            if px % 50 or py % 50 or not (0 <= px <= 9950 and 0 <= py <= 9950):
                sys.exit('Pixel outside 200 by 200 canvas')
            coords = (px // 25).to_bytes(2, 'little') + (py // 25).to_bytes(2, 'little')
            data.extend((19, 1, 16))
            data.extend(255 if int(ink[1]) & mask else 0 for mask in (1, 2, 4))
            data.extend((18, 0, 1, 25, 4))
            data.extend(coords)
            data.extend((25, 5))
            data.extend(coords)
        elif pos.x_offset or pos.y_offset or not re.fullmatch(r'bitmap(Pen[0-7]|(Seed|Field)[0-3]V\d+|[XY]\d+)', name):
            sys.exit('Invalid bitmap marker')
        continue
    bg = re.fullmatch(r'bg(\d+)R(\d+)', name)
    fg = re.fullmatch(r'ink(\d+)C(\d+)', name)
    colour = re.fullmatch(r'colour(\d+)', name)
    vertical = re.fullmatch(r'cursorY(\d+)', name)
    horizontal = re.fullmatch(r'tabAdvance([23])_(\d+)', name)
    if pending_paper and not fg or pending_tab and not vertical:
        sys.exit('Incomplete colour cell or TAB')
    shift = target['rowShift'] if row >= 32 and name.startswith('R') else 0
    if pos.x_offset or pos.y_offset != -1000 * (row if bg or fg else shift):
        sys.exit('Unexpected glyph displacement')
    if name == 'tail':
        if ramps and (row != 4 or column):
            sys.exit('Incomplete greyscale bands')
        break
    if name == 'rampMode' and not data and not pos.x_advance:
        ramps = True
        data.extend((22, 8, 18, 0, 1))
        continue
    if ramps:
        if name == 'rampReturn' and column == 32000 and pos.x_advance == -32000:
            row += 1
            column = 0
            continue
        bar = re.fullmatch(r'bar(\d+)W(\d+)G(\d+)', name)
        if not bar or int(bar[1]) != row or int(bar[2]) != pos.x_advance or row >= 4:
            sys.exit('Invalid greyscale rectangle')
        grey = int(bar[3])
        data.extend((19, 1, 16, grey, grey, grey, 25, 4))
        for value in (column // 25, 768 - 256 * row):
            data.extend(value.to_bytes(2, 'little'))
        data.extend((25, 97))
        data.extend((pos.x_advance // 25).to_bytes(2, 'little'))
        data.extend((0, 1))
        column += pos.x_advance
        continue
    cell = re.fullmatch(r'R(\d+)C(\d+)', name)
    if row >= target['rows'] and not (row == target['rows'] and not column and name.startswith('cr')):
        sys.exit('Only one empty trailing return is allowed beyond the visible screen')
    if name == 'colourMode8' and not pos.x_advance and not data:
        data.extend((22, 8))
        ink = 15
    elif colour and not pos.x_advance:
        value = int(colour[1])
        data.extend((17, value))
        if value >= 128:
            paper = value - 128
        else:
            ink = value
    elif bg and not pos.x_advance and int(bg[1]) == paper and int(bg[2]) == row:
        pending_paper = True
    elif fg and pending_paper and int(fg[1]) == ink and pos.x_advance == 600:
        if column >= target['columns'] or row >= target['rows']:
            sys.exit('Colour cell outside screen')
        data.append(int(fg[2]))
        column += 1
        pending_paper = False
    elif horizontal and not column and pos.x_advance == 600 * int(horizontal[1]) * int(horizontal[2]):
        column = pos.x_advance // 600
        pending_tab = True
    elif vertical and pending_tab and not pos.x_advance:
        row = int(vertical[1])
        data.extend((31, column, row))
        pending_tab = False
    elif cell:
        if int(cell[1]) != row or pos.x_advance != 600 or column >= target['columns']:
            sys.exit('Invalid position or output exceeds the font screen')
        column += 1
        data.append(int(cell[2]))
    elif name == 'paperCls' and not data and not pos.x_advance:
        data.append(12)
    elif name.startswith('cr'):
        if pos.x_advance != -600*column:
            sys.exit('Invalid return or output exceeds the font screen')
        data.extend(b'\r\n')
        column = 0
        row += 1
    else:
        sys.exit('Unfinished layout or a host-only display operation')
else:
    sys.exit('Standalone font did not finish in one layout')
sys.stdout.buffer.write(data)
