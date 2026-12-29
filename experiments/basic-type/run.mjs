// SPDX-License-Identifier: BSD-3-Clause
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {sourceFromFileBytes} from '../../src/file-source.mjs';
import {createWasmSession} from '../../src/wasm-session.mjs';
import {displayVDU} from './console.mjs';

const usage = `Usage: node experiments/basic-type/run.mjs [--specialize|--input FILE] [--vdu|--emit-font] FILE.bas|-
       node experiments/basic-type/run.mjs --interpreter [--input FILE] [--vdu] FILE.bas|FILE.bbc|-`;
const timeoutMs = 30000;
const maxOutputBytes = 65536;

async function interpret(source, {filename, input, vdu}) {
    const session = createWasmSession({timeoutMs, maxOutputBytes, sound: false});
    try {
        const {status, exitCode, error, output} = await session.run(source, {filename, input});
        process.stdout.write(vdu ? output : displayVDU(output).text);
        if (status === 'completed') return exitCode;
        if (status === 'timeout') {
            console.error(`${filename}: Interpreter timed out after ${timeoutMs / 1000} seconds`);
            return 124;
        }
        if (status === 'output-limit') {
            console.error(`${filename}: Interpreter output limit of ${maxOutputBytes} bytes reached`);
            return 125;
        }
        const location = error?.line == null ? filename : `${filename}:${error.line}`;
        console.error(`${location}: ${error?.message ?? status}`);
        return exitCode ?? 1;
    } finally {
        await session.dispose();
    }
}

async function main() {
    let options, file;
    try {
        const {values, positionals} = parseArgs({
            options: {
                specialize: {type: 'boolean'}, interpreter: {type: 'boolean'}, input: {type: 'string'}, vdu: {type: 'boolean'},
                'emit-font': {type: 'boolean'}, 'emit-grid': {type: 'boolean'}
            },
            allowPositionals: true
        });
        const emitFont = values['emit-font'] || values['emit-grid'];
        if ((values.interpreter && values.specialize) || !positionals[0] || positionals.length !== 1 || (emitFont && (values.interpreter || values.vdu)) ||
                (values.input !== undefined && values.specialize)) {
            console.error(usage);
            return 2;
        }
        [file] = positionals;
        options = {...values, emitFont};
    } catch (error) {
        console.error(error.message);
        console.error(usage);
        return 2;
    }

    try {
        const path = file === '-' ? 0 : file;
        if (options.interpreter) {
            const source = sourceFromFileBytes(readFileSync(path));
            const input = options.input === undefined ? undefined : readFileSync(options.input);
            return await interpret(source, {filename: file, input, vdu: options.vdu});
        }
        const source = readFileSync(path, 'utf8');
        const font = readFileSync(new URL('../../.build/basic-type/CrispBASICFont.ttf', import.meta.url));
        const {createRunner} = await import('./runner.mjs');
        const run = createRunner(font, {specialize: options.specialize, vdu: options.vdu, emitGrid: options.emitFont});
        const input = options.input === undefined ? undefined : readFileSync(options.input, 'utf8');
        process.stdout.write(run(source, file, input));
        return 0;
    } catch (error) {
        console.error(error.message);
        return 1;
    }
}

process.exitCode = await main();
