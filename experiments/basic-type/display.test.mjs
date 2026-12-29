// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {compileGrid, createRunner} from './runner.mjs';
import {render} from './test-shape.mjs';
import target from './target.json' with {type: 'json'};

const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const run = createRunner(font, {emitGrid: true, vdu: true});
const text = createRunner(font);
const cp = String.fromCodePoint;

test('COLOUR retains independent registers across held lines and control-valued indices', () => {
    const source = 'COLOUR 128:COLOUR 10:PRINT "A";:COLOUR 141:PRINT "B":COLOUR 13:PRINT "C"';
    assert.deepEqual([...run(source)], [17, 128, 17, 10, 65, 17, 141, 66, 13, 10, 17, 13, 67, 13, 10]);
    assert.equal(text(source), 'AB\nC\n');
    assert.throws(() => compileGrid(source.replace('141', '256')), /vdu-colour/);
    assert.throws(() => compileGrid(source.replace('141', '15+missing')), /vdu-colour/);
    assert.throws(() => compileGrid(source.replace('"C"', '1')), /vdu-colour/);
});

test('the colour row codes stop before the carriage return range', () => {
    const source = 'MODE 8:COLOUR 128:FOR i%=1 TO 32:PRINT "A":NEXT';
    assert.equal(text(source), 'A\n'.repeat(32));
    assert.throws(() => compileGrid(source.replace('TO 32', 'TO 33')));
});

test('MODE 8 supplies white ink and preserves every background byte', () => {
    const source = 'MODE 8:FOR i%=128 TO 192+63:COLOUR i%:PRINT "A";:NEXT:PRINT';
    const expected = [22, 8];
    for (let paper = 128; paper <= 255; paper++) expected.push(17, paper, 65);
    assert.deepEqual([...run(source)], [...expected, 13, 10]);
    assert.equal(text(source), 'A'.repeat(128) + '\n');
    assert.throws(() => compileGrid(source.replace('MODE 8', 'MODE 7')));
    assert.throws(() => compileGrid(source.replace('192+63', '192+64')));
});

const matrix = (op, rhs) => `DIM u(1,1),v(1,1),z(1,1)
u()=1,0,9,7
v()=3,7,9,2
z()=u() ${op} ${rhs}
PRINT FNformat(z())
END
DEF FNformat(m())
LOCAL y%,x%,s$
s$="["
FOR y%=0 TO DIM(m(),1)
  s$+="["
  FOR x%=0 TO DIM(m(),2)
    s$+=STR$(m(y%,x%))+", "
  NEXT
  s$=LEFT$(LEFT$(s$))+"]"
NEXT
=s$+"]"`;

test('element-wise PRINT dispatches two operands during shaping', () => {
    const {program, mode} = compileGrid(matrix('/', 'v()'));
    assert.equal(mode, 'element-wise');
    assert.equal(render(program), '[[0.333333333, 0][1, 3.5]]\r\n');
    const base = target.digitMathBase;
    assert.equal(render(program.replace(cp(base + 3), cp(base + 4))), '[[0.25, 0][1, 3.5]]\r\n');
    assert.equal(render(program.replace(cp(base + 41), cp(base + 51))), '[[1, 0][1, 3.5]]\r\n');
    assert.equal(text(matrix('-', '5')), '[[-4, -5][4, 2]]\n');
    assert.equal(text(matrix('*', 'v()')), '[[3, 0][81, 14]]\n');
    for (const source of [matrix('/', '0'), matrix('+', '10'), matrix('/', 'v()').replace('3,7', '0,7'),
        matrix('+', '1').replace('m(y%,x%)', 'm(x%,y%)'), matrix('*', '2').replace('2\nPRINT', '2\nPRINT 1\nPRINT')])
        assert.throws(() => compileGrid(source));
});

const spiral = n => `d%=${n}
@%=LENSTR$(d%*d%-1)+1
l%=0:r%=d%-1:t%=0:b%=d%-1
DIM m%(r%,b%)
s%=0:x%=0:y%=0
FOR p%=0 TO d%*d%-1
  m%(x%,y%)=p%
  PRINT TAB(x%*@%,y%) p%
  CASE s% OF
    WHEN 0:IF x%<r% THEN x%+=1 ELSE s%=1:y%+=1:t%+=1
    WHEN 1:IF y%<b% THEN y%+=1 ELSE s%=2:x%-=1:r%-=1
    WHEN 2:IF x%>l% THEN x%-=1 ELSE s%=3:y%-=1:b%-=1
    WHEN 3:IF y%>t% THEN y%-=1 ELSE s%=0:x%+=1:l%+=1
  ENDCASE
NEXT
END`;

test('relative TAB fields return to column zero and traverse both directions', () => {
    assert.equal(text(spiral(1)), ' 0\n');
    assert.equal(text(spiral(3)), ' 0 1 2\n 7 8 3\n 6 5 4\n');
    assert.equal(text(spiral(4)), '  0  1  2  3\n 11 12 13  4\n 10 15 14  5\n  9  8  7  6\n');
    for (let size = 1; size <= target.cursorSize; size++) {
        const bytes = run(spiral(size)), width = size < 4 ? 2 : 3;
        assert.equal(bytes.length, size * size * (width + 5));
        const cells = new Set();
        for (let i = 0; i < bytes.length; i += width + 5) {
            assert.equal(bytes[i], 31);
            const x = bytes[i + 1] / width, y = bytes[i + 2];
            assert.ok(Number.isInteger(x) && x < size && y < size);
            cells.add(x + y * size);
        }
        assert.equal(cells.size, size * size);
    }
    for (const bad of [spiral(0), spiral(11), spiral(5).replace('y%-=1', 'y%+=1'),
        spiral(5).replace('x%*@%', 'y%*@%')]) assert.throws(() => compileGrid(bad));
});

test('greyscale rows export counts and directions, with exact VDU geometry', () => {
    const source = readFileSync(new URL('./examples/ramps.bas', import.meta.url), 'utf8');
    const {mode, program} = compileGrid(source);
    assert.equal(mode, 'ramps');
    assert.equal([...program].length, 10);
    for (const offset of [0, 1, 2]) {
        const data = run(source.replace('band%+1', 'band%+' + offset));
        const expected = [22, 8, 18, 0, 1];
        for (let r = 0; r < 4; r++) {
            const count = 2 ** (r + 1 + offset), width = 1280 / count;
            for (let i = 0; i < count; i++) {
                const level = Math.floor(255 * i / (count - 1));
                const grey = count === 8 || count === 32 ? 255 - level : level;
                const x = width * i;
                expected.push(19, 1, 16, grey, grey, grey, 25, 4, x & 255, x >> 8, 0, 3 - r,
                    25, 97, width & 255, width >> 8, 0, 1);
            }
        }
        assert.deepEqual([...data], expected);
    }
    for (const [part, other] of [['band%+1', 'band%+3'], ['1280/', '1240/'], ['255*', '254*'],
        ['255-shade%', '254-shade%'], ['width%*bar%', 'width%+bar%'], ['GCOL 1', 'GCOL 2']])
        assert.throws(() => compileGrid(source.replace(part, other)));
});

test('midpoint circles reject clipping, unsupported colours and changes to symmetry', () => {
    const source = readFileSync(new URL('./examples/orbits.bas', import.meta.url), 'utf8');
    assert.equal(compileGrid(source).mode, 'bitmap');
    for (const [before, after] of [['69,118', '20,118'], ['49,0,0,255', '49,0,0,125'],
        ['v%*2', 'v%*3'], ['balance%>=0', 'balance%>0'], ['b%-u%', 'b%+u%'],
        ['px%*2', 'px%*3'], ['w%=200', 'w%=201']])
        assert.throws(() => compileGrid(source.replace(before, after)));
});

const bitmapCorpus = process.env.CRISP_FONT_CORPUS;
test('bitmap procedures preserve exact repeated vertices and colour commands', {skip: !bitmapCorpus}, async () => {
    const {join} = await import('node:path');
    const {execFileSync} = await import('node:child_process');
    for (const [name, before, after] of [
        ['bitmapbresenhams_line_algorithm', 'e < 0', 'e <= 0'],
        ['bitmapmidpoint_circle_algorithm', 'ddx% + 1', 'ddx% + 2'],
    ]) {
        const path = join(bitmapCorpus, 'tier2-copyleft/rosettacode-bbc-basic', name + '.bas');
        const source = readFileSync(path, 'utf8');
        assert.equal(compileGrid(source).mode, 'bitmap');
        assert.deepEqual(Buffer.from(run(source)), execFileSync(process.execPath, ['bin/crispbasic.mjs', path],
            {cwd: join(import.meta.dirname, '../..')}));
        const mutant = source.replace(before, after);
        assert.notEqual(mutant, source);
        assert.throws(() => compileGrid(mutant));
    }
});

test('line segments preserve both endpoints, ties and all four canvas edges', {skip: !bitmapCorpus}, async () => {
    const {join} = await import('node:path');
    const {execFileSync} = await import('node:child_process');
    const source = readFileSync(join(bitmapCorpus,
        'tier2-copyleft/rosettacode-bbc-basic/bitmapbresenhams_line_algorithm.bas'), 'utf8');
    for (const lines of [
        [[0, 0, 199, 0], [199, 0, 199, 199], [199, 199, 0, 199], [0, 199, 0, 0]],
        [[23, 23, 23, 23], [102, 102, 120, 111], [120, 111, 102, 102], [15, 9, 13, 5]],
        [[19, 19, 129, 99], [132, 180, 51, 81], [22, 92, 42, 86], [23, 53, 34, 41]],
    ]) {
        let i = 0;
        const input = source.replace(/PROCbresenham\(\d[^)]+\)/g,
            () => 'PROCbresenham(' + lines[i++].join(',') + ',255,0,255)');
        assert.equal(i, lines.length);
        const expected = execFileSync(process.execPath, ['run.mjs', '--interpreter', '--vdu', '-'],
            {cwd: import.meta.dirname, input});
        assert.deepEqual(Buffer.from(run(input)), expected);
    }
});

test('absolute PLOT and VDU 25 preserve moves, inversions and screen edges', () => {
    const source = 'CLS:VDU 25,04,1278;1022;:PLOT 6,1234,992:PLOT 70,1234,992:END';
    assert.equal(compileGrid(source).mode, 'plot');
    assert.deepEqual([...run(source)], [12, 25, 4, 254, 4, 254, 3,
        25, 6, 210, 4, 224, 3, 25, 70, 210, 4, 224, 3]);
    for (const bad of ['PLOT 69,1280,0', 'PLOT 70,2,1024', 'PLOT 5,1,2',
        'PLOT 1,0,0', 'PLOT 5,50,2', 'PLOT 22,6,6', 'PLOT 21,12,8',
        'PLOT 5,12,12:PLOT 70,6,6', 'VDU 25,04,10,12;', 'PLOT 69,X,0'])
        assert.throws(() => compileGrid('CLS:' + bad + ':END'), bad);
});

test('chart scaling keeps half-pixel graphics coordinates and validates both loops', () => {
    const source = readFileSync(new URL('./examples/chart.bas', import.meta.url), 'utf8');
    assert.equal(compileGrid(source).mode, 'chart');
    const data = run(source.replace('48.5', '48.3'));
    assert.deepEqual([...data.slice(-48, -36)], [25, 4, 100, 0, 88, 0, 25, 5, 200, 0, 193, 0]);
    for (const [part, other] of [['1,2,3', '1,3,3'], ['22,48.5', '22,48.51'], ['156', '181'],
        ['48.5', '140'], ['STEP 30', 'STEP 10'], ['-212', '-210'], ['GCOL 4', 'GCOL 2'],
        ['4*level', '5*level'], ['sample%=0 THEN', 'sample%=1 THEN']]) {
        assert.ok(source.includes(part));
        assert.throws(() => compileGrid(source.replace(part, other)), part);
    }
});
