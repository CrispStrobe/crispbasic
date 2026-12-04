// Compare the independent star-command model with the pinned BBCSDL lookup.
// The C harness is assembled from verbatim, hash-checked bbccli.c line ranges;
// nothing here is used by the compiler. Usage: node lookup-harness.mjs BBCSDL_CHECKOUT
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {OS_COMMANDS, parseCInteger, parseOnOff, resolveOSCommand} from '../../../src/compiler/os-command.mjs';

const checkout = process.argv[2];
const source = readFileSync(join(checkout, 'src/bbccli.c'));
const sha256 = createHash('sha256').update(source).digest('hex');
if (sha256 !== '4e9d24dec62c616609dfbf41b85ab77659a22e8f941a63b3b4c710d248828fc2')
    throw new Error('unexpected bbccli.c ' + sha256);
const lines = source.toString('latin1').split('\n');
const range = (first, last) => lines.slice(first - 1, last).join('\n');
const c = `#include <stdio.h>
#include <string.h>
#include <ctype.h>
#define NCMDS 51
#define POWR2 32
static char sysflg ;
${range(49, 63)}
${range(162, 169)}
static void classify (char *cmd)
{
	int b = 0, h = POWR2, n ;
	char cpy[65536] ;
	char *p, *q ;
	char *original = cmd ;
${range(239, 287)}
	int sys = -1 ;
	if (b == SYS)
	{
${range(920, 922)}
		sys = (unsigned char) sysflg ;
	}
	printf ("%d %d %d %d\\n", b, (int)(p - original), b == ESC ? onoff (p) : -1, sys) ;
}
int main (void)
{
	static char line[70000] ;
	while (fgets (line, sizeof line - 2, stdin))
	{
		size_t length = strlen (line) ;
		if (length && line[length - 1] == '\\n') line[--length] = 0 ;
		/* Inputs are hex so CR, NUL-free Latin-1 and spaces survive the pipe. */
		char cmd[70000] ; size_t k = 0 ;
		for (size_t i = 0 ; i + 1 < length ; i += 2) { unsigned v ; sscanf (line + i, "%2x", &v) ; cmd[k++] = (char)v ; }
		cmd[k++] = 0x0D ; cmd[k] = 0 ;
		classify (cmd) ;
		fflush (stdout) ;
	}
	return 0 ;
}
`;
// The early empty/comment return happens before the copied lookup.
const work = mkdtempSync(join(process.env.HARNESS_TMP || tmpdir(), 'crisp-oscli-'));
try {
    writeFileSync(join(work, 'harness.c'), (() => {
        const early = "\tif ((*cmd == 0x0D) || (*cmd == '|'))\n\t\treturn ;";
        if (c.split(early).length !== 2) throw new Error('early return not found exactly once');
        return c.replace(early, "\tif ((*cmd == 0x0D) || (*cmd == '|'))\n\t\t{ printf (\"empty\\n\") ; return ; }");
    })());
    execFileSync(process.env.CC || 'cc', ['-std=gnu99', '-w', '-O1', '-o', join(work, 'harness'), join(work, 'harness.c')]);
    const names = [...OS_COMMANDS], words = [];
    for (const name of names) {
        words.push(name, name.toUpperCase(), name + ' x', name + '.', name + '.x');
        for (let i = 1; i <= name.length; i++) words.push(name.slice(0, i) + '.', name.slice(0, i) + '. OFF', name.slice(0, i));
    }
    const arguments_ = ['', 'ON', 'OFF', 'on', 'off', 'oFf', 'O', 'OX', 'OF', 'OFFX', 'ON 1', 'O 1', 'O\t1', '0', '1', '00',
        '10', 'F', 'FF', 'G', 'x', '0x', '0x1', '0X0', '0xg', '-1', '-0', '+1', '+', '-', '\t1', '\tOFF', 'OFF:PRINT 5',
        'OFF ELSE *ESC ON', '12345678', '00000000001', 'FFFFFFFF', '\xcfFF', '\x8fFF', 'ÏN', '1 2', ' 1', 'OFF\\'];
    const escForms = ['ESC', 'esc', 'Esc', 'ES.', 'es.', 'ESC.', 'ESC  ', '  ESC', 'ESC'];
    for (const form of escForms) for (const argument of arguments_) words.push(form + ' ' + argument, form + argument);
    const sysArguments = ['4', '', 'x', '0x10', '0X1f', '0x104', '010', '08', '09', '0x', '0xg', '-1', '+7', '-', '+',
        '  12 34', '\t3', '2147483647', '-2147483647', '6:PRINT "x"', '12 ELSE *SYS 3', '255', '256', '-256', '0777',
        '1e3', '0b1', '00000000017'];
    for (const form of ['SYS', 'sys', 'Sys', 'SY.', 'sy.', 'SYS.']) for (const argument of sysArguments)
        words.push(form + ' ' + argument, form + argument);
    words.push('', ' ', '|', ' |x', '.', '. x', '*', '*esc', '/esc', '**ESC OFF', 'e', 'E.', 'zz', 'a', 'ESCAPE', 'ESC.OFF',
        'ESCOFF', 'ESC1', 'escon', 'ES', 'EX.', 'EXEC.', 'del.', 'RUN', 'run x', 'ÿ', '\x80', 'Ab.c');
    const input = words.map(w => Buffer.from(w, 'latin1').toString('hex')).join('\n') + '\n';
    const output = execFileSync(join(work, 'harness'), {input}).toString().trim().split('\n');
    if (output.length !== words.length) throw new Error('harness output count');
    let mismatches = 0, esc = 0, sysCases = 0, counts = {};
    const results = words.map((word, i) => {
        const model = resolveOSCommand(word);
        const [b, offset, on, sys] = output[i] === 'empty' ? [] : output[i].split(' ').map(Number);
        const reference = output[i] === 'empty' ? {kind: 'empty'} : {
            kind: 'command', name: names[b], argumentOffset: offset,
            ...(on >= 0 ? {on: on === 1} : {}), ...(sys >= 0 ? {sys} : {})};
        const state = model.kind === 'command' && model.name === 'esc' ? parseOnOff(word.slice(model.argumentOffset)) : null;
        const flags = model.kind === 'command' && model.name === 'sys' ? parseCInteger(word.slice(model.argumentOffset)) : null;
        const modelled = model.kind === 'empty' ? model : {...model, ...(state ? {on: state.on} : {}),
            ...(flags ? {sys: flags.value & 255} : {})};
        const match = JSON.stringify(modelled) === JSON.stringify(reference);
        if (!match) { mismatches++; console.error('MISMATCH', JSON.stringify(word), modelled, reference); }
        if (reference.name === 'esc') esc++;
        if (reference.name === 'sys') sysCases++;
        counts[reference.name ?? 'empty'] = (counts[reference.name ?? 'empty'] || 0) + 1;
        return {text: word, reference, match};
    });
    const report = {bbccliSha256: sha256, compiler: process.env.CC || 'cc', cases: words.length, escCases: esc, sysCases,
        mismatches, commandCounts: counts, results};
    writeFileSync(new URL('./lookup-results.json', import.meta.url), JSON.stringify(report, null, 1) + '\n');
    console.log(JSON.stringify({cases: words.length, escCases: esc, sysCases, mismatches}));
    if (mismatches) process.exitCode = 1;
} finally { if (!process.env.KEEP_HARNESS) rmSync(work, {recursive: true, force: true}); }
