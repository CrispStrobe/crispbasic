"""The WIDE decimal machine. All execution is in the font's GSUB table."""

REGS = 'ABCIJLKP'  # I/J = counters, L/K = remaining iterations, P = print scratch
PUBLIC = 'ABCIJ'
MEMORY = ['M' + c for c in 'ABCDEFGHIJKLMNOP']
PORT = 'Z'
BLOCK = 64


def generate(glyph, define, lookup, group, newline, digits):
    """Emit the lexer, subroutines and program counter for arithmetic loops."""
    digits += 1  # one sign extension digit above the magnitude

    def proc(name, rules, visible=None):
        lookup(name, rules, visible, phase=None)
        return name

    def call(name, *routines):
        return proc(name, ["sub wideHead' " + " ".join("lookup " + r for r in routines) + ";"])

    def subst(name, before, after):
        return proc(name, [f"sub {before} by {after};"])

    def bank(prefix):
        define(prefix, [glyph(prefix + str(i)) for i in range(10)])

    def transform(name, before, action):
        # A mark filter projects one register out of the interleaved rows.
        fields = ' '.join([f"@{before}' lookup {action}"] * digits)
        return proc(name, [f"sub wideHead' {fields};"], ['wideHead', '@' + before])

    for name in ('wideHead', 'wideSink', 'wideBack', 'wideStop', 'wideFault', 'wideFrame',
                 'wideBusy', 'wideResume', 'wideError', 'wideDead', 'wideBoot', 'wideStart', 'negativeSink', 'wideZero'):
        glyph(name)
    for r in REGS + PORT:
        bank('regW' + r)
    for name in ('argX', 'argY', 'res', 'carry', 'outDigit'):
        bank(name)
    define('result', ['@res', '@carry'])

    # X is the destination. Y supplies the second operand. A result retains
    # its carry (or borrow) until the adjacent higher digit has consumed it.
    for r in REGS + PORT:
        reg = 'regW' + r
        for arg in 'XY':
            transform('load' + arg + r, reg, subst('mark' + arg + r, '@' + reg, '@arg' + arg))
        transform('store' + r, 'result', proc('commit' + r,
                  [f'sub @res by @{reg};', f'sub @carry by @{reg};']))
        transform('release' + r, 'argY', subst('unmark' + r, '@argY', '@' + reg))
    invalid = group(f'{prefix}{i}' for prefix in ['res', 'carry'] for i in range(1, 9))
    proc('checkWide', [f"sub wideHead' {'@result ' * (digits - 1)}{invalid} by wideFault;",
                       f"sub wideHead' {'[res0 carry0] ' * (digits - 1)}[res9 carry9] by wideFault;"],
         ['wideHead', '@result'])

    def result(n):
        return ('res' if 0 <= n < 10 else 'carry') + str(n % 10)

    for name, sign in [('Add', 1), ('Sub', -1)]:
        for order in ['XY', 'YX']:
            rules = []
            for carry in [1, 0]:
                for a in range(10):
                    for b in range(10):
                        x, y = f"argX{a}'", f"argY{b}"
                        prefix = '@carry ' if carry else ''
                        pair = f'{prefix}{"@argY " if carry else ""}{x} {y}' if order == 'XY' else f'{prefix}{y} {x}'
                        rules.append(f'sub {pair} by {result(a + sign * (b + carry))};')
            name2 = name + order
            proc('digit' + name2, rules, ['@argX', '@argY', '@result'])
            transform('apply' + name2, 'argX', 'digit' + name2)
    for name, fn in [('Inc', lambda n, c: n + c), ('Dec', lambda n, c: n - c),
                     ('Neg', lambda n, c: -n - c), ('Double', lambda n, c: n * 2 + c)]:
        rules = []
        for n in range(10):
            rules.append(f"sub @carry argX{n}' by {result(fn(n, 1))};")
            rules.append(f"sub @res argX{n}' by {result(fn(n, 0))};")
            rules.append(f"sub argX{n}' by {result(fn(n, int(name in ['Inc', 'Dec'])))};")
        proc('digit' + name, rules, ['@argX', '@result'])
        transform('apply' + name, 'argX', 'digit' + name)
    for order in ['XY', 'YX']:
        rules = []
        for i in range(10):
            pair = f"@argX' argY{i}" if order == 'XY' else f"argY{i} @argX'"
            rules.append(f'sub {pair} by res{i};')
        proc('digitCopy' + order, rules, ['@argX', '@argY'])
        transform('applyCopy' + order, 'argX', 'digitCopy' + order)

    def binary(op, dst, src):
        order = 'XY' if (REGS + PORT).index(dst) < (REGS + PORT).index(src) else 'YX'
        return call('do' + op + dst + src, 'loadX' + dst, 'loadY' + src,
                    'apply' + op + order, 'checkWide', 'store' + dst, 'release' + src)

    def unary(op, r):
        return call('do' + op + r, 'loadX' + r, 'apply' + op, 'checkWide', 'store' + r)

    # Convert the ASCII input only if the program begins with WIDE:.
    # No ordinary Grid tokens are consumed by this path.
    chars = list(range(32, 127)) + [newline]
    define('wideChars', [glyph('wa' + str(i)) for i in chars] + [glyph('waEnd')])
    lookup('widePrefix', ['sub boot u87 u73 u68 u69 u58 by wideBoot;'])
    lookup('wideText', ["sub [wideBoot @wideChars] [@chars eof]' by @wideChars;"])
    # Protect literal spaces, punctuation and keywords before tokenizing.
    # A quoted character becomes one instruction, including across resumes.
    glyph('startQuoteW')
    glyph('endQuoteW')
    letters = [i for i in range(32, 127) if i != 34]
    define('quotedW', ['opChar' + str(i) for i in letters])
    quoted = group('opChar' + str(i) if i != 34 else 'endQuoteW' for i in range(32, 127))
    lookup('wideQuotes', [f"sub [startQuoteW @quotedW] {group('wa'+str(i) for i in range(32, 127))}' by {quoted};",
                          "sub wa34' by startQuoteW;"])
    lookup('wideBlanks', ['sub wa32 by NULL;'])
    glyph('wideEol')
    glyph('wideEof')
    lookup('wideLines', ['sub wa58 by wideEol;', f'sub wa{newline} by wideEol;',
                         'sub waEnd by wideEol wideEof;'])
    define('wideRawDigit', [f'wa{48+i}' for i in range(10)])
    for k in range(digits - 1):
        bank('lit' + str(k))
        after = 'wideEol' if k == 0 else '@lit' + str(k-1)
        lookup('tagDigit' + str(k), [f"rsub @wideRawDigit' {after} by @lit{k};"])
    # The current opcode identifies the literal. The first unfilled
    # destination digit is filled on each call, low to high.
    literal_ops = ['Set' + r for r in 'ABC'] + ['Neg' + r for r in 'ABC'] + ['For', 'ForZero', 'Inner']
    define('literalPC', ['pc' + op for op in literal_ops])
    literal_digits = []
    select, clear = [], []
    for k in range(digits - 1):
        bank('picked' + str(k))
        for src, dst, actions in [('lit', 'picked', select), ('picked', 'lit', clear)]:
            tag = subst(f'tag{dst}{k}', f'@{src}{k}', f'@{dst}{k}')
            actions.append(proc(f'find{dst}{k}', [f"sub @literalPC' @{src}{k}' lookup {tag};"],
                                ['@literalPC', f'@{src}{k}', 'wideEol']))
        rules = [f"sub @argX' {'@argX ' * (digits-k-1)}picked{k}{i} by res{i};" for i in range(10)]
        rules.append("sub @argX' by res0;")
        literal_digits.append(proc('readLit' + str(k), rules, ['@argX', f'@picked{k}']))
    literal_digits.append(subst('signExtend', '@argX', 'res0'))
    for tag, ops in [('selectLit', select), ('clearLit', clear)]:
        proc(tag, ["sub wideHead' @literalPC' " + ' '.join('lookup ' + op for op in ops) + ';'],
             ['wideHead', '@literalPC'])
    proc('fillLiteral', ["sub wideHead' " + ' '.join(f"@argX' lookup {op}" for op in literal_digits) + ';'],
         ['wideHead', '@argX'])
    call('loadLiteral', 'selectLit', 'fillLiteral', 'clearLit')

    instructions = {}
    patterns = []
    opcodes_by_text = {}
    def instruction(op, text, action, literal=False):
        instructions[op] = action
        opcodes_by_text[text] = "op" + op
        encoded = ['wa' + str(ord(c)) for c in text]
        if text.endswith("1"):
            encoded[-1] = 'lit01'  # trailing digits already have place tags
        if not literal:
            encoded.append('wideEol')
        patterns.append(f'sub {" ".join(encoded)} by op{op};')

    for a in PUBLIC:
        if a in 'ABC':
            load = call('setW' + a, 'loadX' + a, 'loadLiteral', 'store' + a)
            instruction('Set' + a, a + '=', load, True)
            instruction('Neg' + a, a + '=-', call('negative' + a, load, unary('Neg', a)), True)
            for op, symbol in [('Inc', '+1'), ('Dec', '-1'), ('Double', '+' + a)]:
                instruction(op + a, a + '=' + a + symbol, unary(op, a))
            for b in PUBLIC:
                if a == b:
                    continue
                for op, value in [('Copy', b), ('Add', a + '+' + b), ('Sub', a + '-' + b)]:
                    instruction(op + a + b, a + '=' + value, binary(op, a, b))

    # Map one addressed cell to the shared port for a single instruction.
    # Cells follow A in each decimal plane, so the existing arithmetic and
    # carry rules work in the same order as for any other register pair.
    transfers = [('Load', 'A=', binary('Copy', 'A', PORT)),
                 ('Store', None, binary('Copy', PORT, 'A')),
                 ('Plus', 'A=A+', binary('Add', 'A', PORT)),
                 ('Minus', 'A=A-', binary('Sub', 'A', PORT))]
    for slot in MEMORY:
        bank('regW' + slot)
        transform('open' + slot, 'regW' + slot, subst('map' + slot, '@regW' + slot, '@regWZ'))
        transform('close' + slot, 'regWZ', subst('unmap' + slot, '@regWZ', '@regW' + slot))
        for op, prefix, action in transfers:
            instruction(op + slot, prefix + slot if prefix else slot + '=A',
                        f'open{slot} lookup {action} lookup close{slot}')

    # B is a zero-based address. Match every digit so negative and large
    # addresses cannot alias a cell. The selected cell uses the same port
    # and copy operations as directly addressed memory.
    indexed = []
    for op, syntax, action in [('IndexedLoad', 'A=M(B)', transfers[0][2]),
                               ('IndexedStore', 'M(B)=A', transfers[1][2])]:
        rules = []
        for i, slot in enumerate(MEMORY):
            address = ' '.join('regWB' + digit for digit in reversed(str(i).zfill(digits)))
            rules.append(f"sub wideHead' lookup open{slot} lookup {action} lookup close{slot} {address};")
        rules.append("sub wideHead' by wideFault;")
        instruction(op, syntax, proc(op, rules, ['wideHead', '@regWB']))
        indexed.extend(['op' + op, 'pc' + op])

    # Independent counters and frames let an outer loop re-enter the inner FOR.
    glyph('wideInner')
    glyph('wideBackJ')
    for counter, remaining, op, nxt, back in [('I', 'L', 'For', 'Next', 'wideBack'),
                                              ('J', 'K', 'Inner', 'NextJ', 'wideBackJ')]:
        reg = 'regW' + counter
        count = 'regW' + remaining
        subst('zeroWide' + counter, '@' + reg, reg + '0')
        subst('start' + counter, '@' + reg, reg + '1')
        reset = proc('reset' + counter, [f"sub wideHead' @{reg}' lookup start{counter} " +
                     f"@{reg}' lookup zeroWide{counter} " * (digits - 1) + ';'], ['wideHead', '@' + reg])
        zero = f"{count}0 " * digits
        check = proc('checkCount' + counter, [f"sub wideHead' {zero}by wideFault;"], ['wideHead', '@' + count])
        instruction(op, f'FOR{counter}=1TO', call('do' + op, reset, 'loadX' + remaining,
                    'loadLiteral', 'store' + remaining, check), True)
        jump = proc('goBack' + counter, [f"ignore sub wideHead' {zero};",
                    f"sub wideHead' by {back};"], ['wideHead', '@' + count])
        instruction(nxt, 'NEXT' + counter, call('do' + nxt, unary('Inc', counter), unary('Dec', remaining), jump))

    transform('resetToZero', 'regWI', 'zeroWideI')
    instruction('ForZero', 'FORI=0TO', call('doForZero', 'resetToZero', 'loadXL',
                'loadLiteral', 'storeL', unary('Inc', 'L')), True)

    # Strength reduction is safe only when the entire loop increments
    # or decrements a register by one. The final counter is still visible.
    fused = {}
    add_count = binary('Add', 'I', 'L')
    instructions['EmptyLoop'] = add_count
    for r in 'ABC':
        for op, arithmetic in [('Inc', 'Add'), ('Dec', 'Sub')]:
            key = 'Count' + op + r
            fused[op + r] = key
            instructions[key] = call('do' + key, binary(arithmetic, r, 'L'), add_count)

    # Append a snapshot at the sink. Printing negative values first takes
    # the magnitude in a private scratch register, leaving the source intact.
    subst('markMinus', 'wideSink', 'negativeSink')
    unary('Neg', 'P')
    proc('magnitude', ["sub wideHead' lookup doNegP wideSink' lookup markMinus " +
                       "@regWP' " * (digits-1) + "regWP9';"], ['wideHead','wideSink','@regWP'])
    define('places', [glyph('placeW' + str(k)) for k in reversed(range(digits))])
    slots = ' '.join('placeW' + str(k) for k in reversed(range(digits)))
    for name in ('fieldStart', 'fieldNegative', 'fieldSpace', 'fieldSign'):
        glyph(name)
    # The high digit of the absolute value is always zero, leaving room
    # for the sign in the last blank of a ten-column numeric field.
    for name, end in [('Held', ''), ('Print', 'paperEol ')]:
        for field in [False, True]:
            tag = ('Field' if field else '') + name
            rules = []
            for sink, minus in [('wideSink', False), ('negativeSink', True)]:
                if field:
                    prefix = 'paperQ32 ' * (10 - digits) + ('fieldNegative' if minus else 'fieldStart')
                else:
                    prefix = ('paperQ45 ' if minus else '') + 'wideStart'
                rules.append(f'sub {sink} by {prefix} {slots} {end}wideSink;')
            proc('slots' + tag, rules)
            proc('allocate' + tag, [f"sub wideHead' [wideSink negativeSink]' lookup slots{tag};"],
                 ['wideHead', 'wideSink', 'negativeSink'])
    rules = []
    for k in range(digits):
        for i in range(10):
            rules.append(f"sub placeW{k}' {'@places ' * k}{'@regWP ' * k}regWP{i} by outDigit{i};")
    proc('copyPrintedDigit', rules, ['@places', '@regWP'])
    transform('writePrint', 'places', 'copyPrintedDigit')
    for a in PUBLIC:
        copy = binary('Copy', 'P', a)
        action = call('printW' + a, copy, 'magnitude', 'allocatePrint', 'writePrint')
        held = call('holdW' + a, copy, 'magnitude', 'allocateHeld', 'writePrint')
        instruction('Hold' + a, 'PRINT;' + a + ';', held)
        for tag, end in [('Held', ';'), ('Print', '')]:
            field = call('field' + tag + a, copy, 'magnitude', 'allocateField' + tag, 'writePrint')
            instruction('Field' + tag + a, 'PRINT,' + a + end, field)
        for semi in ['', ';']:
            instruction('Print' + a, 'PRINT' + semi + a, action)
    # Narrow nonnegative fields retain the low places only after checking
    # that the high places are zero. The normal leading-zero pass pads them.
    for width in (4, 5, 6):
        label = 'Narrow' + str(width)
        check = proc('check' + label, [
            f"ignore sub wideHead' {'@regWA ' * width}{'regWA0 ' * (digits - width)};",
            "sub wideHead' by wideFault;"], ['wideHead', '@regWA'])
        slots = ' '.join('placeW' + str(k) for k in reversed(range(width)))
        proc('slots' + label, [f'sub wideSink by fieldStart {slots} wideSink;'])
        allocate = proc('allocate' + label, [f"sub wideHead' wideSink' lookup slots{label};"],
                        ['wideHead', 'wideSink'])
        write = proc('write' + label, ["sub wideHead' " + "@places' lookup copyPrintedDigit " * width + ";"],
                     ['wideHead', '@places'])
        instruction(label, f'PRINT#{width}A;', call('do' + label, check, 'doCopyPA', allocate, write))
    for i in letters:
        instructions['Char' + str(i)] = 'putChar'
    instruction('Line', 'PRINT', 'putChar')
    patterns.extend(['sub wa80 wa82 wa73 wa78 wa84 startQuoteW by opQuote;',
                     'sub endQuoteW wa59 wideEol by opQuote;', 'sub endQuoteW wideEol by opLine;'])
    instructions['Quote'] = None

    # Tests are evaluated against the sign extension and all decimal places.
    # On a miss, seek the next delimiter instead of stepping over the body.
    glyph('wideSkip')
    for r in PUBLIC:
        reg = 'regW' + r
        zero = f'{reg}0 ' * digits
        negative = f'@{reg} ' * (digits - 1) + f'{reg}9 '
        for op, symbol, matches, invert in [('Eq', '=', [zero], True), ('Ne', '<>', [zero], False),
                                            ('Lt', '<', [negative], True), ('Ge', '>=', [negative], False),
                                            ('Le', '<=', [zero, negative], True), ('Gt', '>', [zero, negative], False)]:
            rules = ([f"ignore sub wideHead' {m};" for m in matches] + ["sub wideHead' by wideSkip;"]
                     if invert else [f"sub wideHead' {m}by wideSkip;" for m in matches])
            instruction(op + r, 'IF' + r + symbol + '0THEN', proc('testW' + op + r, rules, ['wideHead', '@' + reg]))
    instruction('Else', 'ELSE', subst('skipElse', 'wideHead', 'wideSkip'))
    instruction('EndIf', 'ENDIF', None)
    instruction('End', 'END', subst('stopWide', 'wideHead', 'wideStop'))

    ops = [glyph('op' + name) for name in instructions]
    live = [glyph('pc' + name) for name in instructions]
    define('opcodes', ops)
    define('live', live)
    proc('writeChar', [f"sub wideSink' pcChar{i} by paperQ{i} wideSink;" for i in letters] +
         ["sub wideSink' pcLine by paperEol wideSink;"], ['wideSink', '@live'])
    proc('putChar', ["sub wideHead' wideSink' lookup writeChar;"], ['wideHead', 'wideSink'])
    lookup('wideFuse', patterns)
    lookup('stripQuoteW', ['sub opQuote by NULL;'])
    tests = ['op' + name for name in instructions if name[:2] in ('Eq', 'Ne', 'Lt', 'Le', 'Gt', 'Ge') and len(name) == 3]
    define('wideTests', tests)
    # A resumed stream already passed validation. A live opcode or a
    # consumed FOR header must still separate the delimiters on its sides.
    # Otherwise two successive completed loops can look like NEXT NEXT.
    lookup('validateIf', ["sub [@wideTests opElse] @wideTests' by wideFault;",
                          "sub [wideBoot opEndIf] [opElse opEndIf]' by wideFault;",
                          "sub opElse opElse' by wideFault;", "sub [@wideTests opElse] wideEof' by wideFault;"],
           ['wideBoot', '@wideTests', 'opElse', 'opEndIf', 'wideEof', '@live'])
    lookup('validateInner', ["sub opInner opInner' by wideFault;", "sub [wideBoot opNextJ] opNextJ' by wideFault;",
                             "sub opInner wideEof' by wideFault;"], ['wideBoot', 'opInner', 'opNextJ', 'wideEof', 'wideInner', '@live'])
    define('outer', ['opFor', 'opForZero'])
    lookup('validateLoops', ["sub @outer @outer' by wideFault;",
                             "sub [wideBoot opNext] opNext' by wideFault;",
                             "sub @outer wideEof' by wideFault;"],
           ['wideBoot', '@outer', 'opNext', 'wideEof', 'wideFrame', 'wideDead', '@live'])
    lookup('wideEnd', ['sub wideEof by opEnd;'])
    proc('fuseCount', [f'sub op{op} opNext by op{dest};' for op, dest in fused.items()])
    lookup('fuseLoop', ["sub opFor @opcodes' lookup fuseCount opNext;"], ['@opcodes', '@live'])
    lookup('fuseEmpty', ["sub opFor opNext' by opEmptyLoop;"], ['@opcodes', '@live'])
    define('literalOp', ['op' + name for name in literal_ops])
    lookup('requireDigits', ["sub @literalOp' wideEol by wideFault;"])
    lookup('checkWideChars', ['sub [@wideChars startQuoteW endQuoteW] by wideFault;'])
    lookup('startPC', ["sub wideBoot @opcodes' by @live;"], ['wideBoot', '@opcodes','@live'])
    # Mark filters scan past unused cells. Only allocate the planes needed
    # by this stream, so ordinary WIDE loops retain their small footprint.
    def initialize(slots):
        cells = ' '.join('regW' + r + '0' for _ in range(digits) for r in [*REGS, *slots])
        return f'sub wideBoot by wideHead wideSink {cells};'

    for end in (16, 12, 8, 4):
        name = f'wideBank{end}'
        selected = [prefix + op + slot for slot in MEMORY[end-4:end]
                    for op, _, _ in transfers for prefix in ('op', 'pc')]
        define(name, selected + (indexed if end == len(MEMORY) else []))
        proc('allocate' + name, [initialize(MEMORY[:end])])
        lookup('init' + name, [f"sub wideBoot' lookup allocate{name} @{name};"], ['wideBoot', '@' + name])
    lookup('initWide', [initialize([])])

    lookup('rejectWide', ["sub wideHead' wideFault by wideFault;"], ['wideHead', 'wideFault'])
    lookup('resumeWide', ['sub wideResume by wideHead wideSink;'])
    # Exactly one opcode is live. After dispatch, advance to the next
    # instruction or use the loop frame to reactivate the first body op.
    proc('dispatchW', [f"sub wideHead' lookup {fn} pc{op};" for op, fn in instructions.items() if fn],
         ['wideHead', '@live'])
    subst('light', '@opcodes', '@live')
    proc('retireW', [f'sub pc{op} by ' + {'For': 'wideFrame', 'ForZero': 'wideFrame', 'Inner': 'wideInner'}.get(op, 'op' + op) + ';'
                     for op in instructions])
    proc('movePC', ["sub @live' lookup retireW @opcodes' lookup light;"], ['@live', '@opcodes'])
    subst('closeW', 'wideFrame', 'wideDead')
    define('closeOps', ['pcNext', 'pcEmptyLoop'] + ['pc' + op for op in fused.values()])
    proc('finishW', ["sub wideHead' wideFrame' lookup closeW @closeOps';"],
         ['wideHead', 'wideFrame', '@closeOps'])
    proc('advanceW', ["sub wideHead' @live' lookup movePC;"], ['wideHead', '@live'])
    proc('repeatW', ["sub wideFrame' @opcodes' lookup light;"], ['wideFrame', '@opcodes'])
    proc('jumpW', ["sub wideBack' wideFrame' lookup repeatW pcNext' lookup retireW;"],
         ['wideBack', 'wideFrame', 'pcNext'])
    subst('backDone', 'wideBack', 'wideHead')
    subst('closeInner', 'wideInner', 'opInner')
    proc('finishInner', ["sub wideHead' wideInner' lookup closeInner pcNextJ';"],
         ['wideHead', 'wideInner', 'pcNextJ'])
    proc('repeatInner', ["sub wideInner' @opcodes' lookup light;"], ['wideInner', '@opcodes'])
    proc('jumpInner', ["sub wideBackJ' wideInner' lookup repeatInner pcNextJ' lookup retireW;"],
         ['wideBackJ', 'wideInner', 'pcNextJ'])
    subst('innerDone', 'wideBackJ', 'wideHead')
    proc('afterTarget', ["sub [opElse opEndIf]' @opcodes' lookup light;"], ['@opcodes'])
    proc('findTarget', ["sub @live' lookup retireW [opElse opEndIf]' lookup afterTarget;"],
         ['@live', 'opElse', 'opEndIf'])
    proc('skipW', ["sub wideSkip' @live' lookup findTarget;"], ['wideSkip', '@live'])
    subst('skipDone', 'wideSkip', 'wideHead')
    call('stepW', 'dispatchW', 'finishW', 'finishInner', 'advanceW', 'jumpW', 'jumpInner',
         'skipW', 'backDone', 'innerDone', 'skipDone')
    # Group one runner batch in a top-level lookup. A longer burst leaves
    # room in the lookup directory while preserving the number of steps.
    call('blockW', *(['stepW'] * BLOCK))
    lookup('runWide', ["sub wideHead' lookup blockW;"], phase='wide')

    # A pause keeps the PC, registers and loop frame after the output.
    # A resume supplies a fresh head and sink ahead of that suffix.
    lookup('wideTimeout', ["sub wideHead wideSink' by wideBusy;",
                           "sub wideFault wideSink' by wideError;",
                           "sub wideSink' wideFault by wideError;"],
           ['wideHead', 'wideSink', 'wideFault'], phase='wideFinish')
    lookup('dropZeros', ["sub [wideStart wideZero] outDigit0' @outDigit by wideZero;",
                         "sub [fieldStart fieldSpace] outDigit0' @outDigit by fieldSpace;",
                         "sub [fieldNegative fieldSign] outDigit0' @outDigit by fieldSign;"], phase='wideFinish')
    lookup('fieldMinus', ["sub fieldSign' @outDigit by paperQ45;"], phase='wideFinish')
    lookup('wideDigits', [f'sub outDigit{i} by paperQ{48+i};' for i in range(10)], phase="wideFinish")
    lookup('wideDone', ['sub wideHead by NULL;', 'sub wideFault by NULL;', 'sub wideStop by NULL;', 'sub wideZero by NULL;', 'sub wideStart by NULL;',
                        'sub fieldStart by NULL;', 'sub fieldNegative by NULL;',
                        'sub fieldSpace by paperQ32;', 'sub fieldSign by paperQ32;',
                        'sub wideSink by tail;'], phase='wideFinish')
    return opcodes_by_text
