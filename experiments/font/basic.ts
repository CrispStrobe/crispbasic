/** Build GSUB rules. At shaping time the source and the invisible tokens
 * are interleaved. Each filter selects just the marks relevant to a rule. */
import type { Lookup, Rule } from './otl.ts';

export function basicSyntax(
  tokens: Map<string, number>, blocks: Map<string, number>,
  identifiers: string[], depths: number[],
) {
  const token = (name: string) => tokens.get(name)!;
  const block = (name: string) => blocks.get(name)!;
  const colon = token(';');
  const semi = token('..');
  const print = token('print(');
  const close = token(')');
  const eof = block('eof');
  const words = new Map<string, number[]>([
    ['PRINT', [print]], ['LET', []], ['END', [token('stop')]],
    ['FOR', [block('for')]], ['TO', [token(',')]], ['STEP', [token(',')]],
    ['NEXT', [block('end')]], ['WHILE', [block('while')]], ['ENDWHILE', [block('end')]],
    ['REPEAT', [block('repeat')]], ['UNTIL', [block('until')]],
    ['IF', [block('if')]], ['THEN', [token('then')]], ['ELSE', [block('else')]],
    ['MOD', [token('%')]], ['DIV', [token('//')]], ['ABS(', [token('math.abs(')]],
    ['LEN', [token('#')]], ['STR$(', [token('tostring(')]],
    ['<>', [token('~=')]], ['<=', [token('<=')]], ['>=', [token('>=')]],
  ]);
  const symbols = new Map([...'+-*()=<>'].map(char => [char, token(char)] as const));
  symbols.set(':', colon);
  symbols.set(';', semi);

  function change(name: string, from: number[], to: (glyph: number) => number[]): Rule['actions'] {
    return [[0, { name, replace: new Map(from.map(glyph => [glyph, to(glyph)])) }]];
  }
  const tests = [block('if'), block('while'), block('until')];
  const headers = [block('for'), block('while')];
  const eq = token('=');
  const conditionEnds = [token('then'), colon, eof];
  const comparisons = ['=', '~=', '<', '>', '<=', '>='].map(token);
  const beforeBlocks: Lookup[] = [
    {
      // The VM treats zero as true. Make BASIC's numeric test explicit.
      name: 'numeric condition', filter: [...tests, ...comparisons, ...conditionEnds],
      rules: [{ back: [tests], input: [conditionEnds],
        actions: change('nonzero', conditionEnds, end => [token('~='), token('first0'), end]) }],
    },
    {
      name: 'comparison in a condition', filter: [...tests, token('then'), colon, eq],
      rules: [{ back: [tests], input: [[eq]], actions: change('equal', [eq], () => [token('==')]) }],
    },
    {
      name: 'loop body', filter: [...headers, colon, block('do')],
      rules: [{ back: [headers], input: [[colon]], actions: change('begin loop', [colon], () => [block('do')]) }],
    },
    {
      // A one-line IF owns the rest of the line, including colon-separated statements.
      name: 'close inline IF', filter: [block('if'), eof],
      rules: [{ back: [[block('if')]], input: [[eof]], actions: change('end IF', [eof], () => [block('end'), eof]) }],
    },
  ];

  const names = identifiers.map(token);
  const ends = (word: string) => depths.map(depth => token(word + depth));
  const boundaries = [colon, token('stop'), token('eof'), ...ends('else'), ...ends('end')];
  const all = [...tokens.values()];
  const afterNames: Lookup[] = [
    {
      name: 'optional NEXT variable', filter: all,
      rules: [{ back: [ends('endfor')], input: [names], actions: change('omit counter', names, () => []) }],
    },
    {
      name: 'compact PRINT', filter: all,
      rules: [{ back: [[print]], input: [[semi]], ahead: [all.filter(g => !boundaries.includes(g))],
        actions: change('omit leading semicolon', [semi], () => []) }],
    },
    {
      // An interior semicolon streams another value. A final one suppresses
      // the line break. Only the latter should affect the choice of printer.
      name: 'trailing semicolon', filter: all,
      rules: [{ input: [[semi]], ahead: [boundaries], actions: change('hold line', [semi], () => [token('print')]) }],
    },
    {
      name: 'PRINT without newline', filter: [print, token('print'), ...boundaries],
      rules: [{ input: [[print]], ahead: [[token('print')]], actions: change('write', [print], () => [token('io.write(')]) }],
    },
    { name: 'consume trailing semicolon', replace: new Map([[token('print'), []]]) },
    {
      name: 'close PRINT list', filter: [print, token('io.write('), ...boundaries],
      rules: [{ back: [[print, token('io.write(')]], input: [boundaries],
        actions: change('finish output', boundaries, glyph => [close, glyph]) }],
    },
  ];
  return { words, symbols, beforeBlocks, afterNames };
}
