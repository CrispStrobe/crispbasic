/**
 * Prepare source for the CrispBASIC native loader without changing its dialect.
 * The loader receives Latin-1 bytes. Source positions refer to physical editor
 * lines, independently of the optional line numbers used by the interpreter.
 */

export const SOURCE_LIMITS = Object.freeze({
    encoding: 'latin1',
    minBasicLine: 1,
    maxBasicLine: 65279,
    maxLineBytes: 4096
});

/** A source-input problem, before the interpreter attempts to run the program. */
export class SourceError extends Error {
    constructor(message, {code = 'invalid-source', filename = 'main.bas', line = null, column = null} = {}) {
        const where = `${filename}${line === null ? '' : `:${line}`}${column === null ? '' : `:${column}`}`;
        super(`${where}: ${message}`);
        this.name = 'SourceError';
        this.code = code;
        this.filename = filename;
        this.line = line;
        this.column = column;
    }
}

/**
 * @param {string} source BBC BASIC source, either wholly numbered or unnumbered.
 * @param {{filename?: string}} [options]
 * @returns {{source: string, numberedSource: string,
 *   lines: {line: number, basicLine: number, text: string}[],
 *   sourceMap: Object<number, number>, filename: string}}
 *
 * CRLF and CR become LF and one initial Unicode BOM is removed. All other
 * source characters, including keyword case and indentation, are preserved.
 * A final newline terminates the last physical line; it is not another line.
 *
 * Unnumbered source receives sequential numbers, including blank lines.
 * Numbered source must use strictly increasing numbers in 1..65279. Its blank
 * separator lines are omitted from the interpreter input but still count in
 * editor positions. A leading decimal integer, with or without whitespace
 * before its statement, selects numbered syntax; we never guess that such a
 * prefix is an unnumbered expression and silently renumber it.
 *
 * `text` is the unchanged body after any explicit number, including whitespace
 * following that number. For unnumbered input it is the entire physical line.
 * `numberedSource` always ends in LF when it contains at least one line.
 *
 * The 4096-byte limit applies to each PREPARED line, including its decimal
 * number and separator. The interpreter separately enforces its 255-byte
 * tokenized record limit. Raw source length is not a token-length estimate:
 * long keywords may compress into single-byte tokens.
 */
export function prepareSource(source, {filename = 'main.bas'} = {}) {
    if (typeof filename !== 'string' || filename.length === 0 || /[\0\r\n]/.test(filename)) {
        throw new SourceError('filename must be a nonempty single-line string', {
            code: 'invalid-filename', filename: '<source>'
        });
    }
    const fail = (message, code, line = null, column = null) => {
        throw new SourceError(message, {code, filename, line, column});
    };
    if (typeof source !== 'string') fail('source must be a string', 'invalid-source-type');

    const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    // Scan the normalized text once and compute the editor position only on
    // failure. LF separates lines, while tabs and printable Latin-1 are valid.
    const invalid = normalized.search(/[^\x09\x0a\x20-\x7e\xa0-\xff]/);
    if (invalid !== -1) {
        let line = 1, start = 0;
        for (let end = normalized.indexOf('\n'); end !== -1 && end < invalid; end = normalized.indexOf('\n', start)) {
            line++;
            start = end + 1;
        }
        const code = normalized.codePointAt(invalid), column = invalid - start + 1;
        if (code > 255) {
            fail(`source must use Latin-1 characters; U+${code.toString(16).toUpperCase().padStart(4, '0')} is not supported`,
                'unsupported-character', line, column);
        }
        fail(`raw control byte 0x${code.toString(16).padStart(2, '0')} is not allowed in source`,
            'source-control-byte', line, column);
    }

    const physical = normalized === '' ? [] : normalized.split('\n');
    if (normalized.endsWith('\n')) physical.pop();

    const lines = [];
    let numbered, mixedLine;
    for (let index = 0; index < physical.length; index++) {
        const text = physical[index], line = index + 1;
        if (/^[ \t]*$/.test(text)) continue;
        if (/^[ \t]*[+-]\d/.test(text)) {
            fail('line numbers must be unsigned decimal integers', 'invalid-line-number', line);
        }
        const match = /^[ \t]*(\d+)(.*)$/.exec(text);
        if (match) {
            // E1 is a valid statement identifier in 10E1=7, not an exponent on 10.
            if (match[2].startsWith('.')) {
                fail('line numbers must be whole decimal integers', 'invalid-line-number', line);
            }
            const basicLine = Number(match[1]);
            if (!Number.isSafeInteger(basicLine) || basicLine < SOURCE_LIMITS.minBasicLine ||
                    basicLine > SOURCE_LIMITS.maxBasicLine) {
                fail(`line number must be in ${SOURCE_LIMITS.minBasicLine}..${SOURCE_LIMITS.maxBasicLine}`,
                    'line-number-range', line);
            }
            lines.push({line, basicLine, text: match[2]});
        }
        const hasNumber = match !== null;
        numbered ??= hasNumber;
        if (hasNumber !== numbered) mixedLine ??= line;
    }
    // A malformed explicit number takes precedence over mixed numbering.
    if (mixedLine !== undefined)
        fail('numbered and unnumbered source lines cannot be mixed', 'mixed-line-numbering', mixedLine);
    if (!numbered) {
        if (physical.length > SOURCE_LIMITS.maxBasicLine)
            fail(`unnumbered source may contain at most ${SOURCE_LIMITS.maxBasicLine} physical lines`,
                'too-many-lines', SOURCE_LIMITS.maxBasicLine + 1);
        for (let index = 0; index < physical.length; index++) {
            const line = index + 1;
            lines.push({line, basicLine: line, text: physical[index]});
        }
    }

    const sourceMap = {};
    const prepared = [];
    let previousNumber = 0;
    for (const {basicLine, line, text} of lines) {
        if (basicLine <= previousNumber) {
            fail('explicit line numbers must be unique and strictly increasing', 'line-number-order', line);
        }
        previousNumber = basicLine;
        const output = numbered ? `${basicLine}${text}` : `${basicLine} ${text}`;
        if (output.length > SOURCE_LIMITS.maxLineBytes) {
            fail(`prepared source line exceeds ${SOURCE_LIMITS.maxLineBytes} Latin-1 bytes including its number`,
                'source-line-too-long', line);
        }
        sourceMap[basicLine] = line;
        prepared.push(output);
    }

    return {
        source: normalized,
        numberedSource: prepared.length ? `${prepared.join('\n')}\n` : '',
        lines,
        sourceMap,
        filename
    };
}
