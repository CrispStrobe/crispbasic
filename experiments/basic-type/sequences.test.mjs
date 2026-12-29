// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {compileSequences} from './sequences.mjs';
import {render} from './test-shape.mjs';
import {packWide} from './pack-wide.mjs';
import target from './target.json' with {type: 'json'};

const compile = s => compileSequences(parseCompilerSource(s), 'fixture.bas');

test('cumulative deviation sums live pair differences for each prefix', () => {
    const b = target.deviationBase, size = target.deviationMaxValue + 1, paper = target.packedPrintBase;
    const left = value => b + 1 + value, right = value => b + 1 + size + value;
    const count = n => b + 2 * size + n;
    const eol = paper + 95, stop = paper + 96;
    const program = String.fromCodePoint(b, count(1), eol,
        b, left(1), right(3), count(2), eol,
        b, left(1), right(3), left(1), right(5), left(3), right(5), count(3), eol, stop);
    assert.equal(render(program), '0\r\n1\r\n1.63299316\r\n');
    const revised = program.replaceAll(String.fromCodePoint(right(5)), String.fromCodePoint(right(3)));
    assert.equal(render(revised), '0\r\n1\r\n0.942809042\r\n');
});

test('entropy counts live characters and formats the rounded sum', () => {
    const source = `PRINT FNmeasure("ABBA")
END
DEF FNmeasure(text$)
LOCAL symbols$, hits%, length%, terms(), keys%, i%, j%
symbols$ = ""
length% = LEN(text$)
FOR i%=1 TO length%
  IF INSTR(symbols$, MID$(text$,i%,1))=0 THEN symbols$ += MID$(text$,i%,1)
NEXT i%
keys% = LEN(symbols$)
DIM terms(keys%-1)
FOR i%=1 TO keys%
  hits%=0
  FOR j%=1 TO length%
    IF MID$(symbols$,i%,1)=MID$(text$,j%,1) THEN hits%+=1
  NEXT j%
  terms(i%-1)=(hits%/length%)*FNlogbase(hits%/length%)
NEXT i%
= -SUM(terms())
DEF FNlogbase(x)
= LN(x)/LN(2)`;
    const {mode, program} = compile(source);
    assert.equal(mode, 'entropy');
    assert.equal(render(program), '         1\r\n');
    assert.equal(render(program.replaceAll('A=66↵', 'A=65↵')), '        -0\r\n');
    assert.equal(render(compile(source.replace('ABBA', 'AAAB')).program), '0.811278124\r\n');
    assert.equal(compile(source.replace('/LN(2)', '/LN(3)')), undefined);
});

test('number names select words and punctuation from the shaped decimal groups', () => {
    const b = target.numberNamesBase, paper = target.packedPrintBase;
    const renderGroups = (billions, millions, thousands, units) =>
        render(String.fromCodePoint(b + billions, b + 1002, b + millions, b + 1001,
            b + thousands, b + 1000, b + units, paper + 95, paper + 96));
    assert.equal(renderGroups(0, 0, 0, 0), 'zero\r\n');
    assert.equal(renderGroups(0, 1, 0, 21), 'one million and twenty-one \r\n');
    assert.equal(renderGroups(0, 1, 0, 121), 'one million, one hundred and twenty-one \r\n');
    assert.equal(renderGroups(0, 1, 1, 0), 'one million, one thousand  \r\n');
    assert.equal(renderGroups(2, 0, 310, 0), 'two billion, three hundred and ten thousand  \r\n');
});

test('ordered partitions use the supplied multiplicities during shaping', () => {
    const base = target.partitionBase, limit = target.partitionLimit;
    const tupleSpace = limit ** limit;
    const countsBase = base + limit * limit * tupleSpace + (limit + 1) ** limit;
    const requested = countsBase + 1 + (limit + 1);
    const tupleBase = base + (limit + 1) * tupleSpace;
    const tuples = [0, 1, limit, limit + 1];
    const program = String.fromCodePoint(
        ...tuples.flatMap(key => [requested, tupleBase + key]), target.packedPrintBase + 96,
    );
    assert.equal(render(program), ' ( 1 ) ( 2 )\r\n ( 2 ) ( 1 )\r\n');
    const revised = program.replaceAll(String.fromCodePoint(requested), String.fromCodePoint(countsBase + 2));
    assert.equal(render(revised), ' ( 1 2 ) ( )\r\n');
});

test('logic puzzle keeps one failed statement and discards assignments with multiple failures', () => {
    const base = target.logicPuzzleBase, stop = target.packedPrintBase + 96;
    const assignment = (...statements) => base + statements.reduce((mask, i) => mask | (1 << (i - 1)), 0);
    const solution = assignment(1, 3, 4, 6, 7, 11), nearMiss = assignment(1, 4);
    const program = String.fromCodePoint(assignment(), nearMiss, solution, stop);
    assert.equal(render(program), 'Near miss with statements 1 4 true (failed 8).\r\n' +
        'Solution! with statements 1 3 4 6 7 11 true.\r\n');
    assert.equal(render(program.replace(String.fromCodePoint(solution), String.fromCodePoint(assignment(1)))),
        'Near miss with statements 1 4 true (failed 8).\r\n');
});

test('packed IBAN checks compute remainders and select the diagnostic in the font', () => {
    const base = target.ibanBase, paper = target.packedPrintBase;
    const text = (value, bank) => Array.from(value, char => bank + char.charCodeAt(0) - 32);
    const row = (decimal, supplied) => [
        base + 10, ...Array.from(decimal, digit => base + Number(digit)), base + 11 + supplied,
        ...text('valid', paper), ...text(' expected ', base + 111), base + 206, paper + 95,
    ];
    const digits = '9600012345'.repeat(6) + '6789';
    const check = 98 - Number((BigInt(digits) * 100n) % 97n);
    const program = String.fromCodePoint(...row('32', 2), ...row('32', 3), ...row(digits, check), paper + 96);
    assert.equal(render(program), '  valid\r\ninvalid expected 2\r\n  valid\r\n');
    assert.equal(render(program.replace(String.fromCodePoint(base + 3), String.fromCodePoint(base + 4))),
        'invalid expected 69\r\ninvalid expected 2\r\n  valid\r\n');
});

test('aligned fields measure the widest literal during shaping and preserve empty fields', () => {
    const source = `DATA 2
DATA "a|bb"
DATA "cccc|d|"
width%=0
READ count%
FOR i%=1 TO count%
READ row$
REPEAT
part$=FNfield(row$,"|")
IF LEN(part$)>width% THEN width%=LEN(part$)
UNTIL part$=""
NEXT
@%=width%
RESTORE
READ count%
FOR i%=1 TO count%
READ row$
REPEAT
part$=FNfield(row$,"|")
PRINT FNformat(part$,width%,"left"),;
UNTIL part$=""
PRINT
NEXT
END
DEF FNfield(row$,delimiter$)
PRIVATE cursor%
LOCAL previous%
IF cursor%=0 THEN previous%=1 ELSE previous%=cursor%+LEN(delimiter$)
cursor%=INSTR(row$+delimiter$,delimiter$,previous%)
IF cursor%=0 THEN ="" ELSE =MID$(row$,previous%,cursor%-previous%)+" "
DEF FNformat(part$,field%,mode$)
IF part$="" THEN =""
CASE mode$ OF
WHEN "right": = STRING$(field%-LEN(part$)," ")+part$
ENDCASE
=part$`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'aligned-fields');
    const expected = (records, width) => records.map(row => row.map(word => word.padEnd(width)).join('') + '\r\n').join('');
    assert.equal(render(compiled.program), expected([['a', 'bb'], ['cccc', 'd', '']], 5));
    const c = String.fromCodePoint(target.alignedFieldsBase + 'c'.charCodeAt(0) - 32);
    assert.equal(render(compiled.program.replace(c.repeat(4), c)), expected([['a', 'bb'], ['c', 'd', '']], 3));
    assert.equal(compile(source.replace('"left"', '"right"')), undefined);
});

test('root mean square accumulates squares and rounds live decimal digits', () => {
    const source = `DIM samples(1)
samples()=1,2
PRINT FNquadratic(samples())
END
DEF FNquadratic(a())=MOD(a())/SQR(DIM(a(),1)+1)`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'root-mean-square');
    assert.equal(render(compiled.program), '1.58113883\r\n');
    assert.equal(render(compiled.program.replace('B=1↵A=A+B', 'B=3↵A=A+B')), '1.87082869\r\n');
    assert.equal(render(compile(source.replace('1,2', '3,3')).program), '3\r\n');
    assert.equal(compile(source.replace('/SQR', '*SQR')), undefined);
});

test('bounded string insertion sort selects occupied initials in the font', () => {
    const source = `10 DIM names$(3)
20 FOR i%=1 TO 3
30 READ names$(i%)
40 NEXT
50 DIM sorted$(3)
60 FOR o%=1 TO 3
70 FOR p%=o% TO 1 STEP -1
80 IF sorted$(p%-1)>names$(o%) THEN sorted$(p%)=sorted$(p%-1) ELSE GOTO 100
90 NEXT
100 sorted$(p%)=names$(o%)
110 NEXT
120 FOR i%=1 TO 3
130 PRINT sorted$(i%)
140 NEXT
150 END
160 DATA Dog, Cat, Ape`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'string-sort');
    assert.equal(render(compiled.program), 'Ape\r\nCat\r\nDog\r\n');
    const firstValue = target.decisionEqualityBase + target.decisionEqualitySize;
    const updated = compiled.program.replace(String.fromCodePoint(firstValue + 3), String.fromCodePoint(firstValue));
    assert.equal(render(updated), 'Dog\r\nCat\r\nDog\r\n');
    assert.equal(compile(source.replace('Cat', 'Doe')), undefined);
    assert.equal(compile(source.replace('GOTO 100', 'GOTO 110')), undefined);
});

test('multisplit preserves delimiter order, skips consumed bytes and compares suffixes in the font', () => {
    const source = `DIM separators$(1)
separators$()="--","-"
PRINT FNsplit("a-b--c-",separators$(),TRUE)
END
DEF FNsplit(text$,delims$(),details%)
LOCAL hit%,i%,chosen%,first%,cursor%,out$
cursor%=1
REPEAT
first%=LEN(text$)
FOR i%=0 TO DIM(delims$(),1)
hit%=INSTR(text$,delims$(i%),cursor%)
IF hit% IF hit%<first% first%=hit% : chosen%=i%
NEXT
IF first%<LEN(text$) THEN
out$+=""""+MID$(text$,cursor%,first%-cursor%)+""""
IF details% out$+=" ("+delims$(chosen%)+") " ELSE out$+=", "
cursor%=first%+LEN(delims$(chosen%))
ENDIF
UNTIL first%=LEN(text$)
=out$+""""+MID$(text$,cursor%)+""""`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'split-rows');
    assert.equal(render(compiled.program), '"a" (-) "b" (--) "c-"\r\n');
    assert.equal(render(compiled.program.replace('IF 98=45 THEN', 'IF 45=45 THEN')),
        '"a" (--) "" (--) "c-"\r\n');
    assert.equal(render(compile(source.replace('"--","-"', '"-","--"')).program),
        '"a" (-) "b" (-) "" (-) "c-"\r\n');
    assert.equal(compile(source.replace('hit%<first%', 'hit%<=first%')), undefined);
});

test('packed tree traversal sorts labels and preserves insertion order for equal keys', () => {
    const source = `DIM keys$(4), weights%(4), low%(4), high%(4)
free%=1
base%=0
FOR i%=1 TO 4
READ label$, weight%
PROCinsert(label$,weight%)
NEXT
PROCwalk(base%)
END
DATA amber,7, Alpine,2, amber,8, elm,3
DEF PROCinsert(k$,v%)
keys$(free%)=k$
weights%(free%)=v%
low%(free%)=0
high%(free%)=0
IF base%=0 THEN base%=1:free%=2:ENDPROC
position%=base%
found%=FALSE
REPEAT
IF k$<keys$(position%) THEN
IF low%(position%)<>0 THEN position%=low%(position%) ELSE low%(position%)=free%:found%=TRUE
ELSE
IF high%(position%)<>0 THEN position%=high%(position%) ELSE high%(position%)=free%:found%=TRUE
ENDIF
UNTIL found%
free%+=1
ENDPROC
DEF PROCwalk(node%)
IF low%(node%)<>0 THEN PROCwalk(low%(node%))
PRINT keys$(node%);TAB(12);weights%(node%)
IF high%(node%)<>0 THEN PROCwalk(high%(node%))
ENDPROC`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'tree-rows');
    assert.equal(render(compiled.program), 'Alpine      2\r\namber       7\r\namber       8\r\nelm         3\r\n');
    assert.equal(compile(source.replace('amber,8', 'ambergris,8')), undefined);
    assert.equal(compile(source.replace('IF k$<', 'IF k$>')), undefined);
});

test('moving-average windows keep independent live totals and format each result', () => {
    const source = `limit=5
FOR n=1 TO 3
PRINT "N";n TAB(4)" A";FNmean(n,2) TAB(18)" B";FNmean(n,3)
NEXT
FOR n=3 TO 1 STEP -1
PRINT "N";n TAB(4)" A";FNmean(n,2) TAB(18)" B";FNmean(n,3)
NEXT
END
DEF FNmean(value, p%)
PRIVATE cells(), sums(), cursor%(), filled%()
DIM cells(limit,limit), sums(limit)
DIM cursor%(limit), filled%(limit)
sums(p%)+=value-cells(p%,cursor%(p%))
cells(p%,cursor%(p%))=value
cursor%(p%)=(cursor%(p%)+1) MOD p%
IF filled%(p%)<p% THEN filled%(p%)+=1
=sums(p%)/filled%(p%)`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'moving-average');
    const expected = [
        [1, '1', '1'], [2, '1.5', '1.5'], [3, '2.5', '2'],
        [3, '3', '2.66666667'], [2, '2.5', '2.66666667'], [1, '1.5', '2'],
    ].map(([value, a, b]) => ('N' + value + '   A' + a).padEnd(18) + ' B' + b + '\r\n').join('');
    assert.equal(render(compiled.program), expected);
    assert.equal(compile(source.replace('MOD p%', 'MOD limit')), undefined);
});

test('packed Fibonacci computes each term and stops at the source bound', () => {
    const source = `A%=0
B%=1
WHILE A%<1000
  PRINT ;A%
  T%=A%
  A%=B%
  B%=B%+T%
ENDWHILE`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'additive-recurrence');
    assert.equal(render(compiled.program),
        [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987].join('\r\n') + '\r\n');
    assert.equal(render(compile(source.replace('<1000', '<10')).program), '0\r\n1\r\n1\r\n2\r\n3\r\n5\r\n8\r\n');
    const [seed, ...padding] = Array.from(compiled.program);
    assert.equal(render(String.fromCodePoint(seed.codePointAt(0) + 1) + padding.join('')),
        [0, 2, 2, 4, 6, 10, 16, 26, 42, 68, 110, 178, 288, 466, 754].join('\r\n') + '\r\n');
    assert.equal(compile(source.replace('B%+T%', 'B%-T%')), undefined);
});

test('packed small arrays compare and swap live cells', () => {
    const source = `DIM A%(4)
A%()=5,3,9,1,7
FOR I%=1 TO 4
  FOR J%=0 TO 4-I%
    IF A%(J%)>A%(J%+1) THEN SWAP A%(J%),A%(J%+1)
  NEXT J%
NEXT I%
FOR K%=0 TO 4
  PRINT ;A%(K%)
NEXT K%`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'small-sort');
    assert.equal(render(compiled.program), '1\r\n3\r\n5\r\n7\r\n9\r\n');
    assert.equal(render(compile(source.replace('5,3,9,1,7', '15,0,15,0,8')).program), '0\r\n0\r\n8\r\n15\r\n15\r\n');
    const glyphs = Array.from(compiled.program);
    glyphs[0] = String.fromCodePoint(glyphs[0].codePointAt(0) - 5);
    assert.equal(render(glyphs.join('')), '0\r\n1\r\n3\r\n7\r\n9\r\n');
    assert.equal(compile(source.replace('>A%(J%+1)', '<A%(J%+1)')), undefined);
});

test('packed divisibility branches select the first matching PRINT row during layout', () => {
    const source = `FOR I%=1 TO 15
IF I% MOD 15=0 THEN
  PRINT "FizzBuzz"
ELSE
  IF I% MOD 3=0 THEN
    PRINT "Fizz"
  ELSE
    IF I% MOD 5=0 THEN PRINT "Buzz" ELSE PRINT ;I%
  ENDIF
ENDIF
NEXT I%`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'decision-rows');
    assert.equal(compiled.program.codePointAt(0), target.pairedDivisionBase + 1);
    assert.equal([...compiled.program].length, 106);
    const mixed = compile(source.replaceAll('Fizz', 'Zz!').replaceAll('Buzz', 'aAz9'));
    assert.equal(render(mixed.program), render(compiled.program).replaceAll('Fizz', 'Zz!').replaceAll('Buzz', 'aAz9'));
    const text = target.pairedDivisionBase + target.decisionSize;
    const legacy = String.fromCodePoint(target.pairedDivisionBase + 15, text + 33, text + 95, text + 34,
        text + 96, target.packedPrintBase + 96);
    assert.equal(render(legacy), 'AB\r\n');
    assert.equal(render(compiled.program),
        '1\r\n2\r\nFizz\r\n4\r\nBuzz\r\nFizz\r\n7\r\n8\r\nFizz\r\nBuzz\r\n11\r\nFizz\r\n13\r\n14\r\nFizzBuzz\r\n');
    const custom = compile(source.replace('"FizzBuzz"', '"Both"'));
    assert.equal(custom.program.codePointAt(0), target.decisionBase + 128 + 14 * target.decisionSize + 1);
    assert.match(render(custom.program), /Both\r\n$/);
    const glyphs = Array.from(compiled.program);
    glyphs[0] = String.fromCodePoint(glyphs[0].codePointAt(0) + 14);
    assert.match(render(glyphs.join('')), /^FizzBuzz\r\n2\r\n/);
    assert.equal(compile(source.replace('MOD 5=0', 'MOD 5=1')), undefined);
});

test('packed trial division leaves candidate filtering to layout', () => {
    const source = `FOR N%=2 TO 20
P%=1
IF N%>2 THEN
  FOR D%=2 TO N%-1
    IF N% MOD D%=0 THEN P%=0
  NEXT D%
ENDIF
IF P% THEN PRINT ;N%
NEXT N%`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'decision-rows');
    assert.equal(render(compiled.program), '2\r\n3\r\n5\r\n7\r\n11\r\n13\r\n17\r\n19\r\n');
    assert.match(render(compile(source.replace('TO 20', 'TO 31')).program), /23\r\n29\r\n31\r\n$/);
    assert.equal(compile(source.replace('P%=0', 'P%=1')), undefined);
});

test('packed Collatz programs follow the recurrence for every supported seed', () => {
    const source = `value%=27
steps%=0
WHILE value%<>1
  IF value% MOD 2=0 THEN value%=value% DIV 2 ELSE value%=3*value%+1
  steps%+=1
ENDWHILE
PRINT ;steps%`;
    const first = compile(source);
    assert.equal(first.mode, 'collatz');
    const base = first.program.codePointAt(0) - 27;
    for (let seed = 1; seed <= 128; seed++) {
        let value = seed, count = 0;
        while (value !== 1) {
            value = value % 2 ? 3 * value + 1 : value / 2;
            count++;
        }
        assert.ok(count <= 192);
        assert.equal(render(String.fromCodePoint(base + seed)), count + '\r\n', 'seed ' + seed);
    }
    assert.equal(compile(source.replace('=27', '=97')).program, String.fromCodePoint(base + 97));
    assert.equal(compile(source.replace('3*value%', '5*value%')), undefined);
    assert.equal(compile(source.replace('=27', '=129')), undefined);
});

test('packed PRINT rows multiply live operands and keep the original layout', () => {
    const source = 'FOR I=1 TO 5:PRINT ;I;" ";I*I:NEXT I';
    const compiled = compile(source);
    assert.equal(compiled.mode, 'product-rows');
    assert.equal(render(compiled.program), '1 1\r\n2 4\r\n3 9\r\n4 16\r\n5 25\r\n');
    assert.equal(render(compile(source.replace('I*I', 'I*15')).program),
        '1 15\r\n2 30\r\n3 45\r\n4 60\r\n5 75\r\n');
    const stream = Array.from(compiled.program);
    stream[0] = String.fromCodePoint(stream[0].codePointAt(0) + 1);
    assert.match(render(stream.join('')), /^1 2\r\n/);
    assert.match(render(compile(source.replace('" "', '" = "')).program), /^1 = 1\r\n/);
    assert.equal(compile(source.replace('TO 5', 'TO 16')), undefined);
    assert.equal(compile(source.replace('PRINT ;', 'PRINT ')), undefined);
});

test('packed dictionary iteration preserves order and measures each field during layout', () => {
    const source = `PROCappend(data$, "apple", "a")
PROCappend(data$, "pear", "longer")
p%=1
REPEAT
  p%=FNnextrow(data$, p%, left$, right$)
  PRINT left$, right$
UNTIL p%=0
END
DEF PROCappend(RETURN text$, value$, key$)
IF text$="" THEN text$=CHR$(0)
text$+=key$+CHR$(1)+value$+CHR$(0)
ENDPROC
DEF FNnextrow(text$, p%, RETURN left$, RETURN right$)
LOCAL j%, k%
j%=INSTR(text$, CHR$(1), p%)
k%=INSTR(text$, CHR$(0), j%)
left$=MID$(text$, p%+1, j%-p%-1)
right$=MID$(text$, j%+1, k%-j%-1)
IF k%>=LEN(text$) THEN k%=0
=k%`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'dictionary-rows');
    assert.equal(render(compiled.program), 'a         apple\r\nlonger    pear\r\n');
    const glyphs = Array.from(compiled.program);
    glyphs.splice(2, 0, glyphs[1]);
    assert.match(render(glyphs.join('')), /^aa {8}apple\r\n/);
    assert.equal(compile(source.replace('PRINT left$, right$', 'PRINT right$, left$')), undefined);
});

test('bounded recursive factorial multiplies live results in the font', () => {
    const source = `PRINT ;FNproduct(0)
PRINT ;FNproduct(6)
PRINT ;FNproduct(10)
END
DEF FNproduct(n%)
IF n% <= 1 THEN = 1 ELSE = n% * FNproduct(n%-1)`;
    const compiled = compile(source);
    assert.equal(compiled.mode, 'recursive-factorial');
    assert.equal(render(compiled.program), '1\r\n720\r\n3628800\r\n');
    assert.equal(compile(source.replace('(10)', '(11)')), undefined);
    assert.equal(compile(source.replace('n%-1', 'n%-2')), undefined);
});

test('packed WIDE instructions preserve signed literals, indexed data, and output', () => {
    const instructions = ['B=15', 'A=-42', 'M(B)=A', 'A=0', 'A=M(B)',
        'IF A<0 THEN', 'PRINT "negative: ";', 'ELSE', 'PRINT "positive: ";', 'ENDIF', 'PRINT ;A'];
    assert.equal(render(packWide(instructions)), 'negative: -42\r\n');
    assert.equal(render(packWide(instructions)), render('WIDE:' + instructions.join('↵')));
    assert.throws(() => packWide(['A=10000000']), /Cannot encode/);
});

test('packed programs saved with font version 1.400 still run', () => {
    // The exported stream for A=7 followed by PRINT ;A.
    const saved = String.fromCodePoint(0xf2200, 0xf576c, 0xf5638, 0xf2202, 0xf57f0, 0xf2201);
    assert.equal(render(saved), '7\r\n');
});

function subsequences(values = ['a', 'bee', 'c', 'd']) {
    return `DIM labels$(${values.length - 1})
labels$()=${values.map(v => '"' + v + '"').join(',')}
PRINT "Selections"
PROCchoose(labels$())
END
DEF PROCchoose(items$())
LOCAL i%, j%, gap%, last%, bits%, start%, skip%, prefix$, line$
last%=DIM(items$(),1)
FOR start%=0 TO last%-2
  FOR gap%=start%+1 TO last%-1
    prefix$="<"
    FOR i%=start% TO gap%-1
      prefix$+=items$(i%)+"| "
    NEXT
    FOR skip%=1 TO last%-gap%
      bits%=last%+1-gap%-skip%
      FOR i%=1 TO 2^bits%-1 STEP 2
        line$=prefix$
        FOR j%=0 TO bits%-1
          IF i% AND 2^j% line$+=items$(gap%+skip%+j%)+"| "
        NEXT
        PRINT LEFT$(LEFT$(line$))+">"
      NEXT
    NEXT
  NEXT
NEXT
ENDPROC
`;
}

function ranges(values) {
    return `input$="${values}"
PRINT FNcondense(input$)
END
DEF FNcondense(text$)
LOCAL head%, at%, size%, item%, output$
head%=VAL(text$)
REPEAT
  at%=INSTR(text$,",",at%+1)
  item%=VAL(MID$(text$,at%+1))
  IF item%=head%+size%+1 THEN
    size%+=1
  ELSE
    CASE size% OF
      WHEN 0: output$+=STR$(head%)+","
      WHEN 1: output$+=STR$(head%)+","+STR$(head%+size%)+","
      OTHERWISE: output$+=STR$(head%)+"-"+STR$(head%+size%)+","
    ENDCASE
    size%=0
    head%=item%
  ENDIF
UNTIL at%=0
=LEFT$(output$)
`;
}

test('font mask bits choose the optional subsequence elements', () => {
    const result = compile(subsequences());
    assert.equal(result?.mode, 'sets');
    assert.equal(render(result.program), 'Selections\r\n<a| c>\r\n<a| c| d>\r\n<a| d>\r\n<a| bee| d>\r\n<bee| d>\r\n');
    const before = String.fromCodePoint(0xf0301, 0xf026d);
    const after = String.fromCodePoint(0xf0303, 0xf026d);
    assert.equal(render(result.program.replace(before, after)).split('\r\n')[1], '<a| c| d>');
});

test('font detects adjacency and formats short and long signed ranges', () => {
    const result = compile(ranges('-2,-1,0,2,4,5'));
    assert.equal(result?.wide, true);
    assert.equal(render(result.program), '-2-0,2,4,5\r\n');
    const short = compile(ranges('0,1,2'));
    const replacement = short.program.replace('B=0↵C=1↵C=C-B', 'B=0↵C=3↵C=C-B');
    assert.notEqual(replacement, short.program);
    assert.equal(render(replacement), '0,1,2\r\n');
});

test('unmatched sequence operations decline structural lowering', () => {
    assert.equal(compile(subsequences().replace('STEP 2', 'STEP 1')), undefined);
    assert.equal(compile(ranges('1,2,3').replace('size%+=1', 'size%+=2')), undefined);
});

test('zig-zag cells are calculated during layout and use the source field width', () => {
    const source = `N%=3
DIM grid%(N%-1,N%-1)
Y%=1
X%=1
FOR id%=0 TO N%^2-1
  grid%(Y%-1,X%-1)=id%
  IF ((Y%+X%) AND 1)=0 THEN
    IF X%<N% THEN X%+=1 ELSE Y%+=2
    IF Y%>1 THEN Y%-=1
  ELSE
    IF Y%<N% THEN Y%+=1 ELSE X%+=2
    IF X%>1 THEN X%-=1
  ENDIF
NEXT
@%=&903
FOR r%=0 TO N%-1
  FOR c%=0 TO N%-1
    PRINT grid%(r%,c%);
  NEXT
  PRINT
NEXT`;
    const {program} = compile(source);
    assert.equal(render(program), '  0  1  5\r\n  2  4  6\r\n  3  7  8\r\n');
    assert.equal(render(program.replace('A=0*1+0', 'A=0*1+9')).slice(0, 3), '  9');
    assert.equal(compile(source.replace('X%+=2', 'X%+=1')), undefined);
    assert.equal(compile(source.replace('grid%(r%,c%)', 'grid%(c%,r%)')), undefined);
});

test('duration division and separators depend on live decimal registers', () => {
    const source = `PRINT FNunits(133)
PRINT FNunits(60)
PRINT FNunits(0)
END
DEF FNunits(t%)
LOCAL mask%(), names$(), i%, q%, result$
DIM mask%(2)
DIM names$(2)
mask%()=60,5,1
names$()="min","ticks","sec"
result$=""
FOR i%=0 TO 2
  IF t%>=mask%(i%) THEN
    q%=t% DIV mask%(i%)
    t%=t% MOD mask%(i%)
    result$+=STR$(q%)+" "+names$(i%)
    IF i%<2 AND t%>0 THEN result$+=" / "
  ENDIF
NEXT
=result$`;
    const {program} = compile(source);
    assert.equal(render(program), '2 min / 2 ticks / 3 sec\r\n1 min\r\n\r\n');
    assert.equal(render(program.replace('A=133', 'A=134')), '2 min / 2 ticks / 4 sec\r\n1 min\r\n\r\n');
    assert.equal(compile(source.replace('t% MOD', 't% DIV')), undefined);
    assert.equal(compile(source.replace('60,5,1', '60,1,5')), undefined);
});

test('concatenation compares repeated decimal digits and swaps original values', () => {
    const source = `DIM entries%(4)
entries%()=12,121,9,0
PRINT FNjoin(4)
END
DEF FNjoin(size%)
LOCAL step%,done%,first$,second$,joined$
REPEAT
  done%=TRUE
  FOR step%=0 TO size%-2
    first$=STR$(entries%(step%))
    second$=STR$(entries%(step%+1))
    IF first$+second$<second$+first$ THEN SWAP entries%(step%),entries%(step%+1):done%=FALSE
  NEXT
UNTIL done%
FOR step%=0 TO size%-1
  joined$+=STR$(entries%(step%))
NEXT
=joined$`;
    const {program} = compile(source);
    assert.equal(render(program), '9121210\r\n');
    assert.equal(render(program.replace('A=999999', 'A=1')), '1212190\r\n');
    assert.equal(render(compile(source.replace('12,121,9,0', '12,121,122,1')).program), '122121211\r\n');
    assert.equal(compile(source.replace('12,121,9,0', '12,121,1000,0')), undefined);
    assert.equal(compile(source.replace('second$+first$', 'first$+second$')), undefined);
});

test('the decimal machine accumulates weighted check digits including zero', () => {
    const source = `PRINT FNdigit("A1")
PRINT FNdigit("00")
END
DEF FNdigit(id$)
LOCAL digit%,pos%,sum%,coeff%()
DIM coeff%(2)
coeff%()=0,3,7
FOR pos%=1 TO 2
  digit%=ASC(MID$(id$,pos%))-48
  sum%+=(digit%+7*(digit%>9))*coeff%(pos%)
NEXT
=id$+CHR$(48+(10-sum% MOD 10) MOD 10)`;
    const {program} = compile(source);
    assert.equal(render(program), 'A13\r\n000\r\n');
    assert.equal(render(program.replace('B=10↵C=B', 'B=11↵C=B')), 'A10\r\n000\r\n');
    assert.equal(compile(source.replace('"A1"', '"a1"')), undefined);
    assert.equal(compile(source.replace('digit%>9', 'digit%>=9')), undefined);
});

test('edit distance retains a live row of minimum costs', () => {
    const source = `PRINT "Distance ";:PRINT ;FNdistance("cab","ab")
PRINT "Distance ";:PRINT ;FNdistance("band","bags")
END
DEF FNdistance(a$,b$)
LOCAL x%,y%,m%,cost%()
DIM cost%(LEN(a$),LEN(b$))
FOR x%=0 TO DIM(cost%(),1)
  cost%(x%,0)=x%
NEXT
FOR y%=0 TO DIM(cost%(),2)
  cost%(0,y%)=y%
NEXT
FOR y%=1 TO DIM(cost%(),2)
  FOR x%=1 TO DIM(cost%(),1)
    IF MID$(a$,x%,1)=MID$(b$,y%,1) THEN
      cost%(x%,y%)=cost%(x%-1,y%-1)
    ELSE
      m%=cost%(x%-1,y%-1)
      IF cost%(x%,y%-1)<m% THEN m%=cost%(x%,y%-1)
      IF cost%(x%-1,y%)<m% THEN m%=cost%(x%-1,y%)
      cost%(x%,y%)=m%+1
    ENDIF
  NEXT
NEXT
=cost%(x%-1,y%-1)`;
    const result = compile(source);
    assert.equal(result?.mode, 'edit-distance');
    assert.equal(render(result.program), 'Distance 1\r\nDistance 2\r\n');
    assert.equal(compile(source.replace('m%+1', 'm%+2')), undefined);
});

test('mode selection counts equal values in the font and preserves tied modes', () => {
    const source = `DIM data%(4)
data%()=4,1,7,4,1
DIM answer%(5)
PRINT "Modes ";
FOR i%=1 TO FNchoose(data%(),answer%())
  PRINT ;answer%(i%) " ";
NEXT
PRINT
END
DEF FNchoose(a%(),b%())
LOCAL i%,j%,n%,h%(),maximum%
n%=DIM(a%(),1)
IF n%=0 THEN b%(1)=a%(0) : =1
DIM h%(n%)
FOR i%=0 TO n%-1
  FOR j%=i%+1 TO n%
    IF a%(i%)=a%(j%) THEN h%(i%)+=1
  NEXT
  IF h%(i%)>maximum% THEN maximum%=h%(i%)
NEXT
j%=0
FOR i%=0 TO n%
  IF h%(i%)=maximum% THEN j%+=1 : b%(j%)=a%(i%)
NEXT
=j%`;
    const result = compile(source);
    assert.equal(result?.mode, 'modes');
    assert.equal(render(result.program), 'Modes 4 1 \r\n');
    assert.equal(render(compile(source.replace('4,1,7,4,1', '4,1,7,7,7')).program), 'Modes 7 \r\n');
    assert.equal(compile(source.replace('h%(i%)+=1','h%(i%)+=2')), undefined);
});

test('maximum contiguous sum keeps the earliest tied interval and handles an empty answer', () => {
    const source = `DIM data%(4)
data%()=0,3,-3,3,-1
PRINT FNlist(data%()) " => " FNbest(data%())
END
DEF FNlist(v%())
LOCAL i%,s$
s$="["
FOR i%=0 TO DIM(v%(),1)
  s$+=STR$(v%(i%))+", "
NEXT
=LEFT$(LEFT$(s$))+"]"
DEF FNbest(v%())
LOCAL lo%,hi%,i%,j%,m%,sum%,s$
lo%=1
FOR i%=0 TO DIM(v%(),1)
  sum%=0
  FOR j%=i% TO DIM(v%(),1)
    sum%+=v%(j%)
    IF sum%>m% THEN
      m%=sum%
      lo%=i%
      hi%=j%
    ENDIF
  NEXT
NEXT
IF lo%>hi% THEN ="[]"
s$="["
FOR i%=lo% TO hi%
  s$+=STR$(v%(i%))+", "
NEXT
=LEFT$(LEFT$(s$))+"]"`;
    const result = compile(source);
    assert.equal(result?.mode, 'maximum-subarray');
    assert.equal(render(result.program), '[0, 3, -3, 3, -1] => [0, 3]\r\n');
    assert.equal(render(compile(source.replace('0,3,-3,3,-1', '-1,-2,0,-1,-1')).program),
        '[-1, -2, 0, -1, -1] => []\r\n');
    assert.equal(compile(source.replace('IF sum%>m%', 'IF sum%>=m%')), undefined);
});

test('Hofstadter Q selects live indices and adds return counts across page boundaries', async () => {
    const {readFileSync} = await import('node:fs');
    const {compileGrid} = await import('./runner.mjs');
    const source = readFileSync(new URL('./examples/q.bas', import.meta.url), 'utf8');
    const {program, mode} = compileGrid(source);
    assert.equal(mode, 'hofstadter');
    const base = target.hofstadterBase;
    const tokens = [...program].map(c => c.codePointAt(0));
    const slots = tokens.flatMap((v, i) => v >= base && v < base + 32 ? [i] : []);
    assert.equal(slots.length, 15);
    const q = [0, 1, 1], drops = [0, 0, 0];
    for (let k = 3; k <= target.hofstadterLimit; k++) {
        q[k] = q[k-q[k-1]] + q[k-q[k-2]];
        drops[k] = drops[k-1] + Number(q[k] < q[k-1]);
    }
    for (const k of [1, 2, 3, 10, 31, 32, 33, 6090, 6091, 12345, 65432, 99999, 100000]) {
        for (const [j, pos] of slots.slice(-2).entries()) {
            tokens[pos] = base + (k-1) % 32;
            tokens[pos+1] = base + 32 + Math.floor((k-1)/32) + j * 3125;
        }
        assert.ok(render(String.fromCodePoint(...tokens)).endsWith(
            'Last sample: ' + q[k] + '\r\nDownward steps: ' + drops[k] + ' so far\r\n'));
    }
    // Early returns leave the previous caller's counter unchanged.
    assert.ok(render(compileGrid(source.replace('12345', '2')).program).endsWith(
        'Last sample: 1\r\nDownward steps: ' + drops[512] + ' so far\r\n'));
    for (const [part, other] of [['12345', '100001'], ['512', '0'], ['k%-2', 'k%-3'],
        ['total%+=1', 'total%+=2'], ['RETURN total%', 'total%'], ['memo%(2)=1', 'memo%(2)=2'],
        ['<memo%', '>memo%'], ['25 TO 36', '25 TO 41']]) {
        assert.ok(source.includes(part));
        assert.throws(() => compileGrid(source.replace(part, other)), part);
    }
});

test('word pairs carry across nibbles, wrap at 32 bits and rotate in both directions', async () => {
    const {readFileSync} = await import('node:fs');
    const {compileGrid} = await import('./runner.mjs');
    const source = readFileSync(new URL('./examples/mix.bas', import.meta.url), 'utf8');
    const {program, mode} = compileGrid(source);
    assert.equal(mode, 'word32');
    const base = target.word32Base;
    const tokens = [...program].map(c => c.codePointAt(0));
    const hex = v => (v >>> 0).toString(16).toUpperCase().padStart(10);
    for (const [x, y, z] of [[0, 0, 0], [0xffffffff, 1, 0], [0x7fffffff, 1, 0x80000000],
        [0x13579bdf, 0xfedcba98, 0x2468ace0]]) {
        for (let j = 0; j < 8; j++) {
            const shift = 28 - 4*j;
            tokens[j*18] = base + 128 + 16*j + (x >>> shift & 15);
            tokens[j*18+1] = base + 16 + (y >>> shift & 15);
            for (let k = 0; k < 16; k++) tokens[j*18+2+k] = base + 256 + 16*j + k;
            tokens[148+4*j] = base + 48 + (z >>> shift & 15);
        }
        for (let r = 1; r < 32; r++) {
            for (let j = 0; j < 8; j++) {
                const pos = 145 + 4*j, from = j + (r >> 2);
                tokens[pos] = base + 64 + from % 8;
                tokens[pos+1] = base + 64 + (from+1) % 8;
                tokens[pos+2] = base + 72 + r % 4;
            }
            const sum = x + y, output = (sum << r | sum >>> (32-r)) ^ z;
            assert.equal(render(String.fromCodePoint(...tokens)), hex(output) + hex(x) + '\r\n');
        }
    }
    for (const [part, other] of [['0,1,2,3', '16,1,2,3'], ['>>> 27', '>>> 26'],
        ['MOD 16', 'MOD 15'], ['DIV 16', 'DIV 8'], ['AND 255', 'AND 127'],
        ['pos%*2+1', 'pos%*2+2'], ['number-=2^32', 'number-=2^31'], ['EOR', 'OR'],
        ['data%(1)=data%(0)', 'data%(1)=word%'], ['PRINT ~', 'PRINT ']]) {
        assert.ok(source.includes(part));
        assert.throws(() => compileGrid(source.replace(part, other)), part);
    }
});
