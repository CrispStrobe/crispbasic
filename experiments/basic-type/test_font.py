"""Shape actual programs with HarfBuzz and check the printed cells and positions."""
import io
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont

from build import BREAK, DEST, TARGET
from automaton import BASE as AUTOMATON_BASE, COLUMNS as AUTOMATON_COLUMNS, ROWS as AUTOMATON_ROWS

ROOT = Path(__file__).resolve().parents[2]
PAGE = Path(__file__).with_name("index.html").read_text()
TOTAL = re.search(r"<textarea[^>]*>(.*?)</textarea>", PAGE, re.S)[1]
SQUARES, FIB, HELLO = re.findall(r"`([^`]+)`", PAGE)
CASES = [
    (TOTAL, "".join(f"ADD {n} SUM {n*(n+1)//2}\n" for n in range(1, 7)) + "\nTOTAL 21\n"),
    (SQUARES, "".join(f"{n} x {n} = {n*n}\n" for n in range(1, 10))),
    (FIB, "0\n1\n1\n2\n3\n5\n8\n"),
    (HELLO, "".join(f"Hello, BASIC {n}\n" for n in range(1, 5))),
    ("PRINT ;6*7", "42\n"),
    ("PRINT ;15*15;100+155", "225255\n"),
    ('FOR I=1 TO 3\nFOR J=1 TO I\nPRINT "*";\nNEXT J\nPRINT\nNEXT I', "*\n**\n***\n"),
    ("A=144\nIF A>=100 THEN\nPRINT ;A\nELSE\nPRINT ;0\nENDIF", "144\n"),
    ("IF 3=4 THEN\nIF 1=1 THEN\nPRINT ;1\nENDIF\nELSE\nPRINT ;2\nENDIF", "2\n"),
    ("PRINT ;11+4*3", "23\n"),
    ("A=5\nB=2\nPRINT ;A-B\nPRINT ;A+B", "3\n7\n"),
    ('PRINT "FOR: PRINT 12"\nPRINT "Hi";\nPRINT "!"', 'FOR: PRINT 12\nHi!\n'),
    ("LET X=12:PRINT ;X:END:PRINT ;2", "12\n"),
    ("A=2\nFOR I=1 TO 5\nA=A+I\nNEXT\nPRINT \"Answer = \";A", "Answer = 17\n"),
    ("REM PRINT 7\n\nPRINT ;8", "8\n"),
]


def load_font(ext):
    font = TTFont(DEST / ("CrispBASICFont." + ext))
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    return hb.Font(hb.Face(data.getvalue()))


class StandaloneCases:
    def shape(self, font, program):
        buffer = hb.Buffer()
        buffer.add_str(program.replace("\n", chr(BREAK)))
        buffer.guess_segment_properties()
        hb.shape(font, buffer)
        result = ""
        row = column = 0
        for info, pos in zip(buffer.glyph_infos, buffer.glyph_positions):
            name = font.get_glyph_name(info.codepoint)
            cell = re.fullmatch(r"R(\d+)C(\d+)", name)
            if cell:
                self.assertEqual(int(cell[1]), row)
                self.assertEqual(pos.y_offset, -1000 * TARGET["rowShift"] if row >= 32 else 0)
                result += chr(int(cell[2]))
                column += 1
                self.assertEqual(pos.x_advance, 600)
            elif name.startswith("cr"):
                result += "\n"
                self.assertEqual(pos.x_advance, -600 * min(TARGET["columns"], column))
                row += 1
                column = 0
            else:
                self.assertEqual(pos.x_advance, 0, name)
        return result

    def test_print_spacing(self):
        for font in self.fonts:
            for gap in ['', ' ', '  ', '   ', '    ', ' ' * 8, ' ' * 9, '\u00a0', '\u202f']:
                with self.subTest(gap=gap):
                    self.assertEqual(self.shape(font, f"FOR I=1 TO 9:S=S+I:NEXT I:PRINT{gap};S"), "45\n")
                    self.assertEqual(self.shape(font, f'PRINT{gap}"PRINT  ;S"'), "PRINT  ;S\n")

    def test_integer_division(self):
        for font in self.fonts:
            for expr, result in [('255 DIV 7', 36), ('255 MOD 7', 3), ('(17 MOD 5)*4', 8),
                                 ('5+20 DIV 3*2', 17), ('200 DIV 10 MOD 6', 2), ('0 MOD 1', 0)]:
                self.assertEqual(self.shape(font, 'PRINT ;' + expr), str(result) + '\n')
            for op in ('DIV', 'MOD'):
                self.assertIn('ERR', self.shape(font, 'PRINT ;42 ' + op + ' 0'))

    def test_computed_characters(self):
        for font in self.fonts:
            self.assertEqual(self.shape(font, "FOR I=1 TO 5:PRINT CHR$I+64;:NEXT I"), "ABCDE")
            self.assertEqual(self.shape(font, "PRINT CHR$34;CHR$58;CHR$126"), '":~\n')
            self.assertEqual(self.shape(font, 'PRINT "£";CHR$163'), "££\n")
            self.assertIn("ERR", self.shape(font, "PRINT CHR$31"))

    def test_string_register(self):
        cases = [
            ("PRINT A$:PRINT ;LEN(A$)", "\n0\n"),
            ('A$="":FOR I=1 TO 5:A$=A$+CHR$I+64:NEXT I:PRINT A$:PRINT ;LENA$+1', "ABCDE\n6\n"),
            ('A$="x":A$+=CHR$34:PRINT "[";A$;A$;"]":A$="":PRINT A$', '[x"x"]\n\n'),
            ('A$="x":PRINT A$;', "x"),
            ('A$="a":A$=CHR$126:PRINT A$', "~\n"),
            ('FOR I=1 TO 24:A$+="a":NEXT I:PRINT A$:PRINT ;LENA$', "a" * 24 + "\n24\n"),
            ('FOR I=1 TO 25:A$+="a":NEXT I:PRINT A$', "ERR"),
            ('A$+=CHR$31:PRINT A$', "ERR"),
            ('A$=:PRINT A$', "ERR"),
        ]
        for font in self.fonts:
            for source, expected in cases:
                with self.subTest(program=source):
                    self.assertEqual(self.shape(font, source), expected)

    def test_programs(self):
        for font in self.fonts:
            for source, expected in CASES:
                with self.subTest(program=source):
                    self.assertEqual(self.shape(font, source), expected)

    def test_bounds_and_fresh_state(self):
        for font in self.fonts:
            self.assertIn("ERR", self.shape(font, "PRINT 255+1"))
            self.assertIn("LIMIT", self.shape(font, "FOR I=1 TO 121\nA=2\nNEXT"))
            self.assertEqual(self.shape(font, "A=3:PRINT A"), "3\n")
            self.assertEqual(self.shape(font, "PRINT 0"), "0\n")
            self.assertEqual(self.shape(font, "PRINT ,0;,10;,100"), "         0        10       100\n")

    def test_standalone_budget_and_line_aliases(self):
        for font in self.fonts:
            for marker in [":", TARGET["separator"], *TARGET["lineAliases"]]:
                line = marker.join(["FOR I=1 TO 119", "A=I", "NEXT I", "PRINT ;A"])
                self.assertEqual(self.shape(font, line), "119\n")
                self.assertEqual(self.shape(font, line + marker + "END"), "119\nLIMIT")
                if marker != ":":
                    self.assertEqual(self.shape(font, "REM ignore:PRINT 4" + marker + "PRINT 7"), "7\n")
            self.assertEqual(self.shape(font, 'PRINT "A:B":REM comment:PRINT 7'), 'A:B\n')

    def test_expanded_screen(self):
        sizes = [31, 32, 33, 54, 55, 96, 143, TARGET["columns"], TARGET["columns"] + 16]
        for font in self.fonts:
            for size in sizes:
                with self.subTest(columns=size):
                    line = "X" * size
                    self.assertEqual(self.shape(font, f'PRINT "{line}":PRINT "Y"'), line + "\nY\n")
            for prefix in ("", "WIDE:"):
                with self.subTest(wide=bool(prefix)):
                    source = prefix + "FOR I=1 TO 10:PRINT ,I;:NEXT I:PRINT:PRINT ;I"
                    expected = "".join(f"{i:10}" for i in range(1, 11)) + "\n11\n"
                    self.assertEqual(self.shape(font, source), expected)
            source = f'FOR I=1 TO {TARGET["rows"]}:PRINT ;I:NEXT I'
            self.assertEqual(self.shape(font, source), "".join(f"{i}\n" for i in range(1, TARGET["rows"] + 1)))

    def test_signed_font(self):
        for font in self.fonts:
            for program, text in [
                ('A=-12500:FOR I=1 TO 10000:A=A+1:NEXT I:PRINT ;A:PRINT ;I', '-2500\n10001\n'),
                ('A=-1:IF A<0 THEN:PRINT "A: ";:PRINT ;A:ELSE:PRINT "bad":ENDIF', 'A: -1\n'),
                ('FOR I=0 TO 2:FOR J=1 TO 3:PRINT ;J;:NEXT J:PRINT ;I:NEXT I', '1230\n1231\n1232\n'),
                ('A=1:IF A=0 THEN:PRINT "no":ELSE:PRINT "yes":ENDIF', 'yes\n'),
                ('A=1:IF A=0 THEN:PRINT "no"', 'ERR'),
                ('A=-99999:PRINT ,A;:B=23:PRINT ,B', '    -99999        23\n'),
                ('A=1234:B=5678:A=A-B:PRINT A', '-4444\n'),
                ('A=1:FOR I=1 TO 10:A=A+I:NEXT I:PRINT A', '56\n'),
                ('A=1250000:MA=A:A=3000000:A=A-MA:PRINT ;A', '1750000\n'),
                ('A=-1:MA=A:A=23:MF=A:A=405:MK=A:A=7000000:MP=A:'
                 'A=MP:A=A+MK:A=A-MF:A=A+MA:PRINT ;A', '7000381\n'),
                ('A=13:PRINT #4A;:PRINT #5A;:PRINT #6A;:PRINT', '  13   13    13\n'),
                ('A=9999999:A=A+1:PRINT A', 'ERR'),
                ('A=-9999999:A=A-1:PRINT A', 'ERR'),
                ('A=10000000:PRINT A', 'ERR'),
                ('FOR I=1 TO 0:A=A+1:NEXT I:PRINT A', 'ERR'),
                ('A=:PRINT A', 'ERR'),
                ('A=3:NEXT I:PRINT A', 'ERR'),
            ]:
                with self.subTest(program=program):
                    self.assertEqual(self.shape(font, 'WIDE:' + program), text)


class FontTest(StandaloneCases, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fonts = [load_font(ext) for ext in ("ttf", "woff2")]

    def test_family(self):
        for suffix in ("ttf", "woff2"):
            with TTFont(DEST / ("CrispBASICFont." + suffix)) as font:
                self.assertEqual(font["name"].getBestFamilyName(), "CrispBASIC Font")
                self.assertEqual(font["name"].getDebugName(6), "CrispBASICFont-Desktop")

    def test_editor_output_cannot_execute(self):
        with TTFont(DEST / 'output.woff2') as font:
            self.assertNotIn('GSUB', font)
            self.assertNotIn('GPOS', font)
            self.assertTrue(set(range(32, 127)).issubset(font.getBestCmap()))

    def test_saved_instruction_addresses(self):
        # Programs and continuations exported with 1.600 use these addresses.
        saved = {0xF4123: "pQ65", 0xF5539: "wideResume", 0xF5638: "lit07",
                 0xF5824: "opChar65", 0xF5AA4: "rStrC65", 0xFADB5: "pDiv",
                 0xFADB6: "pMod", 0xFADB7: "dDiv", 0xFADB8: "dMod"}
        with TTFont(DEST / "CrispBASICFont.ttf") as font:
            cmap = font.getBestCmap()
            for address, name in saved.items():
                self.assertEqual(cmap.get(address), name)
                self.assertEqual(TARGET["stateBase"] + font.getGlyphID(name), address)

    def test_shared_layout(self):
        with TTFont(DEST / "CrispBASICFont.ttf") as ttf, TTFont(DEST / "CrispBASICFont.woff2") as web:
            for tag in ("GSUB", "GPOS", "GDEF", "cmap", "hmtx"):
                self.assertTrue(ttf.getTableData(tag) == web.getTableData(tag), tag)

    def test_wide_indirect_addressing_and_extended_run(self):
        setup = ":".join(f"B={address}:A={address - 8}:M(B)=A" for address in range(16))
        reads = ":".join(f"B={address}:A=M(B):PRINT ;A" for address in reversed(range(16)))
        for font in self.fonts:
            self.assertEqual(self.shape(font, "WIDE:" + setup + ":" + reads),
                             "".join(f"{address - 8}\n" for address in reversed(range(16))))
            self.assertEqual(self.shape(font, "WIDE:B=-1:A=M(B):PRINT ;A"), "ERR")
            self.assertEqual(self.shape(font, "WIDE:B=16:M(B)=A:PRINT ;A"), "ERR")
            program = "WIDE:A=0:B=1:" + "A=A+B:" * 2100 + "PRINT ;A"
            self.assertEqual(self.shape(font, program), "2100\n")

    def test_cellular_automaton(self):
        def verify(rule, seed, rows):
            bits = [int(bit) for bit in seed]
            codes = [rule + 6, 0, *[2 + bit for bit in bits], 1, *([4] * rows), 5]
            stream = "".join(chr(AUTOMATON_BASE + code) for code in codes) + " " * 1024
            expected = []
            for _ in range(rows):
                expected.append("".join(".#"[bit] for bit in bits) + "\n")
                padded = [0, *bits, 0]
                bits = [(rule >> (4 * a + 2 * b + c)) & 1 for a, b, c in zip(padded, padded[1:], padded[2:])]
            for font in self.fonts:
                self.assertEqual(self.shape(font, stream), "".join(expected))

        for rule in range(256):
            verify(rule, "001011100", 3)
        verify(30, "0" * (AUTOMATON_COLUMNS - 1) + "1", AUTOMATON_ROWS)

    def test_continuation(self):
        base = TARGET["stateBase"]
        for font in self.fonts:
            program = "FOR A=1 TO 90:B=A:NEXT A:PRINT B"
            self.assertEqual(self.shape(font, program), "90\n")
            state = list(map(ord, program))
            for expected in [32, 64, 91]:
                buffer = hb.Buffer()
                buffer.add_codepoints(state)
                buffer.guess_segment_properties()
                hb.shape(font, buffer, {"rlig": False, "grun": True})
                ids = [g.codepoint for g in buffer.glyph_infos
                       if font.get_glyph_name(g.codepoint) != "erased"]
                names = [font.get_glyph_name(gid) for gid in ids]
                self.assertIn(f"rA{expected}", names)
                if expected == 91:
                    self.assertEqual(names[:4], ["R0C57", "R0C48", "cr2", "tail"])
                else:
                    self.assertEqual(names[0], "busy")
                    self.assertIn("limit90", names)
                    state = [base] + [base + gid for gid in ids[1:]]

    def test_string_register_continuation(self):
        base = TARGET["stateBase"]
        program = 'A$="x":FOR I=1 TO 90:A=I:NEXT I:PRINT A$'
        for font in self.fonts:
            state = list(map(ord, program))
            for batch in range(3):
                buffer = hb.Buffer()
                buffer.add_codepoints(state)
                buffer.guess_segment_properties()
                hb.shape(font, buffer, {"rlig": False, "grun": True})
                ids = [g.codepoint for g in buffer.glyph_infos
                       if font.get_glyph_name(g.codepoint) != "erased"]
                names = [font.get_glyph_name(gid) for gid in ids]
                self.assertIn("rStrC120", names)
                if batch < 2:
                    self.assertEqual(names[0], "busy")
                    state = [base] + [base + gid for gid in ids[1:]]
                else:
                    self.assertEqual(names[:3], ["R0C120", "cr1", "tail"])

    @unittest.skipUnless(os.getenv("CRISP_FONT_NATIVE"), "native comparison disabled")
    def test_native(self):
        with tempfile.TemporaryDirectory() as d:
            file = Path(d) / "example.bas"
            for source, expected in CASES:
                with self.subTest(program=source):
                    file.write_text(source + "\n")
                    native = subprocess.check_output(["node", "bin/crispbasic.mjs", file], cwd=ROOT)
                    self.assertEqual(native.decode().replace("\r\n", "\n"), expected)


if __name__ == "__main__":
    unittest.main()
