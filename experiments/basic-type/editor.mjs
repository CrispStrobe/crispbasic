// SPDX-License-Identifier: BSD-3-Clause
import {decodeInterpreterSource} from '../../src/detokenize.mjs';
import {sourceFromFileBytes} from '../../src/file-source.mjs';
import {runHosted} from './hosted.mjs';
import {renderConsole} from './console.mjs';
import {isWide} from './wide.mjs';
import {createExecution, createRunner} from './runner.mjs';
import font from '../../.build/basic-type/CrispBASICFont.ttf';
import target from './target.json' with {type: 'json'};
import sequence from './examples/sequence.bas';
import sets from './examples/sets.bas';
import change from './examples/change.bas';
import switches from './examples/switches.bas';
import sort from './examples/sort.bas';
import weights from './examples/weights.bas';
import countdown from './examples/countdown.bas';
import curves from './examples/curves.bas';
import letters from './examples/letters.bas';
import alphabet from './examples/alphabet.bas';
import basket from './examples/basket.bas';
import labels from './examples/labels.bas';
import polynomial from './examples/polynomial.bas';
import stock from './examples/stock.bas';
import ledger from './examples/ledger.bas';
import tables from './examples/tables.bas';
import balance from './examples/balance.bas';
import diamond from './examples/diamond.bas';
import total from './examples/total.bas';
import squares from './examples/squares.bas';
import fibonacci from './examples/fibonacci.bas';
import fibonacci_limit from './examples/fibonacci_limit.bas';
import factorial from './examples/factorial.bas';
import fizzbuzz from './examples/fizzbuzz.bas';
import primes from './examples/primes.bas';
import sort_small from './examples/sort_small.bas';
import triangle from './examples/triangle.bas';
import branch from './examples/branch.bas';
import calculator from './examples/calculator.bas';
import portions from './examples/portions.bas';
import solve from './examples/solve.bas';
import gcd from './examples/gcd.bas';
import mix from './examples/mix.bas';
import q from './examples/q.bas';
import chart from './examples/chart.bas';
import plot from './examples/plot.bas';
import orbits from './examples/orbits.bas';
import ramps from './examples/ramps.bas';
import dispatch from './examples/dispatch.bas';
import coins from './examples/coins.bas';
import lu from './examples/lu.bas';
import quadratic from './examples/quadratic.bas';
import cholesky from './examples/cholesky.bas';
import distance from './examples/distance.bas';
import vectors from './examples/vectors.bas';
import palette from './examples/palette.bas';
import colours from './examples/colours.bas';
import screen from './examples/screen.bas';

const examples = {total, mix, q, chart, plot, orbits, ramps, dispatch, coins, lu, quadratic, cholesky, distance, calculator, portions, solve, gcd, vectors, palette, colours, sequence, sets, change, switches, sort, sort_small, weights, countdown, letters, curves, alphabet, basket, labels, balance, ledger, tables, polynomial, stock, diamond, squares, fibonacci, fibonacci_limit, factorial, fizzbuzz, primes, triangle, branch, screen};
const byId = id => document.getElementById(id);
const source = byId('source');
const engine = byId('engine');
const input = byId('input');
const graphics = byId('graphics');
const specialized = () => engine.value === 'specialized';
const hosted = () => engine.value === 'interpreter';
let controller, rawOutput;
const result = byId('result');
const status = byId('status');
const example = byId('example');
let standaloneLimit;
const run = createExecution(font, {onCompile: showLimits, onColour: bytes => { rawOutput = bytes; }});
const fontText = createRunner(font, {emitGrid: true});
const staticRun = createExecution(font, {specialize: true, onCompile: showLimits});
const staticText = createRunner(font, {specialize: true, emitGrid: true});
const button = byId('run');
let timer;
let filename;
let engineChosen = false;
// These restrictions apply only to the original examples. Edits and user
// files always go through the selected compiler without catalogue hints.
const noLayout = new Set([mix, q, chart, plot, orbits, ramps, lu, portions, palette, colours, curves, screen]);
function alternative() {
    const original = examples[filename.slice(0, -4)];
    if (!original || source.value !== original || hosted()) return '';
    if (original === curves) return 'Interpreter · WASM';
    return specialized() && noLayout.has(original) ? 'Font or Interpreter · WASM' : '';
}

function report(message, error = false) {
    status.classList.toggle('error', error);
    status.textContent = message;
}
function idle() {
    controller?.abort();
    controller = undefined;
    clearTimeout(timer);
    timer = undefined;
    button.textContent = '▶ Run';
}
function showLimits(wide, machine) {
    if (hosted()) {
        byId('limits').textContent = 'CrispBASIC WASM · 30 s · 64 KiB output · text in CrispBASIC Font';
        return;
    }
    if (specialized()) {
        byId('limits').textContent = 'Precomputed layout · compiler evaluates the program · font renders PRINT instructions';
        return;
    }
    if (['word32', 'hofstadter', 'chart', 'plot', 'bitmap', 'ramps', 'colour', 'cursor', 'element-wise', 'vector', 'fourier', 'conversion'].includes(machine)) {
        standaloneLimit = 1;
        byId('limits').textContent = {
            vector: 'Signed vectors · up to four components · operands ±' + target.dotLimit,
            fourier: 'Radix-2 Fourier transform · eight binary samples · six significant digits',
            conversion: 'Unit conversions · integer amounts from 0 to ' + target.scaleMax,
            word32: '32-bit words · eight rows of 16 values · rotation by 1 to 31 bits',
            hofstadter: 'Hofstadter Q · cached operands · indices 1 to 100,000',
            chart: 'Line chart · up to ten samples · 0 to 180',
            plot: 'Absolute PLOT · 640 × 512 pixels · even coordinates',
            bitmap: 'Bitmap · 200 × 200 pixels · eight RGB colours',
            ramps: 'Greyscale bands · 640 × 512 pixels · 2 to 64 bars per row',
            colour: 'Colour text · 16 foreground and 128 background colours · 144 × 32 cells',
            cursor: 'Spiral matrix · sides 1 to ' + target.cursorSize + ' · positioned numeric fields',
            'element-wise': 'Element-wise arithmetic · operands 0–9 · up to 32 entries per matrix',
        }[machine];
        return;
    }
    if (machine === 'sets' || machine === 'membership') {
        standaloneLimit = 1;
        byId('limits').textContent = machine === 'sets'
            ? 'Set operations · 8 bits · 144 columns per line'
            : 'Text comparisons · printable ASCII · 144 columns';
        return;
    }
    if (machine === 'exchange' || machine === 'switches') {
        standaloneLimit = machine === 'exchange' ? 512 : 4096;
        byId('limits').textContent = machine === 'exchange'
            ? 'Compare and swap · 10 signed cells · ±999 · 512 instructions'
            : 'Boolean array · 256 cells · up to 4096 loop body operations';
        return;
    }
    if (machine === 'decision-rows') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Divisibility and trial division · operands up to ' +
            target.decisionSize + ' · ' + target.rows + ' output rows';
        return;
    }
    if (machine === 'text-table') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Text table · CASE selection in font · 128 entries · ' + target.rows + ' rows';
        return;
    }
    if (machine === 'string-sort') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'String sort · up to ' + target.decisionEqualitySize + ' distinct uppercase initials';
        return;
    }
    if (machine === 'aligned-fields') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Aligned fields · width up to ' + target.alignedFieldsMax + ' columns per field';
        return;
    }
    if (machine === 'iban-checksum') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'IBAN checksum · modulo 97 · up to 34 characters per record, excluding spaces';
        return;
    }
    if (machine === 'logic-puzzle') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Twelve Statements · ' + (1 << target.logicPuzzleStatements.length).toLocaleString('en-US') + ' assignments';
        return;
    }
    if (machine === 'ordered-partitions') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Ordered partitions · up to ' + target.partitionLimit + ' groups and positions';
        return;
    }
    if (machine === 'number-names') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Number names · ±2,147,483,647 · ' + target.rows + ' output rows';
        return;
    }
    if (machine === 'entropy') {
        standaloneLimit = target.wideSteps;
        byId('limits').textContent = 'Entropy · up to ' + target.entropyMaxLength + ' input characters';
        return;
    }
    if (machine === 'cumulative-deviation') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Cumulative standard deviation · up to ' + target.deviationMaxCount +
            ' samples from 0 to ' + target.deviationMaxValue;
        return;
    }
    if (machine === 'additive-recurrence' || machine === 'small-sort') {
        standaloneLimit = target.rows;
        byId('limits').textContent = machine === 'additive-recurrence'
            ? 'Fibonacci · seeds up to ' + (target.fibonacciSeedSize - 1) + ' · bounds ' + target.fibonacciBounds.join(', ')
            : 'Small-array sort · up to ' + target.smallSortSize + ' values from 0 to ' + target.smallSortMax;
        return;
    }
    if (machine === 'recursive-factorial') {
        standaloneLimit = target.rows;
        byId('limits').textContent = 'Recursive factorial · arguments from 0 to ' + target.factorialMax;
        return;
    }
    const mode = wide ? `WIDE ±${target.wideMax}` : `Byte 0–${target.maxValue}`;
    standaloneLimit = wide ? target.wideSteps : target.standaloneSteps;
    byId('limits').textContent = `${mode} · ${target.steps * target.maxBatches} steps in runner · up to ${standaloneLimit} in font · ${target.columns} × ${target.rows} screen`;
}
function clear() {
    idle();
    showLimits(isWide(source.value));
    rawOutput = undefined;
    byId('vdu').disabled = true;
    byId('vdu').hidden = !hosted();
    byId('inputArea').hidden = !hosted() && (specialized() || !/\bINPUT\b/i.test(source.value));
    byId('encode').hidden = hosted();
    graphics.hidden = true;
    result.hidden = false;
    result.textContent = '';
    byId('encode').disabled = byId('copy').disabled = byId('download').disabled = true;
    const other = alternative();
    if (other) return report(filename + ' is unavailable in this engine. Choose ' + other + '.');
    report(specialized() ? 'The compiler precomputes this program. Only the resulting PRINT instructions run in the font.' :
        hosted() ? 'The interpreter runs BASIC. The font displays the text.' :
        'Ready. Press Run or Ctrl / ⌘ + Enter.');
}
function load(name, text) {
    filename = name;
    byId('name').textContent = name;
    input.value = text === portions ? '23,5' : '';
    byId('inputArea').open = text === portions;
    source.value = text;
    clear();
}
async function interpret() {
    const current = new AbortController();
    controller = current;
    button.textContent = '■ Stop';
    report('Running in the offline CrispBASIC interpreter…');
    try {
        const replies = input.value.replace(/([^\n])$/, '$1\n');
        const response = await runHosted(source.value, {filename, input: replies, signal: current.signal});
        if (controller !== current) return;
        if (response.status !== 'completed')
            throw new Error((response.error?.line ? filename + ':' + response.error.line + ': ' : '') +
                (response.error?.message ?? 'Interpreter ' + response.status + ' (exit ' + response.exitCode + ')'));
        const view = renderConsole(response.output, result, graphics);
        rawOutput = response.output;
        byId('vdu').disabled = false;
        byId('copy').disabled = byId('download').disabled = !view.text;
        const preview = view.graphics ? ' Graphics preview.' : '';
        const warning = view.unsupported.length ? ' Unrendered controls: ' + view.unsupported.join(', ') : '';
        const finished = response.exitCode ? 'Interpreter exited with code ' + response.exitCode : 'Interpreter finished';
        report(finished + '. ' + rawOutput.length + ' VDU bytes.' + preview + warning, !!response.exitCode);
    } catch (error) {
        if (controller === current) report(error.message, true);
    } finally {
        if (controller === current) idle();
    }
}
function execute() {
    if (controller || timer !== undefined) {
        idle();
        report('Stopped. Press Run to start again.');
        return;
    }
    clear();
    if (hosted()) return interpret();
    const session = (specialized() ? staticRun : run)(source.value, filename, input.value);
    let batches = 0;
    function advance() {
        try {
            const {done, value} = session.next();
            batches++;
            if (!done) {
                button.textContent = '■ Stop';
                report(`Running… ${value} steps completed.`);
                timer = setTimeout(advance, 0);
                return;
            }
            idle();
            if (rawOutput) {
                renderConsole(rawOutput, result, graphics);
                byId('vdu').hidden = byId('vdu').disabled = false;
            } else result.textContent = value;
            const overBudget = !specialized() && (batches - 1) * target.steps >= standaloneLimit;
            byId('encode').disabled = overBudget || !source.value.trim();
            byId('copy').disabled = byId('download').disabled = !value;
            if (specialized()) {
                report('Precomputed layout. Copy for font exports only the resulting PRINT instructions.');
            } else if (!graphics.hidden) {
                report('Finished. Copy for font exports the drawing instructions.');
            } else if (batches > 1) {
                report(`Finished in ${batches} batches. ` + (overBudget
                    ? `Programs over ${standaloneLimit} steps need the runner.`
                    : 'Select, copy or save the output.'));
            } else {
                report(value ? 'Finished. Select, copy or save the output.' : 'Finished without output.');
            }
        } catch (error) {
            idle();
            const other = alternative();
            report(other ? filename + ' is unavailable in this engine. Choose ' + other + '.' :
                error.message + ' Try Interpreter · WASM for broader BASIC support.', true);
        }
    }
    advance();
}
function save(name, text, type = 'text/plain;charset=utf-8') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], {type}));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
for (const name of Object.keys(examples)) example.add(new Option(name + '.bas' + (name === 'curves' ? ' · WASM' : ''), name));
example.onchange = () => {
    if (!example.value) return;
    if (!engineChosen) engine.value = example.value === 'curves' ? 'interpreter' : 'font';
    load(example.value + '.bas', examples[example.value]);
    example.value = '';
};
engine.onchange = () => {
    engineChosen = true;
    clear();
};
input.oninput = source.oninput = clear;
byId('vdu').onclick = () => {
    if (rawOutput) save(filename.replace(/\.[^.]*$/, '') + '.vdu', rawOutput, 'application/octet-stream');
};
source.onkeydown = event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        execute();
    }
};
button.disabled = false;
button.onclick = execute;
byId('open').onclick = () => byId('file').click();
byId('file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
        const data = sourceFromFileBytes(new Uint8Array(await file.arrayBuffer()));
        const text = decodeInterpreterSource(data, {filename: file.name});
        const name = data instanceof Uint8Array ? file.name.replace(/(\.bbc)?$/i, '.bas') : file.name;
        load(name, text.replace(/^\uFEFF/, ''));
    } catch (error) {
        clear();
        report(error.message, true);
    }
    event.target.value = '';
};
byId('save').onclick = () => save(filename, source.value);
byId('download').onclick = () => save(filename.replace(/\.[^.]*$/, '') + '.txt', result.textContent);
byId('encode').onclick = async () => {
    let program;
    try {
        program = (specialized() ? staticText : fontText)(source.value, filename, input.value);
    } catch (error) {
        report(error.message, true);
        return;
    }
    if (!program) return report('No instructions to copy.');
    try {
        await navigator.clipboard.writeText(program);
        report('Program copied. Paste on one unwrapped line and apply CrispBASIC Font.');
    } catch {
        save(filename.replace(/\.[^.]*$/, '') + '.font.txt', program);
        report('Saved the encoded program. Apply CrispBASIC Font to the whole line.');
    }
};
byId('copy').onclick = async () => {
    try {
        await navigator.clipboard.writeText(result.textContent);
        report('Output copied.');
    } catch {
        const selection = getSelection();
        selection.selectAllChildren(result);
        report('Output selected. Use Ctrl / ⌘ + C to copy.');
    }
};
if (location.hash === '#calculator') load('calculator.bas', calculator);
else if (location.hash === '#portions') load('portions.bas', portions);
else if (location.hash === '#solve') load('solve.bas', solve);
else if (location.hash === '#gcd') load('gcd.bas', gcd);
else if (location.hash === '#mix') load('mix.bas', mix);
else if (location.hash === '#q') load('q.bas', q);
else if (location.hash === '#chart') load('chart.bas', chart);
else if (location.hash === '#plot') load('plot.bas', plot);
else if (location.hash === '#orbits') load('orbits.bas', orbits);
else if (location.hash === '#ramps') load('ramps.bas', ramps);
else if (location.hash === '#dispatch') load('dispatch.bas', dispatch);
else if (location.hash === '#coins') load('coins.bas', coins);
else if (location.hash === '#lu') load('lu.bas', lu);
else if (location.hash === '#quadratic') load('quadratic.bas', quadratic);
else if (location.hash === '#cholesky') load('cholesky.bas', cholesky);
else if (location.hash === '#distance') load('distance.bas', distance);
else if (location.hash === '#vectors') load('vectors.bas', vectors);
else if (location.hash === '#palette') load('palette.bas', palette);
else if (location.hash === '#colours') load('colours.bas', colours);
else load('total.bas', total);
execute();
