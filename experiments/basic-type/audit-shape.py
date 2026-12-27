"""Shape one compiled line, emitting only the verified sequential VDU stream."""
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
for info, pos in zip(buffer.glyph_infos, buffer.glyph_positions):
    name = font.get_glyph_name(info.codepoint)
    if name == 'erased' and pos.x_advance == 0:
        continue
    if name == 'tail':
        break
    cell = re.fullmatch(r'R(\d+)C(\d+)', name)
    if cell:
        if int(cell[1]) != row or pos.x_advance != 600 or column >= target['columns']:
            sys.exit('Invalid position or output exceeds the font screen')
        column += 1
        data.append(int(cell[2]))
    elif name == 'paperCls' and not data and not pos.x_advance:
        data.append(12)
    elif name.startswith('cr'):
        if pos.x_advance != -600*column or row >= target['rows']:
            sys.exit('Invalid return or output exceeds the font screen')
        data.extend(b'\r\n')
        column = 0
        row += 1
    else:
        sys.exit('Unfinished layout or a host-only display operation')
else:
    sys.exit('Standalone font did not finish in one layout')
sys.stdout.buffer.write(data)
