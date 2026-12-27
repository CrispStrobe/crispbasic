"""Generate the byte machine's fixed-size printable ASCII string register."""

CAPACITY = 24
TOKENS = "StrClear StrSet StrAppend StrRead StrLen".split()


def memory(glyph, define, lookup, ascii_codes):
    define("stringBytes", [glyph(f"rStrC{i}") for i in ascii_codes])
    define("stringCells", ["@stringBytes", glyph("rStrGap")])
    for name in ("strBoot", "strWrite", "rStrHead"):
        glyph(name)
    define("stringOpcodes", ["pStr" + op for op in ("Clear", "Set", "Append", "Read", "Len")])
    lookup("stringBoot", ["sub boot' @stringOpcodes by strBoot;"], ["boot", "@stringOpcodes"])


def lexer(lookup, spell):
    lookup("stringTokens", [
        f"sub {spell('A$=')} quoteStart quoteEnd by pStrClear;",
        f"sub {spell('A$=A$+')} by pStrAppend;",
        f"sub {spell('A$+=')} by pStrAppend;",
        f"sub {spell('A$=')} by pStrSet;",
        f"sub {spell('LEN(A$)')} by pStrLen;",
        f"sub {spell('LENA$')} by pStrLen;",
        f"sub {spell('A$')} by pStrRead;",
    ])


def length(lookup):
    # With gaps filtered out, the longest matching backtrack gives the length.
    lookup("stringLength", [f"sub {'@stringBytes ' * n}wStrLen' by wV{n};"
                            for n in range(CAPACITY, -1, -1)],
           ["@stringBytes", "wStrLen"], phase=None)


def edit(glyph, define, lookup, ascii_codes):
    define("stringWrites", [glyph(f"strNew{i}") for i in ascii_codes])
    lookup("blankStringCell", ["sub @stringCells by rStrGap;"], phase=None)
    lookup("acceptStringClear", ["sub [wStrClear wEol] by valid;"], phase=None)
    cells = "@stringCells' lookup blankStringCell " * CAPACITY
    clear = "wStrClear' lookup acceptStringClear wEol' lookup acceptStringClear"
    lookup("resetString", [f"sub rStrHead' {cells}{tail};"
                           for tail in (clear, "wStrSet @texts wEol", "wStrSet wChr @texts wEol")],
           ["rStrHead", "@stringCells", "@work"], phase=None)

    lookup("markStringGap", ["sub rStrGap by strWrite;"], phase=None)
    lookup("findStringGap", ["sub rStrHead' rStrGap' lookup markStringGap;"],
           ["rStrHead", "rStrGap"], phase=None)
    lookup("putStringByte", [f"sub strWrite' [wStrSet wStrAppend] {chr_op}wQ{i} wEol by strNew{i};"
                             for chr_op in ("", "wChr ") for i in ascii_codes] + ["sub strWrite' by rStrGap;"],
           ["strWrite", "@work"], phase=None)
    lookup("fillStringGap", ["sub rStrHead' strWrite' lookup putStringByte;"],
           ["rStrHead", "strWrite"], phase=None)
    lookup("commitStringByte", ["sub @stringWrites by @stringBytes;"], phase=None)
    lookup("acceptStringEdit", ["sub [wStrSet wStrAppend wChr @texts wEol] by valid;"], phase=None)
    lookup("commitString", [
        "sub rStrHead' @stringWrites' lookup commitStringByte "
        "[wStrSet wStrAppend]' lookup acceptStringEdit " + chr_op +
        "@texts' lookup acceptStringEdit wEol' lookup acceptStringEdit;"
        for chr_op in ("", "wChr' lookup acceptStringEdit ")
    ], ["rStrHead", "@stringWrites", "@work"], phase=None)
    lookup("editStringBank", ["sub rStrHead' lookup resetString lookup findStringGap "
                             "lookup fillStringGap lookup commitString;"], phase=None)


def read(glyph, define, lookup, ascii_codes):
    for name in ("strSlot", "strReadGap", "strBlank"):
        glyph(name)
    define("stringReadBytes", [glyph(f"strRead{i}") for i in ascii_codes])
    define("stringReadCells", ["@stringReadBytes", "strReadGap"])
    define("stringReadBridge", ["@stringCells", "@stringReadCells"])
    slots = " ".join(["strSlot"] * CAPACITY)
    lookup("expandString", [f"sub wStrRead by {slots};"], phase=None)

    # Slot i is exactly CAPACITY steps past memory cell i in this filtered
    # view. Keep the filled slots visible until the entire copy is complete.
    bridge = "@stringReadBridge " * (CAPACITY - 1)
    lookup("copyStringByte", [f"sub rStrC{i} {bridge}strSlot' by strRead{i};" for i in ascii_codes]
           + [f"sub rStrGap {bridge}strSlot' by strReadGap;"],
           ["@stringReadBridge", "strSlot"], phase=None)
    fields = " ".join(["strSlot' lookup copyStringByte"] * CAPACITY)
    lookup("readString", [f"sub {fields};"], phase=None)
    lookup("releaseStringByte", ["sub @stringReadBytes by @texts;", "sub strReadGap by strBlank;"], phase=None)
    fields = " ".join(["@stringReadCells' lookup releaseStringByte"] * CAPACITY)
    lookup("releaseString", [f"sub {fields};"], phase=None)
    lookup("printString", ["sub wPrint wStrRead' lookup expandString lookup readString lookup releaseString;"],
           ["wPrint", "wStrRead"], phase=None)
