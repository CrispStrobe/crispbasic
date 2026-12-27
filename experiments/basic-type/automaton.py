"""One-dimensional cellular automata with zero boundary conditions."""
from itertools import product

BASE = 0xF2000
COLUMNS = 21
ROWS = 24


def generate(glyph, define, lookup):
    names = ['caOpen', 'caClose', 'caZero', 'caOne', 'caTick', 'caStop']
    rules = [f'caRule{i}' for i in range(256)]
    cmap = {BASE + i: glyph(name) for i, name in enumerate(names + rules)}
    define('caRules', rules)
    define('caCells', ['caZero', 'caOne'])
    done = [glyph('caOld0'), glyph('caOld1')]
    cases = [glyph(f'caCase{i}') for i in range(8)]
    define('caOld', done)
    define('caCases', cases)
    for name in ['caHead', 'caSink', 'caWall']:
        glyph(name)

    def proc(name, rules, visible=None):
        lookup(name, rules, visible, phase=None)

    lookup('openCA', ['sub caOpen by caHead caSink caWall;', 'sub caClose by caWall;'])
    for i, cell in enumerate(('caZero', 'caOne')):
        proc(f'caPaper{i}', [f'sub caSink by paperQ{46 if i == 0 else 35} caSink;'])
    proc('caDraw', [
        f"sub caHead' caSink' lookup caPaper{i} {cell};"
        for i, cell in enumerate(('caZero', 'caOne'))
    ], ['caHead', 'caSink', '@caCells'])
    proc('caRetire', ['sub @caCells by @caOld;'])
    proc('caAdvance', ["sub caHead' @caCells' lookup caRetire;"], ['caHead', '@caCells'])
    proc('caDrawStep', ["sub caHead' lookup caDraw lookup caAdvance;"])
    proc('caLine', ['sub caSink by paperEol caSink;'])
    proc('caReturn', ["sub caHead' caSink' lookup caLine;"], ['caHead', 'caSink'])
    proc('caRestore', ['sub @caOld by @caCells;'])
    # Evaluate from left to right. A classified cell still exposes its
    # previous bit to the next neighborhood.
    by_bit = [['caZero', 'caWall', *[case for i, case in enumerate(cases) if not i & 2]],
              ['caOne', *[case for i, case in enumerate(cases) if i & 2]]]
    proc('caSelect', [
        f"sub [{' '.join(by_bit[left])}] {('caZero', 'caOne')[center]}' "
        f"{'[caZero caWall]' if right == 0 else 'caOne'} by caCase{4 * left + 2 * center + right};"
        for left, center, right in product(range(2), repeat=3)
    ], ['@caCells', '@caCases', 'caWall'])
    # A nested lookup starts at its supplied glyph. Walk the cells
    # explicitly, stopping at the right boundary of a short row.
    for width in range(1, COLUMNS + 1):
        proc(f'caRestore{width}', ["sub caHead' " + " ".join(
            ["@caOld' lookup caRestore"] * width) + ";"], ['caHead', '@caOld'])
        proc(f'caClassify{width}', ["sub caHead' caWall' " + " ".join(
            ["@caCells' lookup caSelect"] * width) + " caWall;"], ['caHead', '@caCells', 'caWall'])
    # A rule is matched once per cell, against its neighborhood tag.
    for rule in range(256):
        proc(f'caApply{rule}', [f"sub caCase{i} by {'caOne' if rule & (1 << i) else 'caZero'};" for i in range(8)])
    proc('caApply', [f"sub caRule{rule} @caCases' lookup caApply{rule};" for rule in range(256)],
         ['@caRules', '@caCases'])
    # Match the row width once. Restore and classify before committing
    # each cell to its next generation.
    proc('caEvolve', [
        f"sub caHead' lookup caRestore{width} lookup caClassify{width} caWall' " +
        "@caOld' lookup caApply " * width + "caWall;"
        for width in range(1, COLUMNS + 1)
    ], ['caHead', '@caOld', 'caWall'])
    proc('caEndTick', ['sub caTick by erased;'])
    proc('caConsume', ["sub caHead' caTick' lookup caEndTick;"], ['caHead', 'caTick'])
    proc('caBurst', ["sub caHead' " + ' '.join(['lookup caDrawStep'] * COLUMNS +
         ['lookup caReturn', 'lookup caEvolve', 'lookup caConsume']) + ";"])
    lookup('caStep', ["sub caHead' lookup caBurst caTick;"], ['caHead', 'caTick'], phase='automaton')
    lookup('caFinish', ["sub caSink by tail;",
          "sub [caHead caWall @caCells @caOld @caCases @caRules caStop caTick] by erased;"], phase='automatonFinish')
    return cmap
