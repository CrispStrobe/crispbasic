"""Generate a ten-cell signed compare-exchange machine in OpenType GSUB.

The program starts at U+F0000. Its first 40 operands are decimal register
glyphs in four planes: sign, hundreds, tens, ones. A negative value uses
sign zero and 9's-complement digits. A positive value or zero uses sign
one and the ordinary magnitude. The remaining glyphs are instructions.
"""

BASE = 0xF0000
CELLS = 10
DIGITS = 4
BLOCK = 8
STEPS = 512


def generate(glyph, define, lookup, group):
    cmap = {BASE: glyph("exBoot")}
    for name in ("exHead", "exSink", "exSwap", "exDone", "exRetired", "exchangeBusy", "exchangeError",
                 "exPad", "exFieldPositive", "exFieldNegative", "exFieldSpace", "exFieldMinus"):
        glyph(name)

    def proc(name, rules, visible=None, phase=None):
        lookup(name, rules, visible, phase=phase)
        return name

    def call(name, *actions, phase=None):
        calls = " ".join(f"lookup {action}" for action in actions)
        return proc(name, [f"sub exHead' {calls};"], phase=phase)

    def transform(name, bank, action):
        fields = " ".join([f"@{bank}' lookup {action}"] * DIGITS)
        return proc(name, [f"sub [exHead exSwap]' {fields};"], ["exHead", "exSwap", "@" + bank])

    for side in "LR":
        define("ex" + side, [glyph(f"ex{side}{v}") for v in range(10)])
    for i in range(CELLS):
        bank = f"exCell{i}"
        digits = [glyph(f"{bank}V{v}") for v in range(10)]
        define(bank, digits)
        cmap.update({BASE + 0x10 + 10 * i + v: name for v, name in enumerate(digits)})
        for side in "LR":
            arg = f"ex{side}"
            mark = proc(f"exMark{side}{i}", [f"sub @{bank} by @{arg};"])
            transform(f"exTake{side}{i}", bank, mark)
            restore = proc(f"exRestore{side}{i}", [f"sub @{arg} by @{bank};"])
            transform(f"exPut{side}{i}", arg, restore)

    pairs = {(i, j): glyph(f"exPair{i}{j}") for i in range(CELLS) for j in range(CELLS) if i != j}
    prints = [glyph(f"exPrint{i}") for i in range(CELLS)]
    cmap.update({BASE + 0x100 + 10 * i + j: name for (i, j), name in pairs.items()})
    cmap.update({BASE + 0x170 + i: name for i, name in enumerate(prints)})
    cmap[BASE + 0x17A] = glyph("exLine")
    cmap[BASE + 0x17B] = glyph("exEnd")
    define("exOps", [*pairs.values(), *prints, "exLine", "exEnd"])

    signs = " ".join(group(f"exCell{i}V{v}" for v in range(2)) for i in range(CELLS))
    plane = " ".join(f"@exCell{i}" for i in range(CELLS))
    mem = " ".join([signs] + [plane] * (DIGITS - 1))
    proc("exStart", ["sub exBoot by exHead exSink;"])
    proc("exOpen", [f"sub exBoot' lookup exStart {mem} @exOps;"], phase="prepare")

    actions = ["exHead", "@exOps"]
    proc("exRead", [
        f"sub exHead' lookup exTakeL{i} lookup exTakeR{j} {op};"
        for (i, j), op in pairs.items()
    ] + [f"sub exHead' lookup exTakeL{i} {op};" for i, op in enumerate(prints)], actions)

    # Each decimal plane has one glyph for each logical cell. Exchanging
    # the register classes swaps all four digits without moving glyphs.
    # Later comparisons allow either physical order of the selected cells.
    relations = []
    for place in range(DIGITS):
        for order in ["LR", "RL"]:
            prefix = f"@ex{order[0]} @ex{order[1]} " * place
            for left in range(10):
                for right, compare in [(range(left + 1, 10), False), (range(left), True)]:
                    if not right:
                        continue
                    l, r = f"exL{left}", group(f"exR{v}" for v in right)
                    pair = f"{l} {r}" if order == "LR" else f"{r} {l}"
                    rule = f"sub exHead' {prefix}{pair}"
                    relations.append(rule + " by exSwap;" if compare else "ignore " + rule + ";")
    proc("exCompare", relations, ["exHead", "@exL", "@exR"])
    proc("exReset", ["sub exSwap by exHead;"])
    proc("exWrite", [
        f"sub {head}' lookup exPutL{dst} lookup exPutR{src}{finish} {op};"
        for (i, j), op in pairs.items()
        for head, dst, src, finish in [("exHead", i, j, ""), ("exSwap", j, i, " lookup exReset")]
    ], ["exHead", "exSwap", "@exOps"])

    # Keep each signed field compact until finishing, so the machine does
    # not scan six extra padding cells for each print during execution.
    places = [glyph(f"exPlace{k}") for k in range(DIGITS)]
    define("exPlaces", places)
    define("exDigits", [glyph(f"exDigit{v}") for v in range(10)])
    proc("exField", ["sub exSink by exPad " + " ".join(places) + " exSink;"])
    proc("exNewline", ["sub exSink by paperEol exSink;"])
    proc("exAllocate", ["sub exHead' exSink' lookup exField " + group(prints) + ";",
                        "sub exHead' exSink' lookup exNewline exLine;"],
         ["exHead", "exSink", "@exOps"])
    proc("exCopySign", ["sub exPlace0' exL0 by exFieldNegative;",
                        "sub exPlace0' exL1 by exFieldPositive;"], ["exPlace0", "@exL"])
    for k in range(1, DIGITS):
        proc(f"exCopyPlace{k}", [
            f"sub exPlace{k}' exL{sign} " + "@exL " * (k - 1) + f"exL{v} by exDigit{v if sign else 9 - v};"
            for sign in range(2) for v in range(10)
        ], [f"exPlace{k}", "@exL"])
    fields = ["exPlace0' lookup exCopySign"] + [f"exPlace{k}' lookup exCopyPlace{k}" for k in range(1, DIGITS)]
    proc("exCapture", ["sub exHead' " + " ".join(fields) + ";"], ["exHead", "@exPlaces"])
    proc("exReleasePrint", [f"sub exHead' lookup exPutL{i} {op};" for i, op in enumerate(prints)], actions)

    proc("exStop", ["sub exHead' exEnd by exDone;"], actions)
    # Keep the buffer length stable while the head is dispatching lookups.
    # Deleting an opcode can make HarfBuzz revisit the head in the same pass.
    proc("exRetireOp", ["sub @exOps by exRetired;"])
    proc("exNext", ["sub [exHead exDone]' @exOps' lookup exRetireOp;"], [*actions, "exDone"])
    call("exStep", "exRead", "exCompare", "exWrite", "exAllocate", "exCapture",
         "exReleasePrint", "exStop", "exNext")
    call("exBlock", *(["exStep"] * BLOCK))
    call("exRun", "exBlock", phase="exchange")

    def finish(name, rules, visible=None):
        proc(name, rules, visible, phase="exchangeFinish")

    finish("exStatus", ["sub exDone exSink' @exOps by exchangeError;",
                        "sub exDone exSink' by tail;",
                        "sub exHead exSink' by exchangeBusy;",
                        "sub exBoot' by exchangeError;"], ["exHead", "exDone", "exSink", "exBoot", "@exOps"])
    finish("exClose", ["sub [exHead exDone exRetired] by NULL;"])
    finish("exTrimField", [
        "sub [exFieldPositive exFieldSpace] exDigit0' @exDigits by exFieldSpace;",
        "sub [exFieldNegative exFieldMinus] exDigit0' @exDigits by exFieldMinus;",
    ])
    finish("exMinus", ["sub [exFieldNegative exFieldMinus]' @exDigits by paperQ45;"])
    finish("exPrintField", [f"sub exDigit{v} by paperQ{48 + v};" for v in range(10)] +
           ["sub [exFieldPositive exFieldNegative exFieldSpace exFieldMinus] by paperQ32;"])
    finish("exExpandPadding", ["sub exPad by " + " ".join(["paperQ32"] * 6) + ";"])
    return cmap
