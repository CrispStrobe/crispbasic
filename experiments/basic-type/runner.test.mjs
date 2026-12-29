// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {compileGrid, createExecution, createRunner} from './runner.mjs';

const root = join(import.meta.dirname, '../..');
const font = readFileSync(join(root, '.build/basic-type/CrispBASICFont.ttf'));
const run = createRunner(font);
const vdu = createRunner(font, {vdu: true});

test('precomputed output packs held PRINT fragments and preserves fields and row breaks', () => {
    const source = 'PRINT "start";:PRINT 7:PRINT:FOR I=1 TO 12:FOR J=1 TO 22:PRINT ;J;:NEXT:PRINT:NEXT';
    const layout = createRunner(font, {specialize: true, emitGrid: true})(source);
    assert.equal(layout.split('↵').length, 14);
    assert.equal(createRunner(font, {specialize: true})(source),
        'start         7\n\n' + '12345678910111213141516171819202122\n'.repeat(12));
});

const fixtures = {
    mix: "  4FBB3EE3  1234FFFF\n",
    q: 'Q from 25 to 36: 14 14 16 16 16 16 20 17 17 20 21 19 \nMiddle sample: 256\n' +
        'Last sample: 6377\nDownward steps: 6081 so far\n',
    chart: '',
    plot: '',
    orbits: '',
    ramps: '',
    dispatch: 'Studio: Check lights!\nStage: Sound ready?\nLobby: Open doors\nBooth: Start recording!\n',
    coins: '       242 combinations\n',
    palette: (' '.repeat(96) + '\n').repeat(4),
    lu: 'Lower\n1.00000, 0.00000\n0.50000, 1.00000\n\nUpper\n4.00000, 8.00000\n0.00000, -1.00000\n\n' +
        'Permutation\n0.00000, 1.00000\n1.00000, 0.00000\n\n',
    quadratic: 'Smaller root = 0.667\n',
    cholesky: '         2         0         0\n         1         3         0\n         3         2         4\n',
    distance: 'London to New York = 5570.22218 km\n',
    calculator: '         11\n         16\n   0.666667\n    3.00012\n',
    solve: '         1         0         3\n        -0         1         4\n',
    gcd: 'GCD = 21\n',
    vectors: 'Length of a = 5\nLength of b = 3.74165739\nDot product = -10\n',
    colours: '  CrispBASIC Font  \n'.repeat(16),
    sequence: '    1    2    4    7   13   24   44   81  149  274\n',
    sets: 'Warm: red/gold\nCool: green/blue\nTogether: red/green/blue/gold\nNo overlap\n',
    change: '27: TTF..\n14: T....\n',
    switches: 'Lamp 2\nLamp 3\nLamp 4\nLamp 8\nLamp 9\nLamp 10\n',
    sort: [-7, -7, 0, 4, 28, 105].map(n => String(n).padStart(10)).join('') + '\n',
    weights: '15\n',
    countdown: '5 4 3 2 1 GO\n2 4 6 8 10 DONE\n',
    letters: 'ABCDEF:6\n',
    alphabet: 'CrispBASIC\nABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n',
    basket: 'Basket: 57\n',
    labels: 'UK / London\nJapan / Tokyo\n',
    stock: 'New stock\n         6         9        14\nTotal: 29\n',
    polynomial: 'Value = 45\n',
    ledger: 'Owed: -275\nOwed: -25\nPaid: 225\n',
    tables: 'Oslo: 7\nLima: 12\nTokyo: 16\nTotal: 35\n',
    balance: '-2500\n10001\n',
    diamond: '    *\n   ***\n  *****\n *******\n*********\n *******\n  *****\n   ***\n    *\n',
    triangle: '*\n**\n***\n****\n',
    branch: 'Three digits\nArea = 144\n',
    screen: '  GRID\n *   *\n  * *\n   O\n  * *\n *   *',
    total: '1 -> 1\n2 -> 3\n3 -> 6\n4 -> 10\n5 -> 15\nTotal = 15\n',
    squares: '1 x 1 = 1\n2 x 2 = 4\n3 x 3 = 9\n4 x 4 = 16\n5 x 5 = 25\n6 x 6 = 36\n7 x 7 = 49\n8 x 8 = 64\n',
    fibonacci: '0\n1\n1\n2\n3\n5\n8\n',
    fibonacci_limit: '0\n1\n1\n2\n3\n5\n8\n13\n21\n34\n55\n89\n144\n233\n377\n610\n987\n',
    factorial: '3628800\n',
    fizzbuzz: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz\n',
    primes: '2\n3\n5\n7\n11\n13\n17\n19\n',
    sort_small: '1\n3\n5\n7\n9\n'
};

for (const [file, expected] of Object.entries(fixtures)) {
    const path = join(import.meta.dirname, 'examples', file + '.bas');
    test(file + ' from disk', () => {
        assert.equal(run(readFileSync(path, 'utf8')), expected);
        assert.equal(execFileSync(process.execPath, ['run.mjs', path], {cwd: import.meta.dirname, encoding: 'utf8'}), expected);
    });
    test(file + ' matches native', {skip: !process.env.CRISP_FONT_NATIVE}, () => {
        const native = execFileSync(process.execPath, ['bin/crispbasic.mjs', path], {cwd: root});
        assert.deepEqual(Buffer.from(vdu(readFileSync(path, 'utf8'))), native);
        if (file === 'screen')
            assert.deepEqual(execFileSync(process.execPath, ['run.mjs', '--vdu', path], {cwd: import.meta.dirname}), native);
    });
}

test('CrispBASIC front end preserves expressions and line numbers', () => {
    const input = '10 REM numbered\r\n20 value%=3\r\n30 PRINT ;(value%+4)*6\r\n';
    const {program, lines} = compileGrid(input);
    assert.deepEqual(lines, [2, 3, 3]);
    assert.match(program, /A\+4↵PRINT Y\*6$/);
    assert.equal(run(input), '42\n');
    assert.equal(run('PRINT "NEXT: END";:PRINT "!"'), 'NEXT: END!\n');
    assert.equal(run('PRINT "abc";"":PRINT ;42;"":PRINT "";:PRINT "ok"'), 'abc\n42\nok\n');
    assert.equal(run('PRINT ;(1+2)*(3+4)'), '21\n');
});

test('unsupported constructs and mistakes fail with location', () => {
    assert.throws(() => run('FOR I=1 TO 5\nNEXT J', 'input.bas'), /input.bas:2:.*NEXT must match/);
    assert.throws(() => createRunner(font, {batchLimit: 1})('A=2\nWHILE A\nENDWHILE'), /exceeded 64/);
    assert.throws(() => run('FOR I=1 TO 2\nFOR I=1 TO 2\nNEXT I\nNEXT I'), /different counter/);
    assert.throws(() => run('PRINT ;256'), /0–255/);
    assert.throws(() => run('PRINT ;missing%'), /before using/);
    assert.throws(() => run('PRINT "ok"\nPRINT ;255+1'), /main.bas:2: arithmetic/);
    assert.throws(() => run('PRINT ;3-4'), /arithmetic/);
});

test('machine state distinguishes errors from literal output', () => {
    assert.equal(run('PRINT "ERR":PRINT "LIMIT"'), 'ERR\nLIMIT\n');
    assert.equal(run('FOR I=1 TO 90\nA=I\nNEXT I\nPRINT ;A'), '90\n');
    assert.throws(() => run('PRINT "' + 'a'.repeat(145) + '"'), /144 × 48/);
    assert.equal(run('PRINT\n'.repeat(49)), '\n'.repeat(49));
    assert.throws(() => run('PRINT\n'.repeat(50)), /overflow/);
    assert.throws(() => run('PRINT\n'.repeat(48) + 'PRINT "x"'), /144 × 48/);
    assert.equal(run('PRINT ;8;'), '8');
    assert.equal(run('PRINT "ok":END:PRINT "later"'), 'ok\n');
    assert.equal(run('REM empty'), '');
});

test('stdin and errors use separate streams and exit codes', () => {
    const execute = input => spawnSync(process.execPath, ['run.mjs', '-'],
        {input, cwd: import.meta.dirname, encoding: 'utf8'});
    const good = execute('PRINT ;6*7\n');
    assert.equal(good.status, 0);
    assert.equal(good.stdout, '42\n');
    assert.equal(good.stderr, '');
    const bad = execute('PRINT "before"\nPRINT ;255+1');
    assert.equal(bad.status, 1);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /-:2: arithmetic/);
});

test('byte arithmetic and branches skip untaken work', () => {
    assert.equal(run('PRINT ;100+155;" ";15*15;" ";255-254'), '255 225 1\n');
    assert.throws(() => run('PRINT ;16*16'), /arithmetic/);
    assert.equal(run('IF 0 THEN PRINT ;1-2 ELSE IF 1 THEN PRINT "OK" ELSE END'), 'OK\n');
    assert.equal(run('IF 1 THEN A=100 ELSE A=2\nPRINT ;A'), '100\n');
    assert.throws(() => run('IF 0 THEN A=1\nPRINT ;A'), /before using/);
    assert.throws(() => run('IF 1 THEN\n'.repeat(5) + 'PRINT ;1\n' + 'ENDIF\n'.repeat(5)), /4 nested/);
    assert.throws(() => run('IF 0 THEN\nPRINT "skip"\nENDIF\nPRINT ;255+1'), /main.bas:4: arithmetic/);
    assert.equal(run('A=12\nIF A+1>3*4 THEN PRINT "yes"'), 'yes\n');
});

test('loop rewinds preserve IF tokens and the nearest saved limit', () => {
    assert.equal(run(`FOR I=1 TO 2
  FOR J=1 TO 2
    IF I=J THEN PRINT "Y"; ELSE PRINT "N";
  NEXT J
NEXT I`), 'YNNY');
    assert.equal(run('N=3\nFOR I=1 TO N\nN=1\nPRINT ;I;\nNEXT I'), '123');
    assert.equal(run('FOR I=1 TO 3\nIF I=2 THEN END\nPRINT ;I\nNEXT I'), '1\n');
});

test('cursor control, bounds and clearing', () => {
    assert.equal(run('PRINT "gone":CLS:PRINT "abc";:PRINT TAB(1,0);"Z";'), 'aZc');
    assert.equal(run('PRINT TAB(2,2);"X"'), '\n\n  X\n');
    assert.equal(run('PRINT TAB(47,15);"X";'), '\n'.repeat(15) + ' '.repeat(47) + 'X');
    assert.equal(run('IF 0 THEN CLS ELSE PRINT "CLS"'), 'CLS\n');
    assert.throws(() => run('PRINT TAB(48,0);"X"'), /cursor/);
    assert.throws(() => run('Y=16\nPRINT TAB(2,Y);"X"'), /:2:.*cursor/);
});

test('emit-grid produces one text run and refuses host-only display operations', () => {
    const emit = (input, flag = '--emit-font') => spawnSync(process.execPath, ['run.mjs', flag, '-'],
        {input, cwd: import.meta.dirname, encoding: 'utf8'});
    const encoded = emit('10 side%=12\n20 PRINT ;side%*side%');
    assert.equal(encoded.status, 0);
    assert.equal(encoded.stdout, 'A=12↵PRINT A*A');
    assert.equal(emit('10 side%=12\n20 PRINT ;side%*side%', '--emit-grid').stdout, encoded.stdout);
    const positioned = emit('CLS\nPRINT TAB(1,2);"X"');
    assert.equal(positioned.status, 1);
    assert.match(positioned.stderr, /need the runner/);
    assert.equal(positioned.stdout, '');
});

const beforeBoundary = 'FOR I=1 TO 31\nA=I\nNEXT I\n';

test('a single runner batch finishes at 64 steps, standalone exports run longer', () => {
    const single = createRunner(font, {batchLimit: 1});
    const exact = beforeBoundary + 'PRINT ;A';
    assert.equal(single(exact), '31\n');
    const long = exact + '\nPRINT ;I';
    assert.throws(() => single(long, 'long.bas'), /long.bas: CrispBASIC Font exceeded 64 steps/);
    assert.equal(run(long), '31\n32\n');
    const standalone = createRunner(font, {emitGrid: true});
    assert.equal(standalone(long), compileGrid(long).program);
    const exactFont = 'FOR I=1 TO 119\nA=I\nNEXT I\nPRINT ;A';
    assert.equal(standalone(exactFont), compileGrid(exactFont).program);
    const emit = spawnSync(process.execPath, ['run.mjs', '--emit-grid', '-'],
        {input: exactFont + '\nEND', cwd: import.meta.dirname, encoding: 'utf8'});
    assert.equal(emit.status, 1);
    assert.equal(emit.stdout, '');
    assert.match(emit.stderr, /standalone.*240 steps/);
});

test('queued text and a TAB split between coordinates survive a pause', () => {
    const text = beforeBoundary + 'PRINT "LIMIT ERR";A';
    assert.equal(run(text), 'LIMIT ERR31\n');
    const move = beforeBoundary + 'PRINT "ABC";TAB(2,1);"XYZ"';
    assert.deepEqual([...vdu(move)], [65, 66, 67, 31, 2, 1, 88, 89, 90, 13, 10]);
    assert.equal(run(move), 'ABC\n  XYZ\n');
    assert.equal(run(beforeBoundary + 'PRINT "old"\nCLS\nPRINT "fresh"'), 'fresh\n');
});

test('independent continuations retain loop frames and source locations', () => {
    const execute = createExecution(font);
    const loop = execute('N=90\nFOR I=1 TO N\nN=I\nNEXT I\nPRINT ;N');
    assert.deepEqual(loop.next(), {done: false, value: 64});
    assert.deepEqual(execute('PRINT ;9').next(), {done: true, value: '9\n'});
    assert.deepEqual(loop.next(), {done: false, value: 128});
    assert.deepEqual(loop.next(), {done: true, value: '90\n'});
    assert.throws(() => run(beforeBoundary + 'PRINT "old"\nPRINT ;255+1', 'late.bas'), /late.bas:5: arithmetic/);
    assert.equal(run(beforeBoundary + 'PRINT ;A\nEND\nPRINT ;1-2'), '31\n');
});

test('wide decimal math carries and borrows in both operand orders', () => {
    const source = `REM WIDE
A=-50000
B=49999
A=A+B
PRINT ;A
B=B-A
PRINT ;B
B=B-1
B=B+B
PRINT ;B
PRINT ;A`;
    assert.equal(run(source), '-1\n50000\n99998\n-1\n');
    assert.equal(run('REM WIDE\nPRINT ;2300-5000'), '-2700\n');
    assert.equal(run('REM WIDE\nA=-1\nB=2\nA=B-A\nPRINT ;A'), '3\n');
    assert.throws(() => run('REM WIDE\nA=9999999\nA=A+1'), /:3: WIDE arithmetic/);
    assert.throws(() => run('REM WIDE\nA=-9999999\nA=A-1'), /:3: WIDE arithmetic/);
    assert.throws(() => run('REM WIDE\nA=10000000'), /up to 9999999/);
    assert.equal(run('REM WIDE\nPRINT "text"'), 'text\n');
});

test('wide PC resumes across real loop back edges and keeps the counter', () => {
    const source = 'REM WIDE\nS=0\nFOR i%=1 TO 120\nS=S+i%\nNEXT i%\nPRINT ;S\nPRINT ;i%';
    const session = createExecution(font)(source);
    for (const step of [64, 128, 192]) assert.deepEqual(session.next(), {done: false, value: step});
    assert.deepEqual(session.next(), {done: true, value: '7260\n121\n'});
    assert.equal(run('REM WIDE\nFOR I=1 TO 12\nNEXT I\nPRINT ;I'), '13\n');
    assert.equal(run('REM WIDE\nA=-1234\nFOR I=1 TO 4\nA=A-1\nPRINT ;A\nNEXT I'),
        '-1235\n-1236\n-1237\n-1238\n');
});

test('wide compiler emits arithmetic instructions and the font fuses the counted loop', () => {
    const source = readFileSync(new URL('./examples/balance.bas', import.meta.url), 'utf8');
    assert.equal(createRunner(font, {emitGrid: true})(source),
        'WIDE:A=-12500↵FOR I=1 TO 10000↵A=A+1↵NEXT I↵PRINT ;A↵PRINT ;I');
    const one = createRunner(font, {batchLimit: 1});
    assert.equal(one(source), '-2500\n10001\n');
    assert.equal(one(source.replace('+1', '-1')), '-22500\n10001\n');
    assert.throws(() => one(source.replace('-12500', '9995000')), /:4: WIDE arithmetic/);
});

test('WIDE selects paths by signed comparison and resumes inside both loops', () => {
    const source = 'REM WIDE\nA=-2\nFOR I=1 TO 4\nFOR J=1 TO 4\nA=A+1\nIF A<=0 PRINT "-"; ELSE PRINT "+";\nNEXT\nNEXT\nPRINT ;A';
    assert.equal(run(source), '--++++++++++++++14\n');
    assert.equal(run('REM WIDE\nA=-7\nPRINT "END: ";A;" ";A*3;"!";\nPRINT'), 'END: -7 -21!\n');
    assert.equal(run('REM WIDE\nA=5\nIF A>3 PRINT "yes" ELSE PRINT "no"'), 'yes\n');
    assert.throws(() => run('REM WIDE\nIF 1 THEN\nIF 1 PRINT "x"\nENDIF'), /active IF/);
    assert.throws(() => run('REM WIDE\nIF 0 THEN A=8\nPRINT ;A'), /before use/);
    assert.throws(() => run('REM WIDE\nPRINT "test"\nA=9999999\nA=A+1'), /:4: WIDE arithmetic/);
});

test('literal tables, guarded lookup, reductions and zero-based products', () => {
    assert.equal(run('DIM t$(1)\nt$()="ABC","xy"\nPRINT ;DIM(t$(),1)+1;":";SUMLEN(t$())'), '2:5\n');
    assert.equal(run('DIM a(2)\na()=2,3,4\nPRINT ;MOD(a())^2'), '29\n');
    assert.equal(run('DIM a%(2)\na%()=5,8,7\nP=1\nFOR I=0 TO 2\nP*=a%(I)\nNEXT\nPRINT ;P;":";I'), '280:3\n');
    assert.equal(run('DIM x(1),y(1),z(0)\nx()=5,-2\ny()=-3,2\nz()=x().y()\nPRINT ;z(0)'), '-19\n');
    assert.throws(() => compileGrid('DIM t$(2)\nt$()="x","y"'), /one literal/);
    assert.throws(() => compileGrid('DIM a(1)\na()=1,2\nPRINT ;a(2)'), /in-range/);
    assert.equal(run('DIM a(1)\na()=1,2\na(0)=3\nPRINT ;SUM(a())'), '5\n');
});

test('straight-line numeric procedure with RETURN arguments', () => {
    const source = 'A=4\nPROCcalc(A,3,A,B)\nPRINT ;A;":";B\nEND\nDEF PROCcalc(x,y,RETURN p,RETURN q)\np=x*y\nq=x-y\nENDPROC';
    assert.equal(run(source), '12:1\n');
    assert.throws(() => compileGrid('PROCbad(x)\nEND\nDEF PROCbad(RETURN a)\na=a+1\nENDPROC'), /initialized parameters/);
});

test('numeric fields, compact output and an aligned row', () => {
    assert.equal(run('PRINT 7,14,201\nPRINT 4;7\nPRINT ;23'), '         7        14       201\n         47\n23\n');
    assert.equal(run('REM WIDE\nPRINT -9,0,2345\nPRINT ;-4'), '        -9         0      2345\n-4\n');
    assert.equal(run('PRINT ;2,3'), '2' + ' '.repeat(18) + '3\n');
});

test('scoped locals, nested function arguments and repeated calls', () => {
    const source = 'x=10\nPRINT ;FNtwice(3);":";FNtwice(4);":";x\nEND\n' +
        'DEF FNtwice(x)\nLOCAL v\nv=FNplus(x)+FNplus(x)\n=v\nDEF FNplus(n)=n+1';
    assert.equal(run(source), '8:10:10\n');
    assert.equal(run('PRINT ;FNinc(FNinc(2))\nEND\nDEF FNinc(n)=n+1'), '4\n');
    assert.throws(() => compileGrid('PRINT FNloop(1)\nEND\nDEF FNloop(x)=FNloop(x)'), /recursive/);
    assert.throws(() => compileGrid('PRINT FNwrong(1)\nEND\nDEF FNwrong(x)=y+1'), /explicit parameters/);
});

test('matrix shape checks and arithmetic in emitted font code', () => {
    const source = 'DIM a(1,1),b(1,1),c(1,1)\na()=1,2,3,4\nb()=5,6,7,8\nc()=a().b()\n' +
        'FOR r=0 TO DIM(c(),1)\nFOR k=0 TO DIM(c(),2)\nPRINT c(r,k),;\nNEXT\nPRINT\nNEXT';
    assert.match(compileGrid(source).program, /1\*5/);
    assert.equal(run(source), '        19        22\n        43        50\n');
    assert.throws(() => compileGrid(source.replace('c(1,1)', 'c(0,1)')), /conformable/);
});

test('local loop accumulation and procedure scope', () => {
    const source = 'z=99\nPROCshow(4)\nPRINT ;z\nEND\nDEF PROCshow(n)\nLOCAL i,z\n' +
        'FOR i=1 TO n\nz+=i\nNEXT\nPRINT ;z\nENDPROC';
    assert.equal(run(source), '10\n99\n');
    assert.throws(() => compileGrid('PROCset(a)\nEND\nDEF PROCset(RETURN n)\nIF 0 n=3\nENDPROC'), /RETURN/);
    assert.throws(() => compileGrid('DIM t(2)\nIF 1 t(1)=5'), /unconditional/);
});

test('character selection happens at runtime and preserves punctuation', () => {
    const source = 'FOR c%=65 TO 68\nPRINT CHR$(c%);\nNEXT';
    const program = createRunner(font, {emitGrid: true})(source);
    assert.match(program, /CHR\$A/);
    assert.equal(run(source), 'ABCD');
    assert.equal(run('PRINT "A""B";CHR$(58);"C"'), 'A"B:C\n');
    assert.throws(() => run('N=127\nPRINT CHR$(N)'), /invalid instruction/);
});

test('literal strings, one-based offsets and bounded specialization', () => {
    const source = 's$="Open"\ns$+="Type"\nPRINT LEFT$(s$,4);":";MID$(s$,5);":";RIGHT$(s$,2)\nPRINT ;INSTR(s$,"Type");LEN(s$)';
    assert.equal(run(source), 'Open:Type:pe\n58\n');
    const recurse = 'PRINT FNtail("abc")\nEND\nDEF FNtail(s$)\nIF LEN(s$)=1 THEN =s$ ELSE =FNtail(MID$(s$,2))';
    assert.equal(run(recurse), 'c\n');
    assert.equal(compileGrid(recurse).textSpecialized, true);
    assert.throws(() => compileGrid(recurse.replace('MID$(s$,2)', 's$')), /shorten/);
    assert.equal(run('PRINT "a"\'"b"\'\'"c"'), 'a\nb\n\nc\n');
});

test('a procedure can return constant text and a local array is private per call', () => {
    const append = 'PROCadd(s$,"one")\nPROCadd(s$,"two")\nPRINT s$\nEND\nDEF PROCadd(RETURN s$,x$)\ns$+=x$+"!"\nENDPROC';
    assert.equal(run(append), 'one!two!\n');
    const tables = 'DIM a(1)\na()=8,9\nPRINT ;FNf(2);":";FNf(3);":";a(1)\nEND\nDEF FNf(k)\nLOCAL a()\nDIM a(1)\na()=1,2\n=SUM(a())*k';
    assert.equal(run(tables), '6:9:9\n');
});

test('integer powers use font multiplication, preserving the initial clear', () => {
    const source = 'CLS\nn%=2\nPRINT ;n%^2;" ";(n%+1)^3;" ";1+n%^5';
    assert.match(createRunner(font, {emitGrid: true})(source), /^CLS↵A=2↵.*A\*A/);
    assert.equal(run(source), '4 27 33\n');
    assert.equal(vdu(source)[0], 12);
    assert.throws(() => run('PRINT ;2^8'), /arithmetic/);
    assert.throws(() => createRunner(font, {emitGrid: true})('PRINT 1:CLS'), /runner/);
});

test('one mutable string survives loops, branches and a resumed batch', () => {
    const source = 's$="Hi"\nFOR i%=1 TO 40\nIF i%=39 s$=s$+"!"\nNEXT\nPRINT s$;":";LEN(s$)+1';
    const session = createExecution(font)(source);
    assert.equal(session.next().value, 64);
    assert.equal(run(source), 'Hi!:4\n');
    assert.match(createRunner(font, {emitGrid: true})(source), /A\$\+="!"/);
    assert.equal(run('n=65:s$=CHR$(n):PRINT s$:s$="":PRINT s$:PRINT ;LEN(s$)'), 'A\n\n0\n');
    assert.equal(run('n=65:s$=CHR$(n):s$+="""":PRINT s$;s$'), 'A"A"\n');
    assert.throws(() => compileGrid('n=65:s$=CHR$(n):t$=CHR$(n)'), /one runtime string/);
    assert.throws(() => compileGrid('n=65:s$+=CHR$(n)'), /before using/);
});

test('literal table elements can feed a string RETURN parameter in a counted loop', () => {
    const source = 'DIM a$(2)\na$()="red","green","blue"\nFOR i%=0 TO DIM(a$(),1)\n' +
        'PROCjoin(out$,a$(i%))\nNEXT\nPRINT out$;i%\nEND\nDEF PROCjoin(RETURN s$,v$)\ns$+=v$+"!"\nENDPROC';
    assert.equal(compileGrid(source).textSpecialized, true);
    assert.equal(run(source), 'red!green!blue!3\n');
});

test('WHILE checks before entry and REPEAT runs once before testing', () => {
    const source = 'A=0\nWHILE A>0\n PRINT "X"\nENDWHILE\nREPEAT\n A+=1\nUNTIL A=1\nPRINT ;A';
    const {program} = compileGrid(source);
    assert.match(program, /IF A>0 THEN/);
    assert.match(program, /A=A\+1↵IF A=1 THEN/);
    assert.equal(run(source), '1\n');
});

test('fixed field padding leaves products for the font', () => {
    const source = '@%=4\nFOR I=1 TO 3\n PRINT I*I;\nNEXT\nPRINT';
    assert.match(compileGrid(source).program, /1\*1.*2\*2.*3\*3/);
    assert.equal(run(source), '   1   4   9\n');
});

test('string searches compare keys in the font and stop at the first match in either direction', () => {
    for (const [range, key, expected] of [['0 TO 2', 'X', 0], ['2 TO 0 STEP -1', 'X', 2], ['0 TO 2', 'Z', 3]]) {
        const source = 'DIM v$(2)\nv$()="X","Y","X"\nFOR i%=' + range +
            '\n IF v$(i%)="' + key + '" THEN EXIT FOR\nNEXT\nPRINT ;i%';
        assert.equal(compileGrid(source).program.match(/IF /g).length, 3);
        assert.equal(run(source), expected + '\n');
    }
});

test('an immediate explicit error transfers its literal arguments to the handler', () => {
    const source = 'ON ERROR PROCshow(ERR,REPORT$):END\nERROR 128,"Oops"\nEND\n' +
        'DEF PROCshow(n%,msg$)\nPRINT ;n%;" ";msg$\nENDPROC';
    assert.equal(compileGrid(source).textSpecialized, true);
    assert.equal(run(source), '128 Oops\n');
});

test('precomputed layout handles numeric input, byte arithmetic and hexadecimal fields', () => {
    const precompute = createRunner(font, {specialize: true});
    assert.equal(precompute('INPUT n%\nPRINT ;n%*3', 'n.bas', '14'), '? \n42\n');
    assert.equal(precompute('DIM b&(1):b&()=257,511:PRINT ~b&(0) b&(1)'), '         1        FF\n');
    assert.throws(() => precompute('INPUT n%\nPRINT n%'), /Supply one line/);
    assert.throws(() => precompute('DIM a%(16384):PRINT 1'), /size limit/);
});

test('coloured line exports enforce the pen, screen and stroke budget', () => {
    for (const [source, reason] of [
        ['DRAW 7,7', /GCOL/],
        ['GCOL 0,8:DRAW 7,7', /GCOL/],
        ['GCOL 0,2:MOVE 0,1024:DRAW 7,7', /on-screen/],
        ['GCOL 0,2:FOR i%=1 TO 24:MOVE 0,0:DRAW 1279,1023:NEXT', /Too many/],
    ]) assert.throws(() => compileGrid('MODE 8:' + source), reason);
});
