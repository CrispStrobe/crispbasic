// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileGrid, createRunner} from './runner.mjs';
import {render} from './test-shape.mjs';

const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
const run = createRunner(font);
const source = readFileSync(new URL('examples/portions.bas', import.meta.url), 'utf8');
const output = 'Items, people\r\nEach gets 4\r\nLeft over 3\r\n';

test('numeric input is bound for export and its operands stay live without a host', () => {
    const {program} = compileGrid(source, 'portions.bas', {input: '23, 5\n'});
    assert.match(program, /A DIV B/);
    assert.equal(render(program), output);
    assert.equal(render(program.replace('A=23', 'A=31')), 'Items, people\r\nEach gets 6\r\nLeft over 1\r\n');
    assert.equal(run(source, 'portions.bas', '5,0'), 'Items, people\nNeed at least one person\n');
});

test('each INPUT consumes a fresh record and preserves prompt punctuation', () => {
    const text = 'INPUT "N";N%\nINPUT "M" M%\nPRINT ;N%*M%';
    assert.equal(run(text, 'test', '3\r\n4\r\n'), 'N? \nM\n12\n');
    assert.equal(run('INPUT A,B\nPRINT ;A+B', 'test', '3,4'), '? \n7\n');
    assert.throws(() => run(text, 'test', '1'), /test:2:1: Supply/);
    for (const input of ['', '1', '1,2,3', '-1,2', '1.2,2', '256,1', '1,2:END'])
        assert.throws(() => compileGrid(source, 'test', {input}), /test:1:1: .*INPUT/);
    assert.throws(() => run('INPUT A$', 'test', '1'), /numeric variables/);
    assert.throws(() => run('FOR I=1 TO 2\nINPUT A\nNEXT', 'test', '1\n2'));
});

test('CLI reads numeric answers separately from BASIC on stdin', t => {
    const dir = mkdtempSync(join(tmpdir(), 'font-input-'));
    t.after(() => rmSync(dir, {recursive: true, force: true}));
    const path = join(dir, 'answers.txt');
    writeFileSync(path, '23,5\n');
    const cli = flag => execFileSync(process.execPath, ['run.mjs', '--input', path, flag, '-'],
        {input: source, cwd: import.meta.dirname, encoding: 'utf8'});
    assert.equal(cli('--vdu'), output);
    assert.equal(render(cli('--emit-font')), output);
});

if (process.env.CRISP_FONT_CORPUS) test('calendar input, date arithmetic and source layout affect the weekday', () => {
    const program = readFileSync(join(process.env.CRISP_FONT_CORPUS, 'tier2-copyleft/MatrixBrandy/examples/dow'), 'utf8');
    const prompt = 'Enter date in the form dd,mm,yy: \r\n';
    const compile = (input, s = program) => compileGrid(s, 'dow', {input}).program;
    const exported = compile('30,11,2026');
    assert.equal(render(exported), prompt + 'November 30, 3926 is a Tuesday\r\n');
    assert.equal(render(exported.replace('A=30↵', 'A=29↵')), prompt + 'November 29, 3926 is a Monday\r\n');
    assert.equal(render(compile('30,11,2026', program.replace(/THEN +\n/g, 'THEN\n'))),
        prompt + 'November 30, 2026 is a Monday\r\n');
    assert.equal(render(compile('0,0,20\n1,1,24')), prompt.repeat(2) + 'January 1, 2024 is a Monday\r\n');
    assert.match(render(compile('31,12,8099')), /December 31, 9999 is a Friday/);
    for (const change of ['365*', '0.75*', '0.4*', 'DIV 7', 'WHEN 2:'])
        assert.throws(() => compile('30,11,26', program.replace(change, change.replace(/\d/, '8'))));
});
