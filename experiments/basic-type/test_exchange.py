"""Verify signed comparisons and field layout in the actual font."""

import unittest

import uharfbuzz as hb

from build import DEST
from exchange import BASE, CELLS, DIGITS, STEPS


LINE = BASE + 0x17A
END = BASE + 0x17B


def memory(values):
    packed = [[1, *map(int, f"{value:03d}")] if value >= 0
              else [0, *(9 - int(digit) for digit in f"{-value:03d}")]
              for value in values]
    return [BASE] + [BASE + 0x10 + 10 * i + packed[i][place]
                     for place in range(DIGITS) for i in range(CELLS)]


def compare(left, right):
    return BASE + 0x100 + 10 * left + right


def print_row():
    return list(range(BASE + 0x170, BASE + 0x170 + CELLS)) + [LINE]


def stooge(left, right):
    yield compare(left, right)
    if right - left > 1:
        third = (right - left + 1) // 3
        yield from stooge(left, right - third)
        yield from stooge(left + third, right)
        yield from stooge(left, right - third)


class ExchangeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font = hb.Font(hb.Face((DEST / "CrispBASICFont.ttf").read_bytes()))

    def shape(self, program):
        buf = hb.Buffer()
        buf.add_codepoints(program)
        buf.guess_segment_properties()
        hb.shape(self.font, buf)
        return [(self.font.get_glyph_name(info.codepoint), pos.x_advance)
                for info, pos in zip(buf.glyph_infos, buf.glyph_positions)
                if self.font.get_glyph_name(info.codepoint) != "erased"]

    def check_rows(self, program, rows):
        result = self.shape(program)
        expected = []
        for row, values in enumerate(rows):
            expected.extend((f"R{row}C{ord(c)}", 600) for value in values for c in f"{value:10d}")
            expected.append(("cr100", -60000))
        self.assertEqual(result[:len(expected) + 1], expected + [("tail", 0)])

    def test_long_network_reuses_live_values(self):
        operations = list(stooge(0, CELLS - 1))
        self.assertGreaterEqual(len(operations), 364)
        for values in ([9, -1, 999, 0, -999, 10, -101, 9, 20, -35],
                       [-35, 20, 9, -101, 10, -999, 0, 999, -1, 9]):
            with self.subTest(values=values):
                self.check_rows(memory(values) + operations + print_row() + [END], [sorted(values)])

    def test_arbitrary_order_and_snapshots(self):
        initial = [20, 2, 0, -4, 4, 1, -22, 200, -2, 22]
        swapped = [20, 2, 0, -4, 4, 1, 22, 200, -2, -22]
        program = memory(initial) + print_row() + [compare(9, 6)] + print_row()
        program += [compare(6, 9), compare(1, 0)] + print_row() + [END]
        self.check_rows(program, [initial, swapped, initial])

    def test_cursor_gates_real_swaps(self):
        def command(guard, modifier):
            return BASE + 0x1000 + 64 * guard + modifier

        # Set the index to 10. Probe 0 > 1, selecting 11 if true.
        # Only the selected branch swaps. The next comparison both
        # swaps and follows the greater value to its original address.
        operations = [command(20, 41 + 10), BASE + 0x17C,
                      command(10, 1 + 11), compare(0, 1),
                      command(10, 0), compare(2, 3),
                      command(11, 0), compare(3, 4),
                      command(11, 21 + 2), compare(0, 2),
                      command(2, 0), compare(4, 5)]
        for inputs, expected in [([9, 1, 2, 3, 4, 5], [2, 1, 9, 4, 5, 3]),
                                 ([1, 9, 2, 3, 4, 5], [1, 9, 3, 2, 4, 5])]:
            self.check_rows(memory(inputs + [0]*4) + operations + print_row() + [END],
                            [expected + [0]*4])

    def test_requires_end_within_budget(self):
        start = memory([0] * CELLS)
        exact = start + [compare(0, 9)] * (STEPS - 1) + [END]
        self.assertIn(("tail", 0), self.shape(exact))
        beyond = start + [compare(0, 9)] * STEPS + [END]
        for program, text in [(beyond, "LIMIT"), (start + [END, LINE], "ERR")]:
            with self.subTest(status=text):
                result = self.shape(program)
                self.assertEqual(result[:len(text)], [(f"R0C{ord(c)}", 600) for c in text])
                self.assertNotIn(("tail", 0), result)


if __name__ == "__main__":
    unittest.main()
