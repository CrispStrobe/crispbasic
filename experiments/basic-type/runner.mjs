// SPDX-License-Identifier: BSD-3-Clause
import {compileWord32} from './word32.mjs';
import {compileHofstadter} from './hofstadter.mjs';
import {compileChart, decodeChart} from './chart.mjs';
import {compileColourPlot, compilePlot, decodePlot} from './plot.mjs';
import {compileBitmap} from './bitmap.mjs';
import {compileTextTable} from './text-table.mjs';
import {compileCoins} from './coins.mjs';
import {compileLU} from './lu.mjs';
import {compileQuadratic} from './quadratic.mjs';
import {compileCholesky} from './cholesky.mjs';
import {compileDistance} from './distance.mjs';
import {compileClock} from './clock.mjs';
import {compileRPN} from './rpn.mjs';
import {bindInput} from './input.mjs';
import {compileTransforms} from './transforms.mjs';
import {compileDisplay} from './display.mjs';
import {compileLinear} from './linear.mjs';
import {compileRecurrences} from './recurrences.mjs';
import {compileSequences} from './sequences.mjs';
import {compileIndexedSearch} from './indexed-search.mjs';
import {compileMembership} from './membership.mjs';
import {compilePower} from './power.mjs';
import {compileSets} from './sets.mjs';
import {compileTokens} from './tokens.mjs';
import {compileExchange} from './exchange.mjs';
import {encodeExchange} from './vector.mjs';
import {compileRanks} from './ranks.mjs';
import {compileLists} from './compare-lists.mjs';
import {compileScan} from './scans.mjs';
import {compileSwitches} from './switches.mjs';
import {lowerGrid} from './lower.mjs';
import {booleanFields} from './boolean-fields.mjs';
import {compileWide, isWide} from './wide.mjs';
import * as hb from 'harfbuzzjs';
import {parseCompilerSource} from '../../src/compiler/index.mjs';
import {formatFields, printItems} from './print.mjs';
import {fieldLoops, combineFields} from './fixed-fields.mjs';
import {prepareLayout} from './prepare.mjs';
import target from './target.json' with {type: 'json'};

const {registers, separator, maxValue, comparisons, ifDepth, rows, columns} = target;

// The ordinary compiler preserves runtime arithmetic and control flow.
// Static specialization is requested separately and labelled in every host.
export function compileGrid(source, filename = 'main.bas', {specialize = false, input = ''} = {}) {
    const parsed = parseCompilerSource(source, {filename});
    const strokes = compileColourPlot(parsed, refuse);
    if (strokes) return {...strokes, filename};
    let lowered;
    if (specialize) {
        // Closed drawings already lower to concrete display instructions.
        const drawing = compilePlot(parsed) ?? compileChart(parsed) ?? compileBitmap(parsed) ?? compileDisplay(parsed);
        if (['chart', 'plot', 'bitmap', 'ramps', 'colour'].includes(drawing?.mode))
            return {...drawing, filename};
        if (parsed.main.some(s => s.kind === 'input')) bindInput(parsed, input, refuse);
        lowered = prepareLayout(parsed, refuse);
    } else {
        if (!isWide(source)) {
            const bound = bindInput(parsed, input, refuse);
            if (bound) return {...bound, filename};
            const exchange = compileExchange(parsed);
            if (exchange) return encodeExchange(exchange, filename);
            const fused = compileWord32(parsed) ?? compileHofstadter(parsed) ?? compileChart(parsed) ?? compilePlot(parsed) ?? compileBitmap(parsed) ?? compileTextTable(parsed) ?? compileCoins(parsed) ?? compileLU(parsed) ?? compileQuadratic(parsed) ?? compileCholesky(parsed) ?? compileDistance(parsed) ?? compileClock(parsed) ?? compileRPN(parsed) ?? compileTransforms(parsed) ?? compileDisplay(parsed) ?? compileSwitches(parsed, filename) ?? compileScan(parsed) ??
                compileRanks(parsed) ?? compileLists(parsed, filename) ?? compileIndexedSearch(parsed, filename) ??
                compileTokens(parsed, filename) ?? compileSets(parsed) ?? compilePower(parsed, filename) ??
                compileMembership(parsed, filename) ?? compileLinear(parsed, filename) ??
                compileRecurrences(parsed, filename) ?? compileSequences(parsed, filename);
            if (fused) return {...fused, filename, needsScreen: false};
        }
        const booleanLayout = !isWide(source) && booleanFields(parsed.main, parsed.parser.definitions, columns);
        if (booleanLayout) lowered = {main: booleanLayout};
        else lowered = lowerGrid(parsed.main, parsed.parser.definitions, filename, isWide(source));
        if (!booleanLayout) {
            const fields = fieldLoops(lowered.main, refuse);
            lowered.main = formatFields(fields, refuse);
            if (fields.some(s => s.variable?.name === '@%'))
                lowered.main = combineFields(lowered.main);
        }
    }
    const {main, wide, textSpecialized, specialized} = lowered;
    if (wide) return {...compileWide(main, filename), textSpecialized, specialized};
    const names = new Map();
    const counters = new Set();
    let initialized = new Set();
    let needsScreen = false;
    const lines = [];
    const instructions = [];
    function refuse(node, message) {
        const {line = 1, column = 1} = node?.t ?? {};
        const error = new Error([filename, line, column].join(':') + ': ' + message);
        error.construct = [node?.kind, node?.op ?? (node?.kind === 'builtin' ? node.name : '')].filter(Boolean).join(' ');
        throw error;
    }
    function emit(text, line) {
        lines.push(line);
        instructions.push(text);
    }
    function slot(variable, define = false) {
        const {name, indices} = variable;
        if (indices || (typeof name !== 'symbol' && !/^[a-zA-Z_][a-zA-Z_0-9]*%?$/.test(name)))
            refuse(variable, 'CrispBASIC Font requires a scalar numeric variable');
        if (define) initialized.add(name);
        else if (!initialized.has(name)) refuse(variable, `Assign ${name} before using it`);
        if (!names.has(name)) {
            if (names.size === registers.length) refuse(variable, 'CrispBASIC Font has ten registers');
            names.set(name, registers[names.size]);
        }
        return names.get(name);
    }

    // Reserve variables from the left and scratch registers from the right.
    // Materialize nested operations to preserve the parser's precedence.
    let scratch;
    function temporary(node, message) {
        if (scratch <= names.size) refuse(node, message);
        return registers[--scratch];
    }
    function stringSlot(v) {
        if (!initialized.has(v.name)) refuse(v, 'Assign ' + v.name + ' before using it');
        return 'A$';
    }
    function writeString(s) {
        let v = s.value;
        const append = v.kind === 'binary' && v.op === '+' && v.left.kind === 'runtime-string';
        if (append) {
            stringSlot(v.left);
            v = v.right;
        }
        let prefix = append ? 'A$+=' : 'A$=';
        if (v.kind === 'builtin' && v.name === 'CHR$') {
            emit(prefix + 'CHR$' + expression(v.args[0]), s.t.line);
        } else if (v.kind === 'string') {
            if (/[^ -~£]/.test(v.value)) refuse(v, 'Use printable ASCII or £');
            if (!append && !v.value) emit('A$=""', s.t.line);
            for (const ch of v.value) {
                emit(prefix + (ch === '"' ? 'CHR$34' : '"' + ch + '"'), s.t.line);
                prefix = 'A$+=';
            }
        } else refuse(s, 'Runtime strings support setting or appending printable text and CHR$');
        initialized.add(s.variable.name);
    }
    function expression(node, nested = false) {
        if (node.kind === 'builtin' && node.name === 'LEN' && node.args[0]?.kind === 'runtime-string')
            return 'LEN(' + stringSlot(node.args[0]) + ')';
        if (node.kind === 'variable') return slot(node);
        if (node.kind === 'number' && /^\d+$/.test(node.value) && Number(node.value) <= maxValue)
            return String(Number(node.value));
        // Reuse a computed base for each factor. Multiplication and
        // overflow checks still execute in the font.
        if (node.kind === 'binary' && node.op === '^' && node.right.kind === 'number' &&
            /^[1-8]$/.test(node.right.value)) {
            const base = expression(node.left, true);
            let power = base;
            for (let i = 1; i < +node.right.value; i++) {
                power += '*' + base;
                if (!nested && i === +node.right.value - 1) break;
                const temp = temporary(node, 'No spare register for this power');
                emit(temp + '=' + power, node.t.line);
                power = temp;
            }
            return power;
        }
        if (node.kind !== 'binary' || !['+', '-', '*', 'DIV', 'MOD'].includes(node.op))
            refuse(node, `CrispBASIC Font accepts integers 0–${maxValue}, variables and +, -, *, DIV or MOD`);
        const op = node.op.length > 1 ? ' ' + node.op + ' ' : node.op;
        const text = expression(node.left, true) + op + expression(node.right, true);
        if (!nested) return text;
        const temp = temporary(node, 'No spare register for this expression');
        emit(temp + '=' + text, node.t.line);
        return temp;
    }

    function branch(s, condition, yes, no, depth) {
        if (depth >= ifDepth) refuse(s, `CrispBASIC Font supports ${ifDepth} nested IF levels`);
        const test = condition.kind === 'binary' && Object.hasOwn(comparisons, condition.op)
            ? expression(condition.left, true) + condition.op + expression(condition.right, true)
            : expression(condition, true) + '<>0';
        emit('IF ' + test + ' THEN', s.t.line);
        const before = new Set(initialized);
        statements(yes, depth + 1);
        const thenAssigned = initialized;
        initialized = before;
        if (no.length) {
            emit('ELSE', s.t.line);
            statements(no, depth + 1);
        }
        // Both paths share the register map, but only names assigned along
        // both paths can be read after the join.
        for (const name of initialized) if (!thenAssigned.has(name)) initialized.delete(name);
        emit('ENDIF', s.t.line);
    }

    function statements(body, depth = 0) {
        for (const s of body) {
            scratch = registers.length;
            switch (s.kind) {
            case 'noop': break;
            case 'assign': {
                if (s.op !== '=') refuse(s, 'CrispBASIC Font assignments use =');
                if (s.variable.kind === 'runtime-string') {
                    writeString(s);
                    break;
                }
                const value = expression(s.value);
                emit(slot(s.variable, true) + '=' + value, s.t.line);
                break;
            }
            case 'if':
                branch(s, s.condition, s.yes, s.no, depth);
                break;
            case 'inline-if': {
                const [[guard, ...yes], ...rest] = s.clauses;
                const no = rest[0]?.[0]?.kind === 'inline-if-guard'
                    ? [{...s, clauses: rest}] : rest[0] ?? [];
                branch(s, guard.condition, yes, no, depth);
                break;
            }
            case 'error':
                // Reaching an explicit error must stop the font. The bad
                // token deliberately triggers its ordinary error path.
                if (!depth || s.code.kind !== 'number' || s.value?.kind !== 'string') refuse(s, 'Unsupported ERROR');
                emit('ERR', s.t.line);
                break;
            case 'vdu-bytes':
                if (s.bytes.length !== 1 || s.bytes[0] !== 12) refuse(s, 'CrispBASIC Font supports CLS');
                // Clearing a fresh screen has no effect on glyph placement.
                // Keep the command for exact VDU output.
                if (instructions.length) needsScreen = true;
                emit('CLS', s.t.line);
                break;
            case 'print': {
                const {values, hold} = printItems(s, refuse);
                const items = values.map(item => {
                    if (item.kind === 'tab') {
                        if (item.args.length !== 2) refuse(s, 'Use TAB(column,row)');
                        needsScreen = true;
                        return 'TAB ' + item.args.map(arg => expression(arg, true)).join(',');
                    }
                    if (item.kind !== 'value') refuse(s, 'Separate PRINT items with semicolons');
                    if (item.value.kind === 'runtime-string') return stringSlot(item.value);
                    if (item.value.kind === 'builtin' && item.value.name === 'CHR$')
                        return 'CHR$' + expression(item.value.args[0]);
                    if (item.value.kind !== 'string') return (item.field ? ',' : '') + expression(item.value);
                    if (/[^ -~£]/.test(item.value.value))
                        refuse(item.value, 'Use printable ASCII or £');
                    return item.value.value.split('"').map(part => part ? '"' + part + '"' : '')
                        .join(';CHR$34;').replace(/^;|;$/g, '');
                }).filter(Boolean);
                // Empty literals leave no glyphs. Only a source-level trailing
                // semicolon should suppress the newline in PRINT "abc";"".
                emit('PRINT ' + items.join(';') + (hold ? ';' : ''), s.t.line);
                break;
            }
            case 'for': {
                if (s.step.kind !== 'number' || s.step.value !== '1') refuse(s, 'CrispBASIC Font supports STEP 1');
                if (s.end.kind === 'number' && Number(s.end.value) === maxValue)
                    refuse(s.end, 'The counter must fit after NEXT increments it');
                const start = expression(s.start, true);
                const end = expression(s.end, true);
                const counter = slot(s.variable, true);
                if (counters.has(counter)) refuse(s, 'Use a different counter for each active loop');
                counters.add(counter);
                emit(`FOR ${counter}=${start} TO ${end}`, s.t.line);
                statements(s.body, depth);
                counters.delete(counter);
                emit('NEXT ' + counter, s.nextLine);
                break;
            }
            case 'end': emit('END', s.t.line); break;
            default: refuse(s, `Unsupported font statement (${s.kind})`);
            }
        }
    }
    statements(main);
    return {program: instructions.join(separator), lines, filename, needsScreen, textSpecialized, specialized};
}

// The grun feature shares the standalone font's execution lookups. Its
// status glyph remains in the buffer, separating output from machine state.
const features = [new hb.Feature('rlig', 0), new hb.Feature('grun', 1)];
const {steps, maxBatches, stateBase} = target;

export function createExecution(bytes, {vdu = false, emitGrid = false, batchLimit = maxBatches, specialize = false, onCompile, onColour} = {}) {
    if (!Number.isInteger(batchLimit) || batchLimit < 1 || batchLimit > maxBatches)
        throw new RangeError(`Batch limit must be between 1 and ${maxBatches}`);
    const font = new hb.Font(new hb.Face(new hb.Blob(Uint8Array.from(bytes).buffer)));
    function shape(program, state) {
        const buffer = new hb.Buffer();
        if (state) buffer.addCodePoints(state);
        else buffer.addText(program);
        buffer.guessSegmentProperties();
        // Preflight a font export using the same single rlig run as a
        // standalone renderer, independent of the runner's batch size.
        hb.shape(font, buffer, emitGrid ? [] : features);
        return buffer.getGlyphInfosAndPositions().map(({codepoint, xAdvance, xOffset, yOffset}) =>
            ({id: codepoint, name: font.glyphName(codepoint), xAdvance, xOffset, yOffset}));
    }

    // Each next() runs exactly one shaping pass. Yield between passes so
    // the editor can accept Stop and edits without sharing mutable state.
    return function* execute(source, filename, input) {
        const {program, lines, wide, mode, needsScreen, filename: file} = compileGrid(source, filename, {specialize, input});
        onCompile?.(!!wide, mode);
        if (emitGrid && needsScreen)
            throw new Error('Mid-program CLS and TAB need the runner. Use Copy in the output pane for this program.');
        if (!program) return vdu ? new Uint8Array() : '';
        const output = [];
        let state;
        for (let batch = 1; ; batch++) {
            // Retired marks have no ink and carry no state between batches.
            const glyphs = shape(program, state).filter(g => g.name !== 'erased');
            if (mode === 'exchange' && glyphs.some(g => g.name === 'exchangeBusy' || g.name === 'exchangeError'))
                throw new Error(file + ': invalid exchange stream or instruction limit exceeded');
            if (wide && glyphs.some(g => g.name === 'wideError')) {
                // A fused count instruction includes the matching NEXT.
                let pc = 0;
                for (const {name} of glyphs) {
                    if (name.startsWith('pc')) break;
                    if (name.startsWith('opCount')) pc += 2;
                    else if (name.startsWith('op') || name === 'wideFrame' || name === 'wideInner' || name === 'wideDead') pc++;
                }
                throw new Error(`${file}:${lines[pc] ?? 1}: WIDE arithmetic outside ±${target.wideMax} or invalid instruction`);
            }
            const failed = glyphs.findIndex(g => g.name === 'fail');
            if (failed >= 0) {
                const pc = glyphs.slice(0, failed).filter(g => ['dEol', 'anchor'].includes(g.name)).length;
                throw new Error(`${file}:${lines[pc]}: arithmetic outside 0–${maxValue}, invalid cursor or invalid instruction`);
            }
            const marker = glyphs.findIndex(g => g.name === 'tail' || g.name === 'busy' || g.name === 'wideBusy');
            if (emitGrid && marker < 0)
                throw new Error(`${file}: standalone font could not finish within ${wide ? target.wideSteps : target.standaloneSteps} steps or shaping limits`);
            if (marker < 0 && wide)
                throw new Error(`${file}: WIDE reached the text shaper's work limit`);
            if (marker < 0) throw new Error('CrispBASIC Font did not return a valid execution state');
            if (mode === 'chart' || mode === 'plot' || mode === 'strokes' || mode === 'ramps' || mode === 'bitmap') {
                const decode = mode === 'chart' ? decodeChart : (mode === 'plot' || mode === 'strokes') ? decodePlot : mode === 'bitmap' ? decodeBitmap : decodeRamps;
                const bytes = decode(glyphs.slice(0, marker));
                onColour?.(bytes);
                return vdu ? bytes : emitGrid ? program : '';
            }
            decodeVDU(glyphs.slice(0, marker), output);
            if (glyphs[marker].name === 'tail') {
                if (mode === 'colour') onColour?.(Uint8Array.from(output));
                if (vdu && !emitGrid) return Uint8Array.from(output);
                const text = screenText(output);
                if (vdu) return Uint8Array.from(output);
                return emitGrid ? program : text;
            }
            if (batch >= batchLimit)
                throw new Error(`${file}: CrispBASIC Font exceeded ${batchLimit * steps} steps`);

            // The font reopens its output queue at stateBase. Carry only
            // the untouched glyph suffix, including partially drained PRINTs.
            state = [wide ? stateBase + font.glyphFromName('wideResume') : stateBase];
            for (let i = marker + 1; i < glyphs.length; i++) {
                const id = glyphs[i].id;
                if (font.nominalGlyph(stateBase + id) !== id)
                    throw new Error('CrispBASIC Font returned an invalid continuation');
                state.push(stateBase + id);
            }
            yield batch * steps;
        }
    };
}

export function createRunner(bytes, options) {
    const execute = createExecution(bytes, options);
    return (source, filename, input) => {
        const session = execute(source, filename, input);
        let result;
        do result = session.next(); while (!result.done);
        return result.value;
    };
}

// Only positioning data determines the plotted coordinates. Preserve
// repeated pixels because each call has its own palette and drawing bytes.
function decodeBitmap(glyphs) {
    const bytes = [23, 22, 200, 0, 200, 0, 8, 16, 16, 128];
    if (glyphs[0]?.name !== 'bitmapMode') throw Error('Missing bitmap canvas');
    for (const {name, xOffset, yOffset, xAdvance} of glyphs) {
        if (xAdvance) throw Error('Unexpected bitmap advance');
        const ink = /^bitmapInk([0-7])$/.exec(name);
        if (!ink) {
            if (xOffset || yOffset || !/^bitmap(Mode|Pen[0-7]|(Field|Seed)[0-3]V\d+|[XY]\d+)$/.test(name))
                throw Error('Invalid bitmap instruction');
            continue;
        }
        const x = xOffset / 25, y = 398 + yOffset / 25;
        if (x < 0 || y < 0 || x > 398 || y > 398 || x % 2 || y % 2)
            throw Error('Pixel outside the bitmap');
        const rgb = [1, 2, 4].map(bit => +ink[1] & bit ? 255 : 0);
        const point = [x & 255, x >> 8, y & 255, y >> 8];
        bytes.push(19, 1, 16, ...rgb, 18, 0, 1, 25, 4, ...point, 25, 5, ...point);
    }
    if (bytes.length === 10) throw Error('No bitmap pixels');
    return Uint8Array.from(bytes);
}

// Read the actual rectangle colours and advances chosen by OpenType.
// One graphics unit spans 25 font units at the reference display size.
export function decodeRamps(glyphs) {
    const bytes = [22, 8, 18, 0, 1];
    let row = 0, x = 0;
    for (const [i, {name, xAdvance, yOffset}] of glyphs.entries()) {
        if (yOffset) throw Error('Unexpected graphics offset');
        if (!i && name === 'rampMode' && !xAdvance) continue;
        if (name === 'rampReturn' && x === 1280 && xAdvance === -32000) {
            row++;
            x = 0;
            continue;
        }
        const rect = /^bar(\d+)W(\d+)G(\d+)$/.exec(name);
        const width = xAdvance / 25;
        if (!i || !rect || row !== +rect[1] || xAdvance !== +rect[2] || x + width > 1280)
            throw Error('Invalid font rectangle');
        const grey = +rect[3];
        bytes.push(19, 1, 16, grey, grey, grey, 25, 4, x & 255, x >> 8, 0, 3 - row,
            25, 97, width & 255, width >> 8, 0, 1);
        x += width;
    }
    if (row !== 4 || x) throw Error('Incomplete graphics output');
    return Uint8Array.from(bytes);
}

// Keep the same byte stream as the native text VDU. In particular, TAB
// coordinates are bytes, even when they happen to be control characters.
function decodeVDU(glyphs, bytes) {
    let row = 0, column = 0;
    let ink, paper, pendingPaper = false, pendingTab = false;
    for (const {name, xAdvance, yOffset} of glyphs) {
        const colour = /^colour(\d+)$/.exec(name);
        const background = /^bg(\d+)R(\d+)$/.exec(name);
        const foreground = /^ink(\d+)C(\d+)$/.exec(name);
        const vertical = /^cursorY(\d+)$/.exec(name);
        const horizontal = /^tabAdvance([23])_(\d+)$/.exec(name);
        if (pendingPaper && !foreground || pendingTab && !vertical)
            throw new Error('Incomplete coloured cell or TAB');
        const cell = /^R(\d+)C(\d+)$/.exec(name);
        const cursor = /^paper([XY])(\d+)$/.exec(name);
        if (name === 'colourMode8' && !xAdvance && !bytes.length) {
            bytes.push(22, 8);
            ink = 15;
        } else if (colour && !xAdvance) {
            const value = +colour[1];
            if (value >= 128) paper = value - 128;
            else ink = value;
            bytes.push(17, value);
        } else if (background && +background[1] === paper && +background[2] === row &&
                   !xAdvance && yOffset === -1000 * row) {
            pendingPaper = true;
        } else if (foreground && pendingPaper && +foreground[1] === ink && xAdvance === 600 && yOffset === -1000 * row) {
            pendingPaper = false;
            bytes.push(+foreground[2]);
            column++;
        } else if (horizontal && !column && xAdvance === 600 * horizontal[1] * horizontal[2]) {
            column = xAdvance / 600;
            pendingTab = true;
        } else if (vertical && pendingTab && !xAdvance) {
            row = +vertical[1];
            bytes.push(31, column, row);
            pendingTab = false;
        } else if (cell) {
            if (+cell[1] !== (row < rows ? row : 0) || xAdvance !== 600)
                throw new Error('Invalid character position');
            bytes.push(+cell[2]);
            column++;
        } else if (/^cr\d+$/.test(name)) {
            if (xAdvance !== -600 * Math.min(columns, column))
                throw new Error('Invalid carriage return');
            bytes.push(13, 10);
            row++;
            column = 0;
        } else if (cursor) {
            if (cursor[1] === 'X') bytes.push(31);
            bytes.push(+cursor[2]);
        } else if (name === 'paperCls') {
            bytes.push(12);
        } else {
            throw new Error('Incomplete CrispBASIC Font output');
        }
    }
    if (pendingPaper || pendingTab) throw new Error('Incomplete coloured cell or TAB');
}

// Replay only the text controls emitted by CrispBASIC Font. Overwriting a cell leaves
// the rest of the line intact, including spaces printed by the program.
export function screenText(bytes) {
    const screen = [];
    let x = 0, y = 0;
    for (let i = 0; i < bytes.length; i++) {
        const value = bytes[i];
        switch (value) {
        case 22:
            if (i !== 0 || bytes[++i] !== 8) throw new Error('Unsupported screen mode');
            break;
        case 17:
            i++;
            break;
        case 31:
            x = bytes[++i];
            y = bytes[++i];
            break;
        case 12:
            screen.length = 0;
            x = y = 0;
            break;
        case 13:
            x = 0;
            break;
        case 10:
            // A final empty PRINT after the last visible row adds a CRLF
            // to the transcript without placing another glyph on screen.
            if (++y > rows && !(y === rows + 1 && i === bytes.length - 1 && bytes[i - 1] === 13))
                throw new Error('Screen overflow');
            screen[y] ??= '';
            break;
        default: {
            if (y >= rows || x >= columns) throw new Error(`Output exceeds the ${columns} × ${rows} screen`);
            const line = (screen[y] ?? '').padEnd(x);
            screen[y] = line.slice(0, x) + String.fromCharCode(value) + line.slice(x + 1);
            x++;
        }
        }
    }
    return screen.join('\n');
}
