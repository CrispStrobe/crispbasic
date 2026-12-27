// SPDX-License-Identifier: BSD-3-Clause
// Exercise the actual offline interpreter option, including file input,
// program input and the browser's Save .vdu download. This does not measure
// the OpenType interpreter. Native comparison is opt-in for trusted inputs.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';
import {validateExternalManifest, classifyCorpusBytes} from '../../scripts/audit-external-corpus.mjs';
import {createNativeSession} from '../../src/native-session.mjs';

const [, , directory, label, flag] = process.argv;
if (!directory || !/^[a-z0-9_-]+$/i.test(label ?? '') || (flag && flag !== '--native'))
    throw Error('Usage: node audit-host.mjs CORPUS LABEL [--native]');
const root = realpathSync(directory);
const git = (...args) => execFileSync('git', ['-C',root,...args], {encoding: 'utf8'});
const hash = data => createHash('sha256').update(data).digest('hex');
function read(name) {
    const path = join(root, name);
    if (realpathSync(path) !== path) throw Error('Unexpected symlink in corpus');
    return readFileSync(path);
}
const manifest = read('qualification/corpus.json');
const {execution} = validateExternalManifest(JSON.parse(manifest), git('ls-files', '-z').split('\0').filter(Boolean));
if (!execution.length) throw Error('No execution cohort specified');
const editor = new URL('../../.build/basic-type/run.html', import.meta.url);
const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
const report = {revision: git('rev-parse', 'HEAD').trim(), manifest: hash(manifest), editor: hash(readFileSync(editor)),
    chromium: browser.version(), engine: 'Offline editor · Interpreter (WASM)', results: []};
try {
    const page = await browser.newPage({offline: true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(editor.href);
    await page.waitForFunction(() => !document.querySelector('#run').disabled);
    await page.selectOption('#engine', 'interpreter');
    for (const entry of execution) {
        const bytes = read(entry.path);
        const row = {path: entry.path, sha256: hash(bytes)};
        const input = entry.input ?? '';
        const file = classifyCorpusBytes(bytes);
        if (typeof file.source !== 'string') throw Error('Expected a plain-text execution candidate');
        let expected;
        if (entry.expectedText !== undefined) {
            expected = Buffer.from(entry.expectedText, 'latin1');
            row.reference = 'manifest';
        } else if (flag === '--native') {
            const session = createNativeSession({timeoutMs: 30000, maxOutputBytes: 65536});
            try {
                const reference = await session.run(file.source, {filename: entry.path, input});
                if (reference.status !== 'completed' || reference.exitCode !== 0) throw Error('Native reference failed for ' + entry.path);
                expected = Buffer.from(reference.output);
                row.reference = 'native';
            } finally { await session.dispose(); }
        }
        await page.locator('#file').setInputFiles({name: basename(entry.path), mimeType: 'text/plain', buffer: bytes});
        await page.waitForFunction(data => document.getElementById('name').textContent === data.name &&
            document.getElementById('source').value === data.source,
            {name: basename(entry.path), source: bytes.toString('utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')});
        await page.evaluate(value => {
            const el = document.getElementById('input');
            el.value = value;
            el.dispatchEvent(new Event('input'));
            document.getElementById('run').click();
        }, input);
        await page.waitForFunction(() => document.getElementById('run').textContent.includes('Run'), undefined,
            {timeout: 45000, polling: 20});
        row.status = await page.locator('#status').textContent();
        row.completed = await page.locator('#vdu').isEnabled() && !await page.locator('#status.error').count();
        if (row.completed) {
            const pending = page.waitForEvent('download');
            await page.locator('#vdu').click();
            const download = await pending;
            const actual = readFileSync(await download.path());
            await download.delete();
            // Chromium can drop the eleventh download in a one-second burst.
            await delay(110);
            row.bytes = actual.length;
            row.outputSha256 = hash(actual);
            row.graphicsPreview = await page.locator('#graphics').isVisible();
            if (expected !== undefined) {
                row.match = actual.equals(expected);
                if (!row.match) row.expectedSha256 = hash(expected);
            }
        }
        report.results.push(row);
        if (!row.completed || row.match === false) console.error(entry.path, row.status);
        if (report.results.length % 20 === 0) console.log(report.results.length + '/' + execution.length);
    }
    if (errors.length) throw Error(errors.join('\n'));
} finally { await browser.close(); }
const rows = report.results;
report.summary = {total: rows.length, completed: rows.filter(r => r.completed).length,
    manifestMatches: rows.filter(r => r.reference === 'manifest' && r.match).length,
    nativeMatches: rows.filter(r => r.reference === 'native' && r.match).length,
    unverified: rows.filter(r => !r.reference).length, mismatched: rows.filter(r => r.match === false).length};
const out = join(root, '.build');
mkdirSync(out, {recursive: true});
if (realpathSync(out) !== out) throw Error('Unexpected output directory');
writeFileSync(join(out, label + '.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx', mode: 0o600});
console.log(report.summary);
if (report.summary.completed !== rows.length || report.summary.mismatched) process.exitCode = 1;
