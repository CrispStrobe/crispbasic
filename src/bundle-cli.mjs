import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {bundle} from './bundle.mjs';

export const BUNDLE_HELP = `Usage: crispbasic bundle program.bas [options]

  --target NAME       linux-x64, linux-arm64, linux-armv7, or web (default: host)
  --output PATH, -o   Output executable or HTML file (default: program / program.html)
  --runtime PATH      Select a built native interpreter for the target
  --module PATH       Select the built WASM JavaScript factory (web only)
  --wasm PATH         Select the WASM binary (web only)
  --title TEXT        Offline page title (default: source filename)
  --force             Replace an existing output file
  --json              Print the artifact receipt as JSON
  --help              Show this help

Build runtimes first with npm run build:native or npm run build:wasm.
Native bundles need no Node.js or extracted BASIC source at execution time.
Web bundles contain all assets and work offline, including from file: URLs.
Bundles retain the selected runtime's documented capability profile.
`;

export async function runBundleCli(args, {writeOut = value => process.stdout.write(value)} = {}) {
    const {values, positionals, tokens} = parseArgs({args, strict: true, allowPositionals: true, tokens: true,
        options: {target: {type: 'string'}, output: {type: 'string', short: 'o'}, runtime: {type: 'string'},
            module: {type: 'string'}, wasm: {type: 'string'}, title: {type: 'string'},
            force: {type: 'boolean'}, json: {type: 'boolean'}, help: {type: 'boolean'}}});
    if (values.help) { writeOut(BUNDLE_HELP); return; }
    const seen = new Set();
    for (const token of tokens) {
        if (token.kind !== 'option') continue;
        if (seen.has(token.name)) throw new Error(`--${token.name} may be specified only once`);
        seen.add(token.name);
    }
    if (positionals.length !== 1) throw new Error('bundle expects one .bas source file; use bundle --help');
    const filename = positionals[0];
    const result = await bundle(await readFile(filename, 'utf8'), {filename, output: values.output,
        target: values.target, runtime: values.runtime, modulePath: values.module, wasmPath: values.wasm,
        title: values.title, overwrite: values.force ?? false});
    writeOut(values.json ? `${JSON.stringify(result)}\n` : `Bundled ${result.path} (${result.target}, ${result.bytes} bytes)\n`);
    return result;
}
