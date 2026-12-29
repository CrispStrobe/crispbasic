"""Generate a small BASIC interpreter as OpenType lookups."""
import json
import automaton
import bitmap
import plot
import chart
import hofstadter
import word32
import collatz
import decisions
import packed_display
import factorial
import fibonacci
import layout
import membership
import packed_print
import logic_puzzle
import switches
import exchange
import screen
import small_sort
import string_bank
import transforms
import wide
from pathlib import Path
from shutil import copyfile
from fontTools.ttLib.tables.DefaultTable import DefaultTable
from fontTools.fontBuilder import FontBuilder
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from letters import draw

DEST = Path(__file__).resolve().parents[2] / ".build" / "basic-type"
TARGET = json.loads(Path(__file__).with_name("target.json").read_text())
N, TICKS = TARGET["maxValue"] + 1, TARGET["steps"]
STANDALONE = TARGET["standaloneSteps"]
ROWS, COLS = TARGET["rows"], TARGET["columns"]
TAB_ROWS, TAB_COLS = TARGET["tabRows"], TARGET["tabColumns"]
VARS = TARGET["registers"]
IF_DEPTH = TARGET["ifDepth"]
COMPARISONS = TARGET["comparisons"]
PRINTABLE = list(range(32, 127)) + [ord("£")]
# U+21B5 stands for a physical newline, including inside REM.
BREAK = ord(TARGET["separator"])
glyphs = {".notdef": draw("?")}
widths = {".notdef": 600}
marks = []
code, phases = [], []
emit = code.append


def glyph(name, text="", row=0):
    assert name not in glyphs, name
    glyphs[name] = draw(text, row)
    widths[name] = 600 * len(text)
    if not text:
        marks.append(name)
    return name


def group(seq):
    return "[" + " ".join(seq) + "]"


def define(name, seq):
    emit(f"@{name} = {group(seq)};")


def lookup(name, rules, visible=None, phase="prepare"):
    if name in ("wideFuse", "equality", "stringTokens", "targets", "requireDigits",
                             "bitPrint", "memberWriteWord", "memberSeparatorCut"):
        # Earlier passes retire spaces and other tokens by replacing them
        # with an inert mark. Preserve adjacency across those slots.
        visible = [m for m in marks if m != "erased"]
    flags = ""
    if visible:
        flags = f"lookupflag UseMarkFilteringSet {group(visible)};"
    emit(f"lookup {name} useExtension {{ {flags}")
    code.extend(rule.replace("by NULL;", "by erased;") for rule in rules)
    emit(f"}} {name};")
    if phase:
        phases.append((phase, name))


def tick(name, rules, visible=None):
    if name in ("skip", "coordinates", "position", "printing"):
        # Keep complex dispatch tables out of the repeated validation path.
        lookup(name + "Body", rules, visible, None)
        lookup(name, [f"sub {group(visible)}' lookup {name}Body;"], visible, "step")
    else:
        lookup(name, rules, visible, "step")


def src(c):
    return f"u{ord(c)}"


def spell(word):
    return " ".join(map(src, word))


def lexer():
    chars = [glyph(f"u{i}", chr(i)) for i in PRINTABLE] + [glyph(f"u{BREAK}", ":")]
    define("chars", chars)
    chars.extend(glyph(f"u{i}", c) for i, c in layout.EXTRA.items())
    define("inputLine", chars)
    glyph("boot")
    glyph("eof")
    # Anchor both ends before folding characters into tokens.
    lookup("openLine", [f"sub {c} by boot {c};" for c in chars], phase=None)
    lookup("startLine", ["ignore sub @inputLine @inputLine';", "sub @inputLine' lookup openLine;"])
    lookup("endLine", [f"sub {c} by {c} eof;" for c in chars], phase=None)
    lookup("lastChar", ["ignore sub @inputLine' @inputLine;", "sub @inputLine' lookup endLine;"])

    wide_syntax = wide.generate(glyph, define, lookup, group, BREAK, len(str(TARGET["wideMax"])), PRINTABLE)
    # If the shaper gives up before cleanup, leave a visible diagnostic
    # on the execution head while preserving its zero-width mark class.
    glyphs["wideHead"] = draw("LIMIT")

    # Protect string data before recognizing keywords or stripping whitespace.
    quoted = [f"pQ{i}" if i != 34 else glyph("quoteEnd") for i in PRINTABLE]
    glyph("quoteStart")
    define("quoted", quoted)
    define("commentable", ["@charsPRINTABLE", "@quoted", "quoteStart", "@pending"])
    layout.quotes(glyph, define, lookup, group, PRINTABLE)
    words = {"DIV": "Div", "MOD": "Mod", "PRINT": "Print", "FOR": "For", "NEXT": "Next", "TO": "To",
             "CLS": "Cls", "CHR$": "Chr", "TAB": "Tab", "LET": "Let", "REM": "Rem", "END": "End",
             "IF": "If", "THEN": "Then", "ELSE": "Else", "ENDIF": "Endif",
             **{k: v for k, v in COMPARISONS.items() if len(k) == 2}}
    # Consume the gap as part of PRINT. Leaving another erased mark here
    # can suppress the last output of a named NEXT in desktop shapers.
    # Quotes have already converted literal spaces into data tokens.
    keyword_rules = [f"sub {spell('PRINT' + ' ' * count)} by pPrint;" for count in range(8, 0, -1)]
    lookup("keywords", keyword_rules + [f"sub {spell(w)} by p{t};" for w, t in words.items()])
    glyph("comment")
    lookup("comments", ["sub [pRem comment] @commentable' by comment;"])
    lookup("strip", [f"sub {c} by NULL;" for c in ["comment", "pRem", "u32", "pLet"]])
    string_bank.lexer(lookup, spell)
    lookup("stripQuotes", ["sub [quoteStart quoteEnd] by NULL;"])
    lookup("targets", [f"sub {src(v)} u61 by pSet{v};" for v in VARS])
    # An assignment-shaped token directly after IF denotes an equality.
    lookup("equality", [f"sub pIf pSet{v}' by p{v} pEq;" for v in VARS])
    lookup("numbers", [f"sub {spell(f'{i:02}')} by pV{i};" for i in range(N)])
    raw = {src(v): v for v in VARS}
    raw.update({src(str(i)): f"V{i}" for i in range(10)})
    raw.update({src(k): v for k, v in COMPARISONS.items() if len(k) == 1})
    raw.update({"u58": "Eol", f"u{BREAK}": "Eol", "eof": "Eol",
                "u44": "Comma", "u43": "Plus", "u45": "Minus", "u42": "Times", "u59": "Semi"})
    raw.update({"u40": "Open", "u41": "Close"})
    lookup("tokens", [f"sub {c} by p{raw.get(c, 'Bad')};" for c in chars + ["eof"]])
    layout.parentheses(define, lookup, N)
    string_bank.memory(glyph, define, lookup, PRINTABLE)
    registers = "tail " + " ".join(f"r{v}0" for v in VARS)
    lookup("memory", [f"sub boot by {registers};",
                      f"sub strBoot by {registers} rStrHead " + " ".join(["rStrGap"] * string_bank.CAPACITY) + ";"])
    return wide_syntax


def loops():
    # Keep one frame immediately after each active header. The closest frame
    # supplies the counter and saved limit to NEXT, including inside a loop.
    for name in ("push", "counterSlot", "limitSlot", "retired", "again"):
        glyph(name)
    tick("anchorLoop", ["sub wTo @values dEol' by push;"], ["wTo", "@values", "dEol"])
    tick("pushFrame", ["sub push by counterSlot limitSlot anchor;"])
    lookup("saveCounter", [f"sub wSet{v} counterSlot' by count{v};" for v in VARS],
           ["@sets", "counterSlot"], phase=None)
    # Share this large dispatch table across ticks. Revalidating 256
    # contexts per step can exhaust the shaper's GSUB validation budget.
    lookup("saveLimitValue", [f"sub wV{i} limitSlot' by limit{i};" for i in range(N)],
           ["@values", "limitSlot"], phase=None)
    tick("saveLoopFrame", ["sub counterSlot' lookup saveCounter;", "sub limitSlot' lookup saveLimitValue;"])
    lookup("pastEnd", [f"sub limit{i} wNext' @sets {group(f'wV{j}' for j in range(i+1,N))} by finished;"
                       for i in range(N-1)], ["@limits", "wNext", "@sets", "@values"], phase=None)
    tick("testLimit", ["sub wNext' lookup pastEnd;"])
    tick("repeat", ["sub wNext @sets @values wEol' by again;"], ["@work"])
    tick("rewind", ["rsub @done' again by @pending;"], ["@done", "again", "anchor"])
    # On exit, turn the innermost frame back into an ordinary statement
    # separator so a later outer rewind can run this FOR again.
    tick("pop", ["sub anchor' finished by retired;"], ["anchor", "finished"])
    tick("popFrame", ["sub @counter' @limits retired by NULL;", "sub @limits' retired by NULL;"],
         ["@counter", "@limits", "retired"])
    tick("restore", ["sub again by wEol;", "sub retired by dEol;"])


def branches():
    # A true comparison consumes the operator. Unchanged operators are false.
    glyph("truth")
    relations = []
    for i in range(N):
        for ops, rhs in [("wEq wLe wGe", [i]), ("wLt wLe wNe", range(i+1, N)),
                         ("wGt wGe wNe", range(i))]:
            if rhs:
                values = group(f"wV{j}" for j in rhs)
                relations.append(f"sub wV{i} [{ops}]' {values} by truth;")
    lookup("compare", relations, ["@work"], phase=None)
    tick("test", ["sub @ops' lookup compare;"])
    jumps = [glyph(f"jump{i}") for i in range(IF_DEPTH)]
    define("jumps", jumps + [glyph("land")])
    tick("branch", ["sub wIf @values @ops @values wThen wEol' by jump0;",
                    "sub wElse wEol' by jump0;"], ["@work", "truth"])
    # Mark skipped instructions as done without executing them. Keep their
    # original tokens for rewinds and for mapping errors back to source.
    rules = ["sub jump0 pElse' by dElse land;", "sub land pEol' by dEol;"]
    for i, marker in enumerate(jumps):
        deeper = jumps[i+1] if i+1 < IF_DEPTH else "fail"
        parent = jumps[i-1] if i else "land"
        rules += [f"sub {marker} pIf' by dIf {deeper};",
                  f"sub {marker} pEndif' by dEndif {parent};",
                  f"sub {marker} @pending' by @done;"]
    tick("skip", rules, ["@pending", "@jumps", "fail"])


def machine():
    values = [f"V{i}" for i in range(N)]
    strings = [f"Q{i}" for i in PRINTABLE]
    targets = ["Set" + v for v in VARS]
    tokens = (values + strings + targets + list(VARS)
              + list(COMPARISONS.values())
              + "Cls Chr Tab Comma If Then Else Endif Print For Next To Let Rem End Eol Plus Minus Times Div Mod Semi Bad".split()
              + string_bank.TOKENS)
    tokens += ["Open", "Close"]
    for prefix, cls in [("p", "pending"), ("d", "done"), ("w", "work")]:
        define(cls, [glyph(prefix + t) for t in tokens])
    define("values", ["w" + v for v in values])
    define("ops", ["w" + op for op in COMPARISONS.values()])
    define("texts", ["w" + s for s in strings])
    define("sets", ["w" + s for s in targets])
    define("vars", ["w" + v for v in VARS])
    define("counter", [glyph("count" + v) for v in VARS])
    define("limits", [glyph(f"limit{i}") for i in range(N)])
    for v in VARS:
        define("reg" + v, [glyph(f"r{v}{i}") for i in range(N)])
    for name in "tail anchor finished valid fail halt sent".split():
        glyph(name)
    xs = [f"X{i}" for i in range(TAB_COLS)]
    ys = [f"Y{i}" for i in range(TAB_ROWS)]
    printable = values + strings + ["Eol", "Cls", "Pad7", "Pad8", "Pad9"] + xs + ys
    define("queue", [glyph("q" + t) for t in printable])
    define("queuedX", ["q"+v for v in xs])
    define("queuedY", ["q"+v for v in ys])
    define("queuedNumbers", ["q"+v for v in values])
    define("queuedTexts", ["q"+t for t in strings])
    define("paper", [glyph("paper" + t) for t in printable])
    define("sends", [glyph("send" + t) for t in printable])
    define("charsPRINTABLE", [f"u{i}" for i in PRINTABLE])
    wide_syntax = lexer()

    # Each step copies the next statement to scratch space, leaving the
    # instruction stream in place so NEXT can rewind it. Finish queued PRINT
    # output before fetching another statement.
    lookup("copy", [f"sub p{t} by d{t} w{t};" for t in tokens], phase=None)
    tick("fetch", ["ignore sub [@pending wEol @queue fail halt] @pending';",
                   "sub @pending' lookup copy;"],
         ["@pending", "@queue", "wEol", "fail", "halt"])
    tick("nextName", ["sub wNext @vars' by NULL;"], ["@work"])
    tick("counterName", [f"sub count{v} wNext' by {glyph('next'+v)};" for v in VARS],
         ["@counter", "wNext"])
    tick("increment", [f"sub next{v} by wNext wSet{v} w{v} wPlus wV1;" for v in VARS])
    # Reading and writing a byte shares the same 256 substitutions across
    # every register. Writing first clears only the destination, allowing
    # each store to match a single glyph per register.
    for i in range(N):
        lookup(f"get{i}", [f"sub @vars by wV{i};"], phase=None)
        lookup(f"put{i}", [f"sub r{v}0 by r{v}{i};" for v in VARS], phase=None)
    for v in VARS:
        lookup("read" + v, [f"sub r{v}{i} w{v}' lookup get{i};" for i in range(N)],
               ["@reg" + v, "w" + v], phase=None)
        scope = ["@reg" + v, "wSet" + v, "@values"]
        lookup("clear" + v, [f"sub @reg{v}' wSet{v} @values by r{v}0;"], scope, phase=None)
        lookup("write" + v, [f"sub r{v}0' lookup put{i} wSet{v} wV{i};" for i in range(N)],
               scope, phase=None)
    string_bank.length(lookup)
    tick("readVariables", [f"sub w{v}' lookup read{v};" for v in VARS]
         + ["sub wStrLen' lookup stringLength;"])

    layout.arithmetic(glyph, define, lookup, group, N)

    loops()
    branches()
    tick("writeVariables", [f"sub @reg{v}' lookup clear{v} lookup write{v};" for v in VARS])

    # Check the whole statement before erasing the working tokens.
    lookup("validateStatement", [
        "sub wIf' @values [@ops truth] @values wThen [wEol @jumps] by valid;",
        "sub wElse' @jumps by valid;",
        "sub wEndif' wEol by valid;",
        "sub wFor' @sets @values wTo @values wEol by valid;",
        "sub [wNext finished]' @sets @values wEol by valid;",
        "sub @sets' @values wEol by valid;",
        "sub wEnd' wEol by halt;",
        "sub [valid halt] [@work truth]' by valid;",
    ], ["@work", "valid", "finished", "halt", "truth", "@jumps"], phase=None)
    tick("accept", ["sub [@work finished truth]' lookup validateStatement;"])
    # The runner receives typed cursor events. Only in-range coordinates
    # consume the TAB and comma tokens. Others reach the error pass.
    # Choose the field width before enqueueing, so a pause may split
    # padding and digits without losing the width of the original value.
    pads = [f"sub [wPrint wSemi] wComma' {group('wV'+str(i) for i in range(N) if len(str(i)) == n)} by qPad{10-n};"
            for n in (1, 2, 3) if N > 10 ** (n-1)]
    lookup("chooseWidth", pads, ["@work", "@queue"], phase=None)
    # Convert a computed character code before the PRINT queue consumes it.
    # Retain unmatched operands so the error pass catches out-of-range codes.
    chr_rules = [f"sub wChr {group(f'wV{i}' for i in PRINTABLE)}' by @texts;"] if N > max(PRINTABLE) else []
    tick("coordinates", chr_rules + [
        "sub wComma' lookup chooseWidth;",
        f"sub wTab {group('wV'+str(i) for i in range(TAB_COLS))}' by @queuedX;",
        f"sub @queuedX wComma {group('wV'+str(i) for i in range(TAB_ROWS))}' by @queuedY;",
    ], ["@work", "@queue"])
    string_bank.edit(glyph, define, lookup, PRINTABLE)
    string_bank.read(glyph, define, lookup, PRINTABLE)
    tick("position", ["sub rStrHead' lookup editStringBank;",
                      "sub wChr' @texts by NULL;", "sub wCls wEol' by sent;",
                      "sub wTab' @queuedX wComma @queuedY by NULL;",
                      "sub @queuedX wComma' @queuedY by NULL;",
                      "sub wStrRead' lookup printString;"],
         ["rStrHead", "@work", "@queue"])
    tick("printing", [
        "sub [wPrint @queue sent] @values' by @queuedNumbers;",
        "sub [wPrint @queue sent] @texts' by @queuedTexts;",
        "sub [wPrint @queue sent] wSemi' by sent;",
        "sub sent wEol' by valid;",
        "sub [wPrint @queue] wEol' by qEol;",
        "sub wCls' sent by qCls;",
    ], ["@work", "@queue", "sent"])
    discarded = ["wPrint", "sent", "valid", "strBlank", "wEol"]
    define("discardedWork", ["@jumps", *discarded])
    define("invalidWork", ["w" + t for t in tokens if "w" + t not in discarded] + ["finished"])
    lookup("discardWork", ["sub @discardedWork by erased;"], phase=None)
    lookup("errorWork", ["sub @invalidWork by fail;"], phase=None)
    lookup("resetTail", ["sub readyTail by tail;"], phase=None)
    lookup("armTail", ["sub tail' @queue by readyTail;"], ["tail", "@queue"], phase=None)
    # Each role occupies a disjoint set of glyphs. Closing the statement in
    # one pass saves a lookup reference for every byte-machine tick.
    tick("closeStatement", ["sub [@discardedWork @invalidWork tail readyTail]' "
                            "lookup discardWork lookup errorWork lookup resetTail lookup armTail;"])
    # Keep the scratch space bounded even when NEXT rewinds a loop.
    lookup("collect", ["sub " + "erased " * i + "by erased;" for i in range(12, 1, -1)],
           ["erased"], phase="collect")
    # The tail consumes one queue item and moves right of the emitted cell.
    # Arm the direct ligature once per statement. Arming an empty queue
    # costs one contextual match instead of a scan per output character.
    # Keep the ligature top-level so document shapers can apply it.
    lookup("dequeue", [f"sub readyTail q{t} by send{t};" for t in printable], ["readyTail", "@queue"], phase="output")
    lookup("append", [f"sub send{t} by paper{t} readyTail;" for t in printable], phase="output")
    return wide_syntax


def display():
    def finish(name, rules, visible=None):
        lookup(name, rules, visible, "finish")
    glyph("error")
    glyph("busy")
    finish("restoreTail", ["sub readyTail by tail;"])
    finish("status", ["sub tail' fail by error;", "sub tail' [@pending @queue] by busy;"],
           ["tail", "fail", "halt", "@pending", "@queue"])
    finish("message", ["sub " + state + " by " +
                       " ".join(f"paperQ{ord(c)}" for c in text) + ";"
                       for state, text in [("error", "ERR"), ("busy", "LIMIT"),
                                           ("exchangeError", "ERR"), ("exchangeBusy", "LIMIT"),
                                           ("wideError", "ERR"), ("wideBusy", "LIMIT")]])
    letters = [f"paperQ{i}" for i in PRINTABLE]
    define("ink", letters)
    finish("padding", [f"sub paperPad{n} by " + " ".join(["paperQ32"] * n) + ";" for n in (7, 8, 9)])
    finish("decimal", [f"sub paperV{i} by " + " ".join(f"paperQ{ord(c)}" for c in str(i)) + ";"
                       for i in range(N)])
    screen.measure(glyph, define, lookup, finish, PRINTABLE, COLS)
    # Number each newline, then propagate its row to the following letters.
    breaks = [glyph(f"line{i}") for i in range(1, ROWS+1)]
    define("breaks", breaks)
    finish("numberLines",
           [f"sub line{i} paperEol' by line{min(i+1,ROWS)};" for i in range(1, ROWS+1)]
           + ["sub paperEol' by line1;"], ["@breaks", "paperEol"])
    # Keep outline coordinates inside signed 16-bit bounds. Shift the
    # lower rows as a group with GPOS, alongside the carriage returns.
    shift = TARGET["rowShift"]
    for row in range(ROWS):
        baseline = row if row < 32 else row - shift
        define(f"row{row}", [glyph(f"R{row}C{i}", chr(i), baseline) for i in PRINTABLE])
    lower = group(f"@row{row}" for row in range(32, ROWS))
    emit(f"feature kern {{ pos {lower} <0 {-1000 * shift} 0 0>; }} kern;")
    # Each row has a distinct glyph set with a
    # shifted baseline. All intermediate ink glyphs have zero advance.
    for row in range(1, ROWS):
        finish(f"place{row}", [f"sub [line{row} @row{row}] @ink' by @row{row};"],
               ["@ink", "@breaks"])
    finish("placeFirst", ["sub @ink by @row0;"])
    screen.carriage(glyph, define, finish, emit, marks, COLS)


def build_output_alphabet():
    """Render already computed output without ever executing it again."""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    with TTFont(DEST / 'CrispBASICFont.ttf', recalcTimestamp=False) as font:
        # WebKit may still apply required substitutions with rlig disabled.
        for table in ('GSUB', 'GPOS', 'GDEF', 'COLR', 'CPAL'):
            del font[table]
        subsetter = subset.Subsetter()
        subsetter.populate(unicodes=range(32, 256))
        subsetter.subset(font)
        font.flavor = 'woff2'
        font.save(DEST / 'output.woff2')


def build():
    emit("languagesystem DFLT dflt; languagesystem latn dflt;")
    glyph("erased")
    wide_syntax = machine()
    # Preserve the existing glyph IDs, including the hot packed instruction
    # ranges. Shifting them changes which lookups HarfBuzz can skip.
    division = {name: glyphs.pop(name) for name in list(glyphs)
                if name in {"pDiv", "dDiv", "wDiv", "pMod", "dMod", "wMod"}
                or name.startswith(("divisor", "modulus"))}
    # Append new character glyphs after the original machine. Saved WIDE
    # programs encode opcodes as stateBase + glyph ID, as do resumptions.
    extra = {}
    for prefix in ("pQ", "dQ", "wQ", "qQ", "paperQ", "sendQ", "u", "wa",
                   "opChar", "pcChar", "straight", "curly", "rStrC", "strNew", "strRead"):
        name = prefix + str(ord("£"))
        extra[name] = glyphs.pop(name)
    # Reserve private-use characters for a suspended execution. Code point
    # stateBase reintroduces the output tail. Following code points encode
    # machine glyph IDs directly, preserving loop frames and queued output.
    base = TARGET["stateBase"]
    cmap = {i: f"u{i}" for i in PRINTABLE+[BREAK]}
    cmap.update({i: f"u{i}" for i in layout.EXTRA})
    # Printable line symbols share the newline token, including after REM.
    cmap.update({ord(c): f"u{BREAK}" for c in TARGET["lineAliases"]})
    cmap[base] = "tail"
    wide_controls = dict(zip(("start", "end", "line", "pad"), range(0xF2200, 0xF2204)))
    cmap.update(zip(wide_controls.values(), ("wideBoot", "wideEof", "wideEol", "erased")))
    for gid, name in enumerate(glyphs):
        if (name.startswith(("p", "d", "r", "q", "count", "limit", "op", "lit"))
                or name in {"anchor", "wideEol", "wideDead", "wideFrame", "wideInner", "wideResume"}):
            assert 0xF4000 <= base + gid <= 0xFFFFD
            cmap[base + gid] = name
    for extension in (membership.generate(glyph, define, lookup), switches.generate(glyph, define, lookup),
                      exchange.generate(glyph, define, lookup, group), automaton.generate(glyph, define, lookup)):
        overlap = cmap.keys() & extension.keys()
        if overlap:
            raise ValueError(f"Overlapping instruction code points: {sorted(hex(i) for i in overlap)}")
        cmap.update(extension)
    display()
    for prefix in ["blockInk", *(f"R{row}C" for row in range(32))]:
        name = prefix + str(ord("£"))
        extra[name] = glyphs.pop(name)
    # Append extended rows after all glyphs from 1.611.
    for row in range(32, ROWS):
        for name in [f"line{row + 1}", *(f"R{row}C{i}" for i in PRINTABLE)]:
            extra[name] = glyphs.pop(name)
    # Keep packed program and suspended-state glyph IDs stable.
    glyph("readyTail")
    for extension in (collatz.generate(glyph, define, lookup, TARGET["collatzBase"], TARGET["collatzSeedMax"]),
                      packed_print.generate(glyph, define, lookup, TARGET["packedPrintBase"]),
                      decisions.generate(glyph, define, lookup, TARGET["decisionBase"], TARGET["decisionSize"]),
                      fibonacci.generate(glyph, lookup, TARGET["fibonacciBase"], TARGET["fibonacciSeedSize"],
                                         TARGET["fibonacciBounds"]),
                      small_sort.generate(glyph, lookup, TARGET["smallSortBase"], TARGET["smallSortSize"],
                                          TARGET["smallSortMax"]),
                      packed_print.product_rows(glyph, lookup, TARGET["productRowsBase"]),
                      factorial.generate(glyph, define, lookup, TARGET["factorialBase"], TARGET["factorialMax"]),
                      decisions.paired(glyph, define, lookup, TARGET["pairedDivisionBase"],
                                       TARGET["decisionSize"], TARGET["pairedDivisors"]),
                      decisions.equality(glyph, define, lookup, TARGET["decisionEqualityBase"],
                                         TARGET["decisionEqualitySize"]),
                      packed_print.aligned_fields(glyph, define, lookup, group,
                                                  TARGET["alignedFieldsBase"], TARGET["alignedFieldsMax"]),
                      packed_print.iban_rows(glyph, define, lookup, group, TARGET["ibanBase"]),
                      logic_puzzle.generate(glyph, define, lookup, TARGET["logicPuzzleBase"],
                                            TARGET["logicPuzzleStatements"]),
                      packed_print.partition_rows(glyph, define, lookup, TARGET["partitionBase"],
                                                  TARGET["partitionLimit"]),
                      packed_print.number_names(glyph, define, lookup, TARGET["numberNamesBase"],
                                                TARGET["numberNameWords"]),
                      packed_print.cumulative_deviation(glyph, define, lookup, TARGET["deviationBase"],
                                                        TARGET["deviationMaxCount"], TARGET["deviationMaxValue"])):
        assert not cmap.keys() & extension.keys()
        cmap.update(extension)
    for name, shape in division.items():
        if name in {"pDiv", "dDiv", "pMod", "dMod"}:
            address = base + len(glyphs)
            assert address not in cmap and address < TARGET["collatzBase"]
            cmap[address] = name
        glyphs[name] = shape
    colour_map, layers = packed_display.colour(glyph, define, lookup, emit, glyphs, marks,
                                        TARGET["colourBase"], TARGET["colourRows"], COLS,
                                        TARGET["paletteBase"], TARGET["paperCount"])
    for extension in (colour_map, packed_display.arithmetic(glyph, lookup, TARGET["digitMathBase"]),
                      packed_display.cursor(glyph, define, lookup, widths, marks, TARGET["cursorBase"], TARGET["cursorSize"]),
                      transforms.dot_products(glyph, define, lookup, TARGET["dotBase"], TARGET["dotLimit"]),
                      transforms.conversions(glyph, lookup, TARGET["scaleBase"], TARGET["scales"], TARGET["scaleMax"]),
                      transforms.fourier(glyph, lookup, TARGET["fftBase"])):
        assert not cmap.keys() & extension.keys()
        cmap.update(extension)
    for name, shape in extra.items():
        if name.startswith(("p", "d", "r", "q", "op")):
            address = base + len(glyphs)
            assert address not in cmap and address <= 0xFFFFD
            cmap[address] = name
        glyphs[name] = shape
    ramps = packed_display.ramps(glyph, lookup, emit, glyphs, widths, marks, layers,
                                 TARGET["rampBase"], TARGET["paperCount"])
    assert not cmap.keys() & ramps.keys()
    cmap.update(ramps)
    pixels = bitmap.generate(glyph, define, lookup, emit, glyphs, layers, TARGET["bitmapBase"], TARGET["paperCount"])
    assert not cmap.keys() & pixels.keys()
    cmap.update(pixels)
    vectors = plot.generate(glyph, define, lookup, emit, glyphs, layers, TARGET["plotBase"])
    assert not cmap.keys() & vectors.keys()
    cmap.update(vectors)
    graph = chart.generate(glyph, define, lookup, emit, glyphs, layers, TARGET["chartBase"])
    assert not cmap.keys() & graph.keys()
    cmap.update(graph)
    q = hofstadter.generate(glyph, define, lookup, TARGET["hofstadterBase"], TARGET["hofstadterLimit"])
    assert not cmap.keys() & q.keys()
    cmap.update(q)
    words = word32.generate(glyph, define, lookup, TARGET["word32Base"])
    assert not cmap.keys() & words.keys()
    cmap.update(words)
    # Keep the glyph IDs of existing compiled programs stable.
    for address, (name, _) in enumerate(decisions.letter_pairs(), TARGET["pairedLettersBase"]):
        assert address not in cmap
        cmap[address] = glyph(name)
    strokes = plot.colour_strokes(glyph, define, lookup, emit, glyphs, layers, TARGET["plotBase"] + 5500)
    assert not cmap.keys() & strokes.keys()
    cmap.update(strokes)
    emit(f"table GDEF {{ GlyphClassDef , , {group(marks)}, ; }} GDEF;")
    # Use temporary feature tags to find the start, step and finish lookups
    # after feaLib has added its own nested, contextual lookup definitions.
    for phase, tag in [("keyEquality", "kequ"), ("route", "rout"), ("fibonacci", "fibr"), ("sort0", "srte"), ("sort1", "srto"),
                       ("logic", "bits"), ("logicFinish", "bfin"),
                       ("exchange", "exch"), ("exchangeFinish", "exfn"),
                       ("automaton", "cell"), ("automatonFinish", "cfin"),
                       ("wide", "wide"), ("wideFinish", "wend"), ("math", "math"), ("prepare", "prep"), ("step", "tick"),
                       ("collect", "tidy"), ("output", "send"), ("checksum", "cksm"),
                       ("deviationPair", "dvpr"), ("deviationStep", "dvst"), ("compact", "pked"), ("finish", "show")]:
        emit(f"feature {tag} {{")
        for stage, name in phases:
            if stage == phase:
                emit(f"lookup {name};")
        emit(f"}} {tag};")

    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({g: (widths[g], getattr(shape, "xMin", 0)) for g, shape in glyphs.items()})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    # Preserve the installable family and PostScript ID for upgrades.
    fb.font['head'].fontRevision = 1.690
    fb.setupNameTable(dict(familyName=layout.FAMILY, styleName="Regular",
                           version="Version 1.690", uniqueFontIdentifier="CrispBASIC Font 1.690",
                           fullName=layout.FAMILY+" Regular", psName="CrispBASICFont-Desktop",
                           description="Run BASIC programs during OpenType text layout."))
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
    fb.setupPost()
    font = fb.font
    packed_display.palette(font, layers, TARGET["colours"], TARGET["paperCount"])
    addOpenTypeFeaturesFromString(font, "\n".join(code))
    table = font["GSUB"].table
    features = {r.FeatureTag: r.Feature.LookupListIndex for r in table.FeatureList.FeatureRecord}
    # Shapers run a lookup once per feature, even if its index occurs twice.
    # Give each tick fresh indices, sharing the underlying subtable bytes.
    # Direct dequeues move exactly one cell each. Reserve a fifth
    # cell so five-character literals complete within a statement tick.
    step = list(features["tick"])
    # Evaluate flat parenthesized literal groups before execution and
    # evaluate statement expressions after reading the registers.
    def insert_after(phase, name, passes):
        i = [n for p, n in phases if p == phase].index(name) + 1
        passes[i:i] = features["math"]
    insert_after("prepare", "openGroups", features["prep"])
    insert_after("step", "readVariables", step)
    # Retired marks carry neither program state nor advances. Collecting
    # once per eight ticks keeps the buffers bounded and reduces lookup aliases.
    output = features["send"] * 5
    byte = [(step + (features["tidy"] if i % 8 == 7 else []) + output)
            for i in range(STANDALONE)]
    assert TICKS <= STANDALONE and TICKS % wide.BLOCK == TARGET["wideSteps"] % wide.BLOCK == 0
    initial = features["kequ"] + features["rout"]
    for i in range(TARGET["smallSortSize"]):
        initial += features["srto" if i % 2 else "srte"]
    initial += features["prep"] + features["bits"] * switches.DEPTH + features["bfin"]
    initial += features["exch"] * (exchange.STEPS // exchange.BLOCK) + features["exfn"]
    initial += features["cell"] * automaton.ROWS + features["cfin"]
    prep = initial + features["wide"] * (TARGET["wideSteps"] // wide.BLOCK) + features["wend"]
    # Keep one Fibonacci seed in the stream until the display approaches.
    # Materializing the rows earlier makes unrelated interpreters scan them.
    deviation_count = TARGET["deviationMaxCount"]
    compact = (features["fibr"] * fibonacci.PASSES + features["cksm"] * TARGET["ibanDigitsMax"]
               + features["dvpr"] + features["dvst"] * (deviation_count * (deviation_count - 1) // 2)
               + features["pked"])
    # Each invocation consumes one more term in every dot product.
    dot_add = [name for phase, name in phases if phase == "compact"].index("dotAdd")
    compact_end = len(compact) - len(features["pked"]) + dot_add
    compact[compact_end:compact_end] = [compact[compact_end]] * 3
    sequence = prep + [op for tick in byte for op in tick] + compact + features["show"]
    lookups = table.LookupList.Lookup
    indices = list(range(len(lookups), len(lookups) + len(sequence)))
    record, runner = table.FeatureList.FeatureRecord[:2]
    record.FeatureTag = "rlig"
    record.Feature.LookupListIndex = indices
    record.Feature.LookupCount = len(indices)
    # The runner yields sooner for Stop and progress updates. It shares
    # the first batch and the display lookups except for the ERR/LIMIT text.
    wide_end = len(prep) - len(features["wend"])
    prefix = (indices[:len(initial) + TICKS // wide.BLOCK]
              + indices[wide_end:len(prep) + sum(len(tick) for tick in byte[:TICKS])])
    display_indices = indices[-len(features["show"]):]
    compact_indices = indices[-len(features["show"]) - len(compact):-len(features["show"])]
    runner.FeatureTag = "grun"
    message = [name for phase, name in phases if phase == "finish"].index("message")
    runner.Feature.LookupListIndex = prefix + compact_indices + display_indices[:message] + display_indices[message+1:]
    runner.Feature.LookupCount = len(runner.Feature.LookupListIndex)
    data = layout.serialize(font, table, record, sequence, runner)
    font["GSUB"] = DefaultTable("GSUB")
    font["GSUB"].data = bytes(data)
    DEST.mkdir(parents=True, exist_ok=True)
    codes = {name: cp for cp, name in cmap.items()}
    (DEST / "wide-encoding.json").write_text(json.dumps({
        **wide_controls,
        "opcodes": {syntax: codes[name] for syntax, name in wide_syntax.items()},
        "digits": [[codes[f"lit{place}{digit}"] for digit in range(10)]
                   for place in range(len(str(TARGET["wideMax"])))],
        "characters": {chr(i): codes[f"opChar{i}"] for i in PRINTABLE if i != 34},
    }))
    print(f"{len(glyphs)} glyphs, {len(indices)} passes", flush=True)
    font.save(DEST / "CrispBASICFont.ttf")
    font.flavor = "woff2"
    font.save(DEST / "CrispBASICFont.woff2")
    build_output_alphabet()
    for page in ("index.html", "standalone.html", "cells.html", "courier.html"):
        copyfile(Path(__file__).with_name(page), DEST / page)
    copyfile(Path(__file__).resolve().parents[2] / "LICENSE", DEST / "LICENSE.txt")


if __name__ == "__main__":
    build()
