"""Input, arithmetic and feature packing for the BASIC OpenType machine."""
from struct import pack, unpack_from
from fontTools.ttLib.tables.otBase import OTTableWriter

FAMILY = 'CrispBASIC Font'
EXTRA = {9: ' ', 160: ' ', **dict.fromkeys(range(0x2000, 0x200B), ' '), 0x202F: ' ',
         0x2018: '`', 0x2019: "'", 0x201C: '"', 0x201D: '"'}


def quotes(glyph, define, lookup, group, ascii_codes):
    # Recognise both quote styles before folding case or spaces. A straight
    # quote inside a curly-quoted string (or vice versa) is literal data.
    chars = ascii_codes + list(EXTRA)
    rules = []
    for prefix, end in [('straight', 34), ('curly', 8221)]:
        glyph(prefix + 'Open')
        define(prefix + 'Text', [glyph(prefix + str(i)) for i in chars if i != end])
        escaped = group(prefix + str(i) if i != end else 'quoteEnd' for i in chars)
        rules.append(f"sub [{prefix}Open @{prefix}Text] @inputText' by {escaped};")
    define('inputText', [f'u{i}' for i in chars])
    lookup('quotes', rules + ["sub u34' by straightOpen;", "sub u8220' by curlyOpen;"])
    lookup('normalize', ['sub straightOpen by quoteStart;', 'sub curlyOpen by quoteStart;']
           + [f'sub u{i} by u{i-32};' for i in range(97, 123)]
           + [f'sub u{i} by u{ord(c)};' for i, c in EXTRA.items()]
           + [f'sub {prefix}{i} by pQ{ord(EXTRA[i]) if i in EXTRA else i};'
              for prefix, end in [('straight', 34), ('curly', 8221)] for i in chars if i != end])


def parentheses(define, lookup, n):
    tokens = [f'V{i}' for i in range(n)] + ['Plus', 'Times', 'Div', 'Mod', 'Minus']
    define("literals", ["p" + t for t in tokens])
    define("inner", ["w" + t for t in tokens])
    scope = ["@pending", "@work"]
    lookup("openGroups", ["sub [pOpen @inner] @literals' by @inner;"], scope)
    lookup("closeGroups", [f"sub pOpen wV{i} pClose by pV{i};" for i in range(n)], scope)


def arithmetic(glyph, define, lookup, group, n):
    # Scan a chain from left to right. Each right operand becomes the
    # accumulator for the next operation. A failed operation stays visible
    # to the error pass. Use single substitutions for the dispatch table:
    # some desktop engines skip ligatures called from a contextual lookup.
    values = [f'wV{i}' for i in range(n)]
    define('negative', [glyph(f'negative{i}') for i in range(n)])
    define('factors', [glyph(f'factor{i}') for i in range(n)])
    define('divisors', [glyph(f'divisor{i}') for i in range(n)])
    define('moduli', [glyph(f'modulus{i}') for i in range(n)])
    define('productsOps', ['wTimes', 'wDiv', 'wMod'])
    define('operands', ['@values', '@negative', '@factors', '@divisors', '@moduli'])
    scope = ['@work', '@negative', '@factors', '@divisors', '@moduli', 'fail']
    rules = []
    for i in range(n):
        sums = values[i:] + ['fail'] * i
        differences = values[i::-1] + ['fail'] * (n-i-1)
        products = [values[i*j] if i*j < n else 'fail' for j in range(n)]
        quotients = ['fail'] + [values[i // j] for j in range(1, n)]
        remainders = ['fail'] + [values[i % j] for j in range(1, n)]
        results = group(sums + differences + products + quotients + remainders)
        rules.append(f"sub wV{i} [wPlus wMinus @productsOps] @operands' by {results};")
    lookup('accumulate', rules, scope, None)
    glyph('spent')
    glyph('usedFactor')
    lookup('operands', ["sub wTimes @values' by @factors;", "sub wDiv @values' by @divisors;",
                        "sub wMod @values' by @moduli;"], scope, 'math')
    lookup('products', ["sub [@factors @divisors @moduli]' lookup accumulate;"], scope, 'math')
    # Dispatch both positions through a single context per tick. The two
    # cleanup contexts live once in each shared body.
    lookup('reduceProductsBody', ["sub @values' @productsOps @values by usedFactor;",
                                  "sub usedFactor @productsOps' by usedFactor;"], scope + ['usedFactor'], None)
    lookup('reduceProducts', ["sub [@values @productsOps]' lookup reduceProductsBody;"], scope, 'math')
    lookup('negate', ["sub wMinus @values' by @negative;"], scope, 'math')
    lookup('sumChain', ["sub [@values @negative]' lookup accumulate;"], scope, 'math')
    lookup('reduceChainBody', ["sub @values' [wPlus wMinus] @values by spent;",
                               "sub spent [wPlus wMinus]' by spent;"], scope + ['spent'], None)
    lookup('reduceChain', ["sub [@values wPlus wMinus]' lookup reduceChainBody;"], scope, 'math')
    lookup('dropSpent', ["sub [spent usedFactor] by erased;"], phase='math')


def serialize(font, table, record, sequence, runner):
    # Keep the large feature index array *before* LookupList. Interleaving
    # the two can put even the extension headers out of 16-bit reach.
    # Feature records are sorted by tag (grun, rlig). Both use the same lookups.
    table.FeatureList.FeatureRecord = [runner, record]
    table.FeatureList.FeatureCount = 2
    for script in table.ScriptList.ScriptRecord:
        lang = script.Script.DefaultLangSys
        lang.FeatureIndex, lang.FeatureCount = [0, 1], 2
    parts = []
    for obj in (table.ScriptList, table.FeatureList):
        writer = OTTableWriter(tableTag="GSUB")
        obj.compile(writer, font)
        parts.append(writer.getAllData())
    header = pack(">IHHH", 0x10000, 10, 10+len(parts[0]), 10+len(parts[0])+len(parts[1]))
    runner.Feature.LookupListIndex = []
    runner.Feature.LookupCount = 0
    record.Feature.LookupListIndex = []
    record.Feature.LookupCount = 0
    raw = font.getTableData("GSUB")
    off = unpack_from(">H", raw, 8)[0]
    offsets = unpack_from(f">{len(table.LookupList.Lookup)}H", raw, off+2)
    # HarfBuzz validates every subtable reference, including lookup aliases.
    counts = [unpack_from(">H", raw, off + offset + 4)[0] for offset in offsets]
    subtable_count = sum(counts) + sum(counts[i] for i in sequence)
    print(f"{subtable_count} GSUB subtable references", flush=True)
    if subtable_count >= 16384:
        raise ValueError(f"GSUB exceeds the shaper's subtable budget ({subtable_count} references)")
    shifted = [o + len(sequence)*2 for o in offsets]
    shifted.extend(shifted[i] for i in sequence)
    directory = pack(f">{len(shifted)+1}H", len(shifted), *shifted)
    return header + b"".join(parts) + directory + raw[off+2+2*len(table.LookupList.Lookup):]
