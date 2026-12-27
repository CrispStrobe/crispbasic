"""Position each printed line within the OpenType context and advance limits."""

BLOCK = 32


def measure(glyph, define, lookup, finish, ascii_codes, columns):
    glyph("columnStart")
    glyph("columnBlock")
    block_count = (columns + BLOCK - 1) // BLOCK
    define("blockInk", [glyph(f"blockInk{i}") for i in ascii_codes])
    define("columnBlocks", [glyph(f"columnBlock{i}") for i in range(1, block_count + 1)])
    define("columnRemainders", [glyph(f"columnRemainder{i}") for i in range(BLOCK)])
    define("columnWidths", [glyph(f"columnWidth{i}") for i in range(columns + 1)])

    lookup("openColumns", [f"sub {letter} by columnStart {letter};"
                           for letter in ["paperEol"] + [f"paperQ{i}" for i in ascii_codes]], phase=None)
    finish("startColumns", ["ignore sub [columnStart @ink paperEol] [@ink paperEol]';",
                            "sub [@ink paperEol]' lookup openColumns;"],
           ["columnStart", "@ink", "paperEol"])
    # Keep every context short by giving each complete block a marker.
    finish("markColumnBlocks", [
        "sub [columnStart paperEol @blockInk] " + "@ink " * (BLOCK - 1) + "@ink' by @blockInk;"
    ], ["columnStart", "paperEol", "@blockInk", "@ink"])
    finish("restoreBlockInk", [f"sub blockInk{i} by paperQ{i} columnBlock;" for i in ascii_codes])
    finish("numberColumnBlocks", [
        f"sub columnBlock{i} columnBlock' by columnBlock{min(i + 1, block_count)};"
        for i in range(1, block_count + 1)
    ] + ["sub columnBlock' by columnBlock1;"], ["paperEol", "@columnBlocks", "columnBlock"])

    for i in range(BLOCK):
        lookup(f"setRemainder{i}", [f"sub paperEol by columnRemainder{i} paperEol;"], phase=None)
    finish("countRemainder", [
        "sub [columnStart paperEol @columnBlocks] " + "@ink " * i +
        f"paperEol' lookup setRemainder{i};"
        for i in range(BLOCK)
    ], ["columnStart", "paperEol", "@columnBlocks", "@ink"])

    for i in range(block_count + 1):
        lookup(f"sumColumns{i}", [f"sub columnRemainder{j} by columnWidth{min(columns, i * BLOCK + j)};"
                                  for j in range(BLOCK)], phase=None)
    finish("measureColumns", [
        f"sub columnBlock{i} @columnRemainders' lookup sumColumns{i};"
        for i in range(1, block_count + 1)
    ] + ["sub @columnRemainders' lookup sumColumns0;"], ["paperEol", "@columnBlocks", "@columnRemainders"])


def carriage(glyph, define, finish, emit, marks, columns):
    returns = [glyph(f"cr{i}") for i in range(columns + 1)]
    for name in returns:
        marks.remove(name)
    define("carriageReturns", returns)
    finish("dropLayoutMarks", ["sub [columnStart @columnBlocks @breaks] by NULL;"])
    finish("carriage", ["sub @columnWidths by @carriageReturns;"])

    # Each GPOS adjustment is a signed 16-bit value. Several adjustments
    # on the same glyph provide the full return without extra output glyphs.
    emit("feature kern {")
    for start in range(0, columns, 54):
        emit(f"lookup returnAdvance{start} {{")
        for i in range(start + 1, columns + 1):
            emit(f"pos cr{i} <0 0 {-600 * min(54, i - start)} 0>;")
        emit(f"}} returnAdvance{start};")
    emit("} kern;")
