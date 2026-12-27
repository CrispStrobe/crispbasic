"""Compare literal text operands and project first occurrences or a common path."""

BASE = 0xF0400


def generate(glyph, define, lookup):
    ascii_codes = range(32, 127)
    operands = [0, *ascii_codes]
    cmap = {}
    for bank, offset in [("memberLeft", 0), ("memberRight", 0x80)]:
        define(bank, [glyph(f"{bank}{i}") for i in operands])
        cmap.update({BASE + offset + i: f"{bank}{i}" for i in operands})
    for bank, offset in [("memberWordText", 0x180), ("memberPathText", 0x200)]:
        define(bank, [glyph(f"{bank}{i}") for i in ascii_codes])
        cmap.update({BASE + offset + i: f"{bank}{i}" for i in ascii_codes})
    define("memberInk", [f"paperQ{i}" for i in ascii_codes])
    controls = ["memberCandidate", "memberPair", "memberWordEnd", "memberPathEnd",
                "memberSepEnd", "memberPathFallback", "memberEnd"]
    cmap.update({BASE + 0x100 + i: glyph(name) for i, name in enumerate(controls)})
    for name in ("ByteEqual", "ByteUnequal", "PairUnequal", "WordMatch", "ShowWord",
                 "PathEqual", "PathUnequal", "Separator", "NotSeparator", "Cut"):
        glyph("member" + name)

    lookup("memberEqualBytes", [f"sub memberLeft{i} memberRight{i} by memberByteEqual;" for i in operands])
    lookup("memberOtherBytes", ["sub [@memberLeft @memberRight] by memberByteUnequal;"])
    lookup("memberFoldBytes", [
        "sub [memberPair memberByteEqual memberPairUnequal] memberByteUnequal' by memberPairUnequal;",
        "sub memberPairUnequal memberByteEqual' by memberPairUnequal;",
    ])
    results = [("memberWordEnd", "memberWordMatch", "memberPairUnequal"),
               ("memberPathEnd", "memberPathEqual", "memberPathUnequal"),
               ("memberSepEnd", "memberSeparator", "memberNotSeparator")]
    lookup("memberPairResults", [rule for end, yes, no in results for rule in [
        f"sub [memberPair memberByteEqual] {end}' by {yes};",
        f"sub memberPairUnequal {end}' by {no};",
    ]])
    lookup("memberDropPairs", ["sub [memberPair memberByteEqual memberPairUnequal] by NULL;"])

    # A candidate is first in its equivalence class if no earlier pair matched.
    lookup("memberFirstOccurrence", ["ignore sub memberCandidate' memberWordMatch;",
                                     "sub memberCandidate' by memberShowWord;"],
           ["memberCandidate", "memberWordMatch"])
    lookup("memberWriteWord", ["sub [memberShowWord @memberInk] @memberWordText' by @memberInk;"])

    # Once one path differs, no following separator can extend the prefix.
    lookup("memberRejectPathSuffix", ["sub memberPathUnequal memberPathEqual' by memberPathUnequal;"],
           ["memberPathEqual", "memberPathUnequal"])
    lookup("memberSeparatorCut", ["sub memberPathEqual memberSeparator' by memberCut;"])
    # LEFT$(text,-1) returns the whole text when there is no shared separator.
    lookup("memberNoSeparator", ["ignore sub memberCut memberPathFallback';",
                                 "sub memberPathFallback' by memberCut;"],
           ["memberCut", "memberPathFallback"])
    lookup("memberWritePath", ["rsub @memberPathText' [memberCut @memberInk] by @memberInk;"],
           ["@memberPathText", "memberCut", "@memberInk"])

    lookup("memberDropState", ["sub [memberCandidate memberWordMatch memberShowWord "
                               "memberPathEqual memberPathUnequal memberSeparator memberNotSeparator "
                               "memberCut memberPathFallback @memberWordText @memberPathText] by NULL;"])
    lookup("memberClose", ["sub memberEnd by paperEol tail;"])
    return cmap
