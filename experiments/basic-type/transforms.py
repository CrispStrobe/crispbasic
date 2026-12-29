"""Small signed dot products and radix-two Fourier butterflies for packed PRINT."""
from itertools import product
from math import cos, pi, sin, sqrt


def paper(text):
    return ' '.join(f'paperQ{ord(c)}' for c in text)


def dot_products(glyph, define, lookup, base, limit):
    """Fold up to four signed products, then print the sum or its square root."""
    operands = range(-limit, limit + 1)
    left = {n: glyph(f'dotLeft{n + limit}') for n in operands}
    right = {n: glyph(f'dotRight{n + limit}') for n in operands}
    products = {p: glyph(f'dotProduct{p + limit**2}') for p in sorted({i*j for i in operands for j in operands})}
    bound = 4 * limit**2
    sums = {n: glyph(f'dotSum{bound + n}') for n in range(-bound, bound + 1)}
    define('dotSums', list(sums.values()))
    define('dotProducts', list(products.values()))
    lookup('dotMultiply', [f'sub {a} {b} by {products[x*y]};'
                           for x, a in left.items() for y, b in right.items()], phase='compact')
    rules = []
    # Only three products can precede the final add. Split at row
    # boundaries to keep the ligature set offsets within 16 bits.
    for index, n in enumerate(range(-3 * limit**2, 3 * limit**2 + 1)):
        if index and index % 80 == 0:
            rules.append('subtable;')
        rules.extend(f'sub {sums[n]} {term} by {sums[n + p]};' for p, term in products.items())
    lookup('dotAdd', rules, ['@dotSums', '@dotProducts'], phase='compact')
    integer, root = glyph('dotInteger'), glyph('dotRoot')
    select, labels = [], {}
    for value, total in sums.items():
        for op in (integer, root):
            if op == root and value < 0:
                continue
            text = str(value) if op == integer else format(sqrt(value), '.9g')
            if text not in labels:
                labels[text] = glyph(f'dotText{len(labels)}')
            select.append(f'sub {total} {op} by {labels[text]};')
    lookup('dotFormat', select, phase='compact')
    lookup('dotOutput', [f'sub {label} by {paper(text)};' for text, label in labels.items()], phase='compact')
    return dict(enumerate([sums[0], integer, root, *left.values(), *right.values()], base))


def butterfly(size, k, even, odd):
    # Match the order of the scalar operations, including the rounding
    # of each real/imaginary component before the next stage.
    angle = -2 * pi * (k % (size // 2)) / size
    c, s = cos(angle), sin(angle)
    r = c * odd.real - s * odd.imag
    i = c * odd.imag + s * odd.real
    if k < size // 2:
        return complex(even.real + r, even.imag + i)
    return complex(even.real - r, even.imag - i)


def fourier(glyph, lookup, base):
    """Each stage combines two live half-size transforms at the requested bin."""
    def field(n):
        return format(n or 0, '10.6G')

    samples = {i: glyph(f'fftSample{i}') for i in range(2)}
    cmap = dict(enumerate(samples.values(), base))
    previous = [samples]
    labels = {}
    for size in (2, 4, 8):
        stage, rules = [], []
        for k in range(size):
            opcode = cmap[base + size + k] = glyph(f'fft{size}Bin{k}')
            half = previous[k % len(previous)]
            results = {}
            for (a, left), (b, right) in product(half.items(), repeat=2):
                value = butterfly(size, k, a, b)
                if size == 8:
                    text = field(value.real) + ',' + field(value.imag)
                    if text not in labels:
                        labels[text] = glyph(f'fftText{len(labels)}')
                    name = labels[text]
                else:
                    if value not in results:
                        results[value] = glyph(f'fft{size}K{k}Value{len(results)}')
                    name = results[value]
                rules.append(f'sub {opcode} {left} {right} by {name};')
            stage.append(results)
        lookup(f'fftStage{size}', rules, phase='compact')
        previous = stage
    lookup('fftOutput', [f'sub {label} by {paper(text)};' for text, label in labels.items()], phase='compact')
    return cmap


def conversions(glyph, lookup, base, scales, maximum):
    """Evaluate (amount / destination scale) * source scale in BASIC order."""
    amounts = [glyph(f'scaleAmount{i}') for i in range(maximum + 1)]
    factors = [glyph(f'scaleFactor{i}') for i in range(len(scales))]
    divide, multiply, labels = [], [], {}
    for amount, operand in enumerate(amounts):
        for j, divisor in enumerate(factors):
            quotient = glyph(f'scaleRatio{amount}x{j}')
            divide.append(f'sub {operand} {divisor} by {quotient};')
            for k, factor in enumerate(factors):
                value = amount / scales[j] * scales[k]
                text = format(value, '.9G')
                if 'E' in text:
                    significand, exponent = text.split('E')
                    text = f'{significand}E{int(exponent)}'
                text = text.rjust(14)
                if text not in labels:
                    labels[text] = glyph(f'scaleText{len(labels)}')
                multiply.append(f'sub {quotient} {factor} by {labels[text]};')
    lookup('scaleDivide', divide, phase='compact')
    lookup('scaleMultiply', multiply, phase='compact')
    lookup('scalePrint', [f'sub {label} by {paper(text)};' for text, label in labels.items()], phase='compact')
    return dict(enumerate(amounts + factors, base))
