"""Check the desktop font with default shaping features and the editable DOCX."""
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile

import uharfbuzz as hb
from fontTools.ttLib import TTFont
from test_font import StandaloneCases
from desktop_sample import DEST, SAMPLES, W, FAMILY


class DesktopTest(StandaloneCases, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font = hb.Font(hb.Face((DEST / 'CrispBASICFont-Desktop.ttf').read_bytes()))
        cls.fonts = [cls.font]

    def check_output(self, program, expected):
        self.assertEqual(self.shape(self.font, program).removesuffix("\n"), expected)

    def test_long_program(self):
        self.check_output("FOR I=1 TO 119:A=I:NEXT I:PRINT ;A", "119")
        self.check_output("FOR I=1 TO 5:PRINT;I*I;:NEXT", "1491625")
        self.check_output("IF 2<3 THEN:PRINT;5:ELSE:PRINT;9:ENDIF", "5")
        self.check_output("PRINT;12*12:PRINT;15*15", "144\n225")

    def test_family(self):
        with TTFont(DEST / 'CrispBASICFont-Desktop.ttf') as font:
            self.assertEqual(FAMILY, "CrispBASIC Font")
            self.assertEqual(font['name'].getBestFamilyName(), FAMILY)
            self.assertEqual(font['name'].getDebugName(6), 'CrispBASICFont-Desktop')

    def test_examples(self):
        for program, expected in zip(SAMPLES, ['42', '144', '14', '156', '45', 'Hello BASIC'], strict=True):
            with self.subTest(program=program):
                self.check_output(program, expected)

    def test_edits(self):
        self.check_output('PRINT;9*8', '72')
        self.check_output('PRINT;7-1-2+1', '5')
        self.check_output('B=7:A=3:PRINT;B-A', '4')
        self.check_output('FOR I=0 TO 9:PRINT;I;:NEXT I', '0123456789')
        self.check_output('PRINT "PRINT;6*7"', 'PRINT;6*7')

    def test_desktop_input(self):
        self.check_output(' \u00a0pRiNt ; 9 * 8 \u202f ', '72')
        self.check_output(' a = 8 : b = 5 : pRINt ; a * b ', '40')
        self.check_output('  foR i = 1 tO 5 : pRiNt ; i ; : nExT i ', '12345')
        self.check_output(' print "  MixEd “print” ; a * B  "  ', '  MixEd "print" ; a * B  ')
        self.check_output(' print “MiXeD  pRiNT ; ‘a’ "x"” ', "MiXeD  pRiNT ; `a' \"x\"")
        self.check_output(' print “a  b\u00a0c\u202fd” ', 'a  b c d')

    def test_parentheses(self):
        self.check_output('print ; ( 2 + 3 ) * ( 4 - 1 )', '15')
        self.check_output('print ; 2 * (3 + 4 * 5) - 6', '40')
        self.check_output('print ; (18 - 2 - 5) + 3', '14')

    def test_document(self):
        with ZipFile(DEST / 'CrispBASIC-Examples.docx') as document:
            tree = ElementTree.fromstring(document.read('word/document.xml'))
        runs = [(r.findtext(f'{{{W}}}t'), r.find(f'.//{{{W}}}rFonts').get(f'{{{W}}}ascii'))
                for r in tree.iter(f'{{{W}}}r')]
        self.assertEqual([r for r in runs if r[1] in ('Courier New', FAMILY)],
                         [(source, family) for source in SAMPLES for family in ('Courier New', FAMILY)])

    def test_worksheet_inherits_font_on_return(self):
        ns = {'w': W}
        with ZipFile(DEST / 'CrispBASIC-Worksheet.docx') as document:
            styles = ElementTree.fromstring(document.read('word/styles.xml'))
            tree = ElementTree.fromstring(document.read('word/document.xml'))
        style = styles.find("w:style[@w:styleId='BasicLine']", ns)
        self.assertEqual(style.find("w:next", ns).get(f'{{{W}}}val'), 'BasicLine')
        self.assertEqual(style.find("w:rPr/w:rFonts", ns).get(f'{{{W}}}ascii'), FAMILY)
        lines = tree.findall('.//w:p', ns)[-2:]
        self.assertEqual([p.findtext('w:r/w:t', namespaces=ns) for p in lines], ['PRINT;6*7', ''])
        self.assertEqual(lines[0].find('w:r/w:rPr/w:rFonts', ns).get(f'{{{W}}}ascii'), FAMILY)
        self.assertEqual(lines[1].find('w:pPr/w:pStyle', ns).get(f'{{{W}}}val'), 'BasicLine')


if __name__ == '__main__':
    unittest.main()
