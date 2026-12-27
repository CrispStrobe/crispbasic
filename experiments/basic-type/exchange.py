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
    cmap[BASE + 0x17C] = glyph("exSet")
    define("exOps", [*pairs.values(), *prints, "exLine", "exEnd", "exSet"])

    # Optional prefix on each instruction. A guard tests a live index,
    # and a modifier controls the action taken after the comparison.
    # 0..9 address cells, 10..19 can hold transient selection states.
    states = range(20)
    define("exCursor", [glyph(f"exCursor{i}") for i in states])
    glyph("exSkip")
    modifiers = {}
    for guard in range(21):
        for action in range(61):
            name = glyph(f"exCmd{guard}_{action}")
            modifiers[guard, action] = name
            cmap[BASE + 0x1000 + 64 * guard + action] = name

    def commands(name, predicate):
        define(name, [v for (g, a), v in modifiers.items() if predicate(g, a)])

    define("exCommands", list(modifiers.values()))
    commands("exForce", lambda g, a: a == 0)
    commands("exProbe", lambda g, a: 1 <= a <= 20)
    commands("exAlways", lambda g, a: g == 20)
    for i in states:
        commands(f"exGuard{i}", lambda g, a: g == i)
        commands(f"exSetTo{i}", lambda g, a: a == 41 + i)
        commands(f"exMoveTo{i}", lambda g, a: a in (1 + i, 21 + i))

    signs = " ".join(group(f"exCell{i}V{v}" for v in range(2)) for i in range(CELLS))
    plane = " ".join(f"@exCell{i}" for i in range(CELLS))
    mem = " ".join([signs] + [plane] * (DIGITS - 1))
    proc("exStart", ["sub exBoot by exHead exCursor0 exSink;"])
    proc("exOpen", [f"sub exBoot' lookup exStart {mem} [@exOps @exCommands];"], phase="prepare")

    # Include the next operand in the filter so an unprefixed instruction
    # cannot pick up a modifier from a later instruction.
    dispatch = ["exHead", "exSwap", "@exCursor", "@exCommands", "@exOps"]
    proc("exGuard", ["ignore sub exHead' @exCursor @exAlways;"] +
         [f"ignore sub exHead' exCursor{i} @exGuard{i};" for i in states] +
         ["sub exHead' @exCursor @exCommands by exSkip;"], dispatch)
    # Nested calls always start at the head. Mark both input positions
    # explicitly so the second substitution writes the adjacent cursor.
    for i in states:
        proc(f"exChoose{i}", [f"sub @exCursor by exCursor{i};"])
    proc("exSetIndex", [f"sub exHead' @exCursor' lookup exChoose{i} @exSetTo{i};"
                        for i in states], dispatch)
    proc("exMoveIndex", [f"sub exSwap' @exCursor' lookup exChoose{i} @exMoveTo{i};"
                         for i in states], dispatch)
    proc("exModify", ["sub exHead' @exCursor @exForce by exSwap;",
                      "sub exSwap' @exCursor @exProbe by exHead;"], dispatch)
    proc("exResume", ["sub exSkip by exHead;"])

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
    proc("exRetireOp", ["sub [@exOps @exCommands] by exRetired;"])
    proc("exNext", ["sub exHead' @exCommands' lookup exRetireOp @exOps' lookup exRetireOp;",
                    "sub [exHead exDone]' @exOps' lookup exRetireOp;"],
         [*actions, "exDone", "@exCommands"])
    call("exStep", "exGuard", "exSetIndex", "exRead", "exCompare", "exMoveIndex", "exModify",
         "exWrite", "exAllocate", "exCapture",
         "exReleasePrint", "exStop", "exResume", "exNext")
    call("exBlock", *(["exStep"] * BLOCK))
    call("exRun", "exBlock", phase="exchange")

    def finish(name, rules, visible=None):
        proc(name, rules, visible, phase="exchangeFinish")

    finish("exStatus", ["sub exDone exSink' @exOps by exchangeError;",
                        "sub exDone exSink' by tail;",
                        "sub exHead exSink' by exchangeBusy;",
                        "sub exBoot' by exchangeError;"], ["exHead", "exDone", "exSink", "exBoot", "@exOps"])
    finish("exClose", ["sub [exHead exDone exRetired @exCursor] by NULL;"])
    finish("exTrimField", [
        "sub [exFieldPositive exFieldSpace] exDigit0' @exDigits by exFieldSpace;",
        "sub [exFieldNegative exFieldMinus] exDigit0' @exDigits by exFieldMinus;",
    ])
    finish("exMinus", ["sub [exFieldNegative exFieldMinus]' @exDigits by paperQ45;"])
    finish("exPrintField", [f"sub exDigit{v} by paperQ{48 + v};" for v in range(10)] +
           ["sub [exFieldPositive exFieldNegative exFieldSpace exFieldMinus] by paperQ32;"])
    finish("exExpandPadding", ["sub exPad by " + " ".join(["paperQ32"] * 6) + ";"])
    return cmap
