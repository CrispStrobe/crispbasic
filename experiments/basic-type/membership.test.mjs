// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {render} from './test-shape.mjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileMembership} from './membership.mjs';

const compile = source => compileMembership(parseCompilerSource(source), 'fixture.bas');

function words(strings) {
    return `DIM labels$(${strings.length - 1})
labels$()=${strings.map(s => '"' + s + '"').join(',')}
total%=FNunique(labels$())
FOR at%=0 TO total%-1
  PRINT labels$(at%) "|";
NEXT
PRINT
END
DEF FNunique(words$())
LOCAL read%, seen%, write%, item$
write%=1
FOR read%=1 TO DIM(words$(),1)
  item$=words$(read%)
  FOR seen%=0 TO read%-1
    IF item$=words$(seen%) EXIT FOR
  NEXT
  IF seen%>=read% words$(write%)=item$:write%+=1
NEXT
=write%
`;
}

function paths(strings, delim = '/') {
    return `DIM names$(${strings.length})
${strings.map((s, i) => `names$(${i + 1})="${s}"`).join('\n')}
PRINT FNfolder(names$(),"${delim}")
END
DEF FNfolder(files$(),delimiter$)
LOCAL mark%, at%, old%
REPEAT
  old%=mark%
  mark%=INSTR(files$(1),delimiter$,mark%+1)
  FOR at%=2 TO DIM(files$(),1)
    IF LEFT$(files$(1),mark%)<>LEFT$(files$(at%),mark%) EXIT REPEAT
  NEXT
UNTIL mark%=0
=LEFT$(files$(1),old%-1)
`;
}

test('deduplication keeps first occurrences, case, empty strings and unequal lengths', () => {
    const result = compile(words(['tip', 'tip', 'Tip', '', '', 'tips', 'tip', 'top', 'tips']));
    assert.equal(result?.wide, false);
    assert.equal(render(result.program), 'tip|Tip||tips|top|\r\n');
    const equal = compile(words(['x', 'x']));
    const rightX = String.fromCodePoint(0xf0480 + 'x'.charCodeAt(0));
    const rightY = String.fromCodePoint(0xf0480 + 'y'.charCodeAt(0));
    assert.equal(render(equal.program), 'x|\r\n');
    assert.equal(render(equal.program.replace(rightX, rightY)), 'x|x|\r\n');
});

test('directory projection uses the last matching separator before the first difference', () => {
    assert.equal(render(compile(paths(['/home/alpha/tail', '/home/omega/tail'])).program), '/home\r\n');
    assert.equal(render(compile(paths(['one:two:leaf', 'one:two:fork', 'one:two:fish'], ':')).program), 'one:two\r\n');
    assert.equal(render(compile(paths(['/home/leaf', '/home'])).program), '\r\n');
    assert.equal(render(compile(paths(['home/local', 'zome/local'])).program), 'home/local\r\n');
});

test('incompatible traversal or delimiter declines the lowering', () => {
    assert.equal(compile(words(['a', 'b']).replace('EXIT FOR', 'write%=0')), undefined);
    assert.equal(compile(paths(['/a', '/b'], '//')), undefined);
    assert.equal(compile(words(['a'])), undefined);
    assert.equal(compile(paths(['/a'])), undefined);
});
