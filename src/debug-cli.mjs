// SPDX-License-Identifier: BSD-3-Clause
// Interactive and scriptable CLI debugger for compiled CrispBASIC native programs.
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {parseArgs} from 'node:util';
import {CompileError, compileSource} from './compiler/index.mjs';
import {buildCompiledC} from './compiler-targets.mjs';
import {createCompiledDebugSession} from './compiled-debug-session.mjs';
import {sourceFromFileBytes} from './file-source.mjs';

const HELP = `Usage: crispbasic debug program.bas [options]

Compile a BBC BASIC program with source-level debug hooks (native POSIX C99)
and run an interactive or scripted debugging session.

  --break LINE        Set an initial physical-line breakpoint (repeatable)
  --commands LIST     Semicolon-separated debug commands (non-interactive)
  --input FILE        Supply program stdin bytes from a file
  --allow-file-io     Opt in to native managed file I/O
  --cc PATH           C compiler executable (passed without a shell)
  --timeout MS        Session timeout in milliseconds (default 30000)
  --json              Emit machine-readable session transcript as JSON
  --help              Show this help

Interactive commands:
  b, break LINE       Add a breakpoint at physical line LINE
  clear [LINE]        Remove one breakpoint or all breakpoints
  c, continue         Resume execution until next breakpoint or exit
  s, step             Step into the next statement
  n, next             Step over PROC/FN calls
  o, out, stepout     Step out of the current PROC/FN
  v, vars, inspect    Inspect live defined scalar variables
  p, print VAR        Print one scalar variable's current value
  w, watch VAR        Auto-display VAR at every subsequent stop
  unwatch [VAR]       Remove one watch or all watches
  where, bt           Show current source file, line, call depth, and text
  l, list             Show source lines around the current stop
  q, quit             Terminate the debugged program
  h, help             Show command help
`;

function formatListing(sourceLines, currentLine, breakpoints) {
    const start = Math.max(1, currentLine - 2);
    const end = Math.min(sourceLines.length, currentLine + 2);
    const out = [];
    for (let ln = start; ln <= end; ln++) {
        const mark = ln === currentLine ? '->' : '  ';
        const bp = breakpoints.has(ln) ? '*' : ' ';
        out.push(`${mark}${bp} ${String(ln).padStart(4)} | ${sourceLines[ln - 1]}`);
    }
    return out.join('\n') + '\n';
}

export async function runDebugCli(
    args,
    {
        writeOut = text => process.stdout.write(text),
        writeError = text => process.stderr.write(text),
        stdin = process.stdin
    } = {}
) {
    const json = args.includes('--json');
    let dir;
    let session;
    try {
        const {values, positionals} = parseArgs({
            args,
            strict: true,
            allowPositionals: true,
            options: {
                break: {type: 'string', multiple: true},
                commands: {type: 'string'},
                input: {type: 'string'},
                'allow-file-io': {type: 'boolean'},
                cc: {type: 'string'},
                timeout: {type: 'string'},
                json: {type: 'boolean'},
                help: {type: 'boolean'}
            }
        });
        if (values.help) {
            writeOut(HELP);
            return {status: 'help'};
        }
        if (positionals.length !== 1) throw new Error('Expected one .bas source file. Use debug --help.');
        if (process.platform === 'win32')
            throw new Error('Compiled debug sessions require a POSIX host; Windows CRT pipe inheritance is not supported');

        const timeoutMs = values.timeout === undefined ? 30000 : Number(values.timeout);
        if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000)
            throw new Error('--timeout must be an integer from 1 to 3600000');

        const breakpoints = new Set();
        for (const raw of values.break || []) {
            const ln = Number(raw);
            if (!/^[0-9]+$/.test(raw) || !Number.isSafeInteger(ln) || ln < 1)
                throw new Error(`--break must be a positive integer line number, got "${raw}"`);
            breakpoints.add(ln);
        }

        const filename = resolve(positionals[0]);
        const rawBytes = await readFile(filename);
        const source = sourceFromFileBytes(rawBytes);
        if (source instanceof Uint8Array) {
            throw new CompileError(
                'tokenized .bbc binaries use the interpreter format; supply plain-text .bas source to debug',
                null,
                filename,
                'invalid-source-type'
            );
        }
        const sourceLines = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
        const programInput = values.input ? await readFile(resolve(values.input)) : '';

        const compiled = compileSource(source, {
            filename,
            target: 'native',
            debug: true,
            allowFileIO: !!values['allow-file-io']
        });

        dir = await mkdtemp(join(tmpdir(), 'crispbasic-debug-cli-'));
        const cPath = join(dir, 'program.c');
        const exePath = join(dir, 'program');
        await writeFile(cPath, compiled.c);
        await buildCompiledC({
            sourcePath: cPath,
            target: 'native',
            output: exePath,
            cc: values.cc,
            timeoutMs
        });

        session = createCompiledDebugSession(exePath, {input: programInput, timeoutMs});
        const stops = [];
        const snapshots = [];
        const watchNames = new Set();
        const watchHistory = [];

        const emitWatches = async stop => {
            if (!watchNames.size) return;
            const vars = await session.inspect();
            const byName = new Map(vars.map(v => [v.name, v]));
            const entry = {line: stop.line, depth: stop.depth, values: {}};
            for (const name of watchNames) {
                const hit = byName.get(name);
                entry.values[name] = hit ? {kind: hit.kind, value: hit.value} : null;
                if (!json) {
                    writeOut(`  watch ${name} = ${hit ? `${JSON.stringify(hit.value)} (${hit.kind})` : '(undefined)'}\n`);
                }
            }
            watchHistory.push(entry);
        };

        let currentStop = await session.waitForStop();
        stops.push(currentStop);
        if (breakpoints.size) session.setBreakpoints([...breakpoints]);
        if (!json) {
            writeOut(`Stopped (${currentStop.reason}) at line ${currentStop.line} (depth ${currentStop.depth})\n`);
        }

        const scripted = values.commands !== undefined
            ? values.commands.split(';').map(s => s.trim()).filter(Boolean)
            : null;
        let rl = null;
        let lineIterator = null;
        let sessionFinished = false;
        const completion = session.waitForExit();
        // A timeout or transport failure must release an idle command prompt.
        // Observe both outcomes immediately, even while readline is waiting.
        const closePrompt = () => { sessionFinished = true; rl?.close(); };
        completion.then(closePrompt, closePrompt);
        if (!scripted) {
            rl = createInterface({input: stdin, crlfDelay: Infinity});
            lineIterator = rl[Symbol.asyncIterator]();
            if (sessionFinished) rl.close();
        }

        const nextCommand = async () => {
            if (scripted) return scripted.length ? scripted.shift() : 'continue';
            if (!json) writeOut('(cbdbg) ');
            const next = await lineIterator.next();
            return next.done ? (sessionFinished ? null : 'quit') : next.value.trim();
        };

        try {
            let running = true;
            while (running) {
                const rawCmd = await nextCommand();
                if (rawCmd === null) break;
                if (!rawCmd) continue;
                const [verbRaw, ...rest] = rawCmd.split(/\s+/);
                const verb = verbRaw.toLowerCase();

                if (verb === 'h' || verb === 'help') {
                    if (!json) writeOut(HELP);
                } else if (verb === 'b' || verb === 'break') {
                    const ln = Number(rest[0]);
                    if (!rest[0] || !/^[0-9]+$/.test(rest[0]) || !Number.isSafeInteger(ln) || ln < 1) {
                        if (!json) writeOut('Usage: break <positive-line-number>\n');
                        continue;
                    }
                    breakpoints.add(ln);
                    session.setBreakpoints([...breakpoints]);
                    if (!json) writeOut(`Breakpoint set at line ${ln}\n`);
                } else if (verb === 'clear' || verb === 'del') {
                    if (rest[0]) {
                        const ln = Number(rest[0]);
                        breakpoints.delete(ln);
                    } else {
                        breakpoints.clear();
                    }
                    session.setBreakpoints([...breakpoints]);
                    if (!json) writeOut('Breakpoints updated\n');
                } else if (verb === 'v' || verb === 'vars' || verb === 'inspect') {
                    const vars = await session.inspect();
                    snapshots.push({line: currentStop.line, depth: currentStop.depth, variables: vars});
                    if (!json) {
                        if (!vars.length) writeOut('(no defined scalar variables)\n');
                        for (const v of vars) writeOut(`  ${v.name} = ${JSON.stringify(v.value)} (${v.kind})\n`);
                    }
                } else if (verb === 'p' || verb === 'print') {
                    const target = rest[0];
                    if (!target) {
                        if (!json) writeOut('Usage: print <variable-name>\n');
                        continue;
                    }
                    const vars = await session.inspect();
                    const hit = vars.find(v => v.name === target);
                    snapshots.push({line: currentStop.line, depth: currentStop.depth, query: target, variable: hit ?? null});
                    if (!json) {
                        writeOut(`  ${target} = ${hit ? `${JSON.stringify(hit.value)} (${hit.kind})` : '(undefined)'}\n`);
                    }
                } else if (verb === 'w' || verb === 'watch') {
                    const target = rest[0];
                    if (!target) {
                        if (!json) writeOut('Usage: watch <variable-name>\n');
                        continue;
                    }
                    watchNames.add(target);
                    if (!json) writeOut(`Watching ${target}\n`);
                } else if (verb === 'unwatch') {
                    if (rest[0]) watchNames.delete(rest[0]);
                    else watchNames.clear();
                    if (!json) writeOut('Watches updated\n');
                } else if (verb === 'where' || verb === 'bt') {
                    const text = sourceLines[currentStop.line - 1] ?? '';
                    if (!json) {
                        writeOut(`${filename}:${currentStop.line} (BASIC line ${currentStop.basicLine}, depth ${currentStop.depth}): ${text}\n`);
                    }
                } else if (verb === 'l' || verb === 'list') {
                    if (!json) writeOut(formatListing(sourceLines, currentStop.line, breakpoints));
                } else if (verb === 's' || verb === 'step' || verb === 'n' || verb === 'next' || verb === 'o' || verb === 'out' || verb === 'stepout') {
                    const action = verb === 's' || verb === 'step'
                        ? () => session.step()
                        : verb === 'n' || verb === 'next'
                            ? () => session.next()
                            : () => session.stepOut();
                    try {
                        currentStop = await action();
                        stops.push(currentStop);
                        if (!json) writeOut(`Stopped (${currentStop.reason}) at line ${currentStop.line} (depth ${currentStop.depth})\n`);
                        await emitWatches(currentStop);
                    } catch {
                        running = false;
                    }
                } else if (verb === 'c' || verb === 'continue') {
                    session.continue();
                    try {
                        currentStop = await session.waitForStop();
                        stops.push(currentStop);
                        if (!json) writeOut(`Stopped (${currentStop.reason}) at line ${currentStop.line} (depth ${currentStop.depth})\n`);
                        await emitWatches(currentStop);
                    } catch {
                        running = false;
                    }
                } else if (verb === 'q' || verb === 'quit') {
                    await session.terminate();
                    running = false;
                } else {
                    if (!json) writeOut(`Unknown command "${verbRaw}". Type "help" for commands.\n`);
                }
            }
        } finally {
            if (rl) { rl.close(); stdin.pause(); }
        }

        const exitInfo = await completion;
        const result = {
            schemaVersion: 1,
            status: exitInfo.terminated ? 'terminated' :
                (exitInfo.exitCode === 0 && exitInfo.signal === null ? 'completed' : 'error'),
            filename,
            stops,
            snapshots,
            watches: watchHistory,
            exitCode: exitInfo.exitCode,
            signal: exitInfo.signal,
            stdout: exitInfo.stdout.toString('latin1'),
            stderr: exitInfo.stderr.toString('utf8')
        };
        if (result.status === 'error') process.exitCode = exitInfo.exitCode || 1;
        if (json) {
            writeOut(`${JSON.stringify(result)}\n`);
        } else {
            if (result.stdout) writeOut(`--- Program Output ---\n${result.stdout}`);
            if (result.stderr) writeError(result.stderr);
            writeOut(`Exited (code=${result.exitCode}${result.status === 'terminated' ? ', terminated' : ''})\n`);
        }
        return result;
    } catch (error) {
        process.exitCode = 1;
        if (json) {
            writeOut(`${JSON.stringify({schemaVersion: 1, status: 'error', error: {code: error.code || 'debug-error', message: error.message}})}\n`);
        } else {
            writeError(`${error.message}\n`);
        }
        return {status: 'error', error};
    } finally {
        if (session) await session.dispose();
        if (dir) await rm(dir, {recursive: true, force: true});
    }
}
