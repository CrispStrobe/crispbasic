// SPDX-License-Identifier: BSD-3-Clause
// The document selection is BASIC data. Only fixed scripts run as AppleScript.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createWasmSession} from '../../src/wasm-session.mjs';
import {displayVDU} from './console.mjs';

export function normalizeSelection(text) {
    return text.replace(/\r\n?|\v|\u2028|\u2029/g, '\n')
        .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[\u00a0\u202f]/g, ' ');
}

export async function runSelection(text, {input = '', ask} = {}) {
    const source = normalizeSelection(text);
    if (!source.trim()) throw Error('Select one or more lines of BASIC first.');
    const chunks = [];
    const session = createWasmSession({
        workerURL: new URL('./worker.mjs', import.meta.url),
        moduleURL: new URL('./crispbasic.mjs', import.meta.url),
        timeoutMs: 30000, maxOutputBytes: 65536, sound: false,
        onEvent(event) {
            if (!ask) return;
            if (event.type === 'output') chunks.push(Buffer.from(event.bytes));
            if (event.type === 'input') {
                const prompt = displayVDU(Buffer.concat(chunks)).text.trimEnd().split('\n').at(-1);
                const reply = ask(prompt.slice(-240), event.method);
                session.writeInput(event.method === 'key' ? reply.slice(0, 1) || '\r' : reply + '\n');
            }
        }
    });
    try {
        const result = await session.run(source, {filename: 'selection.bas', input, interactive: !!ask});
        if (result.status !== 'completed' || result.exitCode !== 0) {
            const {line, message} = result.error ?? {};
            throw Error((line ? 'Line ' + line + ' · ' : '') + (message || result.status + ' (' + result.exitCode + ')'));
        }
        return result.output;
    } finally { await session.dispose(); }
}

function script(code, ...args) {
    return execFileSync('/usr/bin/osascript', ['-', ...args], {
        input: code, encoding: 'utf8', maxBuffer: 8 << 20, timeout: 35000
    }).replace(/\n$/, '');
}

export const readSelection = `
if application id "MSWD" is not running then error "Open a document and select the BASIC program."
tell application id "MSWD"
    if (count of documents) = 0 then error "Open a document and select the BASIC program."
    return content of text object of selection as text
end tell`;

export const showResult = `
on run argv
    tell application id "MSWD"
        set expectedText to item 1 of argv
        set resultDocument to make new document
        set content of text object of resultDocument to expectedText
        set name of font object of text object of resultDocument to "Courier New"
        set actualText to content of text object of resultDocument as text
        if id of actualText is not id of (expectedText & return) then error "The document changed while displaying the result. Run the program again."
        activate
    end tell
end run`;

async function main() {
    const bytes = await runSelection(script(readSelection), {ask: (prompt, method) =>
        script(`on run argv
            set reply to display dialog (item 1 of argv) default answer "" with title "CrispBASIC Font" giving up after 25
            if gave up of reply then error "Input timed out."
            return text returned of reply
        end run`, prompt || (method === 'key' ? 'Enter a character' : 'Enter a value'))});
    const {text} = displayVDU(bytes);
    if (!text) throw Error('The program produced no text. For graphics, use run.html.');
    // The text object supplies its own final paragraph mark.
    script(showResult, text.replace(/\n$/, '').replace(/\n/g, '\r'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
    main().catch(error => { console.error(error.message); process.exitCode = 1; });
