import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const [repoArg, fixtureArg, outputArg] = process.argv.slice(2);
const repo = resolve(repoArg), output = resolve(outputArg);
const {createNativeSession, createWasmSession} = await import(pathToFileURL(join(repo, 'index.mjs')));
const {compileSource} = await import(pathToFileURL(join(repo, 'src/compiler/index.mjs')));
const fixtures = JSON.parse(await readFile(fixtureArg, 'utf8'));
const results = [];
await mkdir(output, {recursive: true});
for (const fixture of fixtures) {
    const result = {id: fixture.id, source: fixture.source, routes: {}};
    for (const [id, createSession] of [['native', createNativeSession], ['wasm', createWasmSession]]) {
        const session = createSession();
        try {
            const r = await session.run(fixture.source, {timeoutMs: 5000, maxOutputBytes: 1 << 20});
            result.routes[id] = {status: r.status, output: Buffer.from(r.output).toString('latin1'), error: r.error};
        } finally { await session.dispose(); }
    }
    for (const numericProfile of ['native-bbcsdl', 'binary64']) {
        try {
            const c = compileSource(fixture.source, {numericProfile}).c;
            const cPath = join(output, `${fixture.id}-${numericProfile}.c`);
            const executable = cPath.slice(0, -2);
            await writeFile(cPath, c);
            const build = spawnSync('gcc', ['-std=c99', '-pedantic-errors', '-O1', cPath, '-lm', '-o', executable], {encoding: 'utf8', timeout: 30000});
            if (build.status !== 0) throw new Error(build.stderr || String(build.error));
            const run = spawnSync(executable, [], {timeout: 5000, maxBuffer: 1 << 20});
            result.routes[numericProfile] = {status: run.status, signal: run.signal, output: run.stdout?.toString('latin1'), stderr: run.stderr?.toString('latin1'), error: run.error?.message};
        } catch (error) {
            result.routes[numericProfile] = {compileError: error.message, code: error.code, line: error.line, column: error.column};
        }
    }
    results.push(result);
    console.log(JSON.stringify({id: result.id, routes: result.routes}));
    await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2) + '\n');
}
