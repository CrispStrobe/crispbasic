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
pending_paper = pending_tab = False
for info, pos in zip(buffer.glyph_infos, buffer.glyph_positions):
    name = font.get_glyph_name(info.codepoint)
    if name == 'erased' and pos.x_advance == 0:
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
        break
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
