"""A compact desktop OpenType profile with conventional short lookups."""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.otlLib.builder import buildLigatureSubstSubtable
from letters import draw

DEST = Path(__file__).resolve().parents[2] / '.build' / 'basic-type'


def build(family='CrispBASIC Font', feature='rlig'):
    shapes, metrics, code = {}, {}, ['languagesystem DFLT dflt;', 'languagesystem latn dflt;']
    def glyph(name, text=''):
        shapes[name] = draw(text)
        # A leading narrow character (e.g. 1 in 15) must not pull the
        # second digit to the left when both digits share an outline.
        shapes[name].recalcBounds({})
        metrics[name] = (600 * len(text), getattr(shapes[name], 'xMin', 0))
        return name

    def chars(text):
        return ' '.join('u'+str(ord(c)) for c in text)

    def group(name, entries):
        code.append(f'@{name} = [{" ".join(entries)}];')

    def lookup(name, entries, *, ignore_space=True):
        code.append(f'lookup {name} {{')
        if ignore_space:
            code.append('lookupflag IgnoreMarks;')
        code.extend(entries)
        code.append(f'}} {name};')
        passes.append(name)

    glyph('.notdef', '?')
    spelling = {i: chr(i) for i in range(32, 127)}
    extra_spaces = [9, 0xA0, *range(0x2000, 0x200B), 0x202F]
    spelling.update(dict.fromkeys(extra_spaces, ' '))
    spelling.update({0x2018: '\x60', 0x2019: "'", 0x201C: '"', 0x201D: '"'})
    cmap = {i: glyph(f'u{i}', text) for i, text in spelling.items()}
    passes = []
    glyph('start', 'ERR')
    glyph('closed')
    glyph('loop')
    glyph('blank')
    group('inputText', cmap.values())
    quote_rules = []
    quote_modes = [('Straight', 'quote', 34, 34, 'q'), ('Curly', 'smartQuote', 0x201C, 0x201D, 's')]
    for mode, marker, opening, closing, prefix in quote_modes:
        glyph(marker)
        escaped = [glyph(f'{prefix}{i}', text) if i != closing else 'closed' for i, text in spelling.items()]
        group('body'+mode, [marker] + [g for g in escaped if g != 'closed'])
        group('escaped'+mode, escaped)
        quote_rules.append(f"sub @body{mode} @inputText' by @escaped{mode};")
    quote_rules.extend(f"sub u{opening}' by {marker};" for _, marker, opening, _, _ in quote_modes)
    lookup('quotes', quote_rules, ignore_space=False)
    group('lowercase', [f'u{i}' for i in range(97, 123)])
    group('uppercase', [f'u{i}' for i in range(65, 91)])
    group('spaces', [f'u{i}' for i in (32, *extra_spaces)])
    lookup('normalize', ['sub @lowercase by @uppercase;', 'sub @spaces by blank;'], ignore_space=False)
    lookup('header', [f'sub {chars(w)} by start;' for w in ['PRINT;', 'PRINT']] +
           [f'sub {chars("FORI=")} by loop;'])
    lookup('text', [f'sub start {marker} by {marker};' for _, marker, _, _, _ in quote_modes])

    # Each iteration expands the live counter into a visible digit and
    # a new counter. Reaching the saved limit emits only the final digit.
    glyph('showCounter')
    lookup('loopBody', [f'sub {chars(":")} start {chars("I;:NEXT" + end)} by showCounter;'
                        for end in ('I','')])
    glyph('to')
    lookup('limit', [f'sub {chars("TO")} by to;'])
    lookup('loopRange', [f'sub loop u{i+48} to u{j+48} showCounter by {glyph(f"i{i}to{j}")};'
                         for i in range(10) for j in range(i,10)])
    for step in range(10):
        lookup(f'tick{step}', [f'sub i{i}to{j} by u{i+48}' +
                              (f' i{i+1}to{j}' if i < j else '') + ';'
                              for i in range(10) for j in range(i,10)])

    def num(i):
        return f'u{i+48}' if i < 10 else f'n{i}'
    for i in range(10, 100):
        glyph(num(i), str(i))
    for i in range(100):
        glyph(f'out{i}', str(i))
    group('numbers', [num(i) for i in range(100)])
    group('operators', ['u42','u43','u45'])
    lookup('numbers', [f'sub {chars(str(i))} by {num(i)};' for i in range(10,100)])
    # Fold a single-digit assignment and the following colon into one
    # stored value. The next PRINT can read up to two such bindings.
    for name in 'AB':
        group('set'+name, [glyph(f'set{name}{i}', 'ERR') for i in range(10)])
    lookup('assign', [f'sub {chars(name+"="+str(i)+":")} by set{name}{i};'
                      for name in 'AB' for i in range(10)])
    group('sets', ['@setA','@setB'])
    for name in 'AB':
        lookup('read'+name, [f"sub set{name}{i} {middle}start {prefix}u{ord(name)}' by {num(i)};"
                             for i in range(10) for middle in ('', '@set'+('A' if name == 'B' else 'B')+' ')
                             for prefix in ('','[@numbers u65 u66] @operators ')])
    for step in range(2):
        lookup(f'consume{step}', [f'sub set{name}{i} start by start;' for name in 'AB' for i in range(10)])
    # Resolve one operation at a time from the left. Products come first.
    # Preserve the binding order of addition and subtraction in mixed chains.
    # Populate large ligature sets after feaLib resolves lookup references.
    arithmetic = {}
    def arithmetic_passes(prefix, name, rule):
        for step in range(4):
            lookup(f'{prefix}{step}', [rule])
            arithmetic[len(passes) - 1] = name

    arithmetic_passes('product', 'product', 'sub u48 u42 u48 by u48;')
    # A flat parenthesized expression uses the same direct accumulator as
    # PRINT. Resolve its products before opening it, then use its result
    # as a numeric operand in the surrounding expression.
    lookup('openParens', [f'sub u40 {num(i)} by out{i};' for i in range(100)])
    arithmetic_passes('parenSum', 'sum', 'sub out0 u43 u48 by out0;')
    lookup('closeParens', [f'sub out{i} u41 by {num(i)};' for i in range(100)])
    arithmetic_passes('outerProduct', 'product', 'sub u48 u42 u48 by u48;')
    # Some text engines skip nested ligature lookups in some contextual substitutions.
    # An accumulator immediately after PRINT makes each addition a direct
    # ligature and preserves left associativity.
    lookup('result', [f'sub start {num(i)} by out{i};' for i in range(100)])
    arithmetic_passes('sum', 'sum', 'sub out0 u43 u48 by out0;')
    code.append(f'feature {feature} {{')
    code.extend('lookup '+name+';' for name in passes)
    code.append(f'}} {feature};')
    code.append('table GDEF { GlyphClassDef , , [blank], ; } GDEF;')
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(shapes))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(shapes)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.font['head'].fontRevision = 1.101
    fb.setupNameTable(dict(familyName=family, styleName='Regular', fullName=family+' Regular',
        version='Version 1.101', uniqueFontIdentifier=family+' Regular 1.101',
        psName=family.replace(' ','')+'-Desktop', description='Run short BASIC programs in a document'))
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
    fb.setupPost()
    addOpenTypeFeaturesFromString(fb.font, '\n'.join(code))
    tables = {}
    for name, ops in [('product', [('*', int.__mul__)]), ('sum', [('+', int.__add__), ('-', int.__sub__)])]:
        lhs = num if name == 'product' else lambda i: f'out{i}'
        tables[name] = []
        for start in range(0, 100, 25):
            rules = {(lhs(i), chars(op), num(j)):lhs(fn(i,j))
                     for i in range(start, start+25) for j in range(100)
                     for op, fn in ops if 0 <= fn(i,j) < 100}
            tables[name].append(buildLigatureSubstSubtable(rules))
    gsub = fb.font['GSUB'].table
    indices = gsub.FeatureList.FeatureRecord[0].Feature.LookupListIndex
    for pos, name in arithmetic.items():
        item = gsub.LookupList.Lookup[indices[pos]]
        item.SubTable = tables[name]
        item.SubTableCount = len(item.SubTable)
    DEST.mkdir(exist_ok=True, parents=True)
    output = DEST / (family.replace(' ','')+'-Desktop.ttf')
    fb.save(output)
    print(output)


if __name__ == '__main__':
    build()
