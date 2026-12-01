#!/usr/bin/env node
// SPDX-License-Identifier: BSD-3-Clause
// Prepare an ephemeral keychain on a manually selected hosted macOS runner.
// Credentials are never written to command receipts, output, or artifacts.
import {randomBytes} from 'node:crypto';
import {appendFile, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {macOSSigningConfiguration, runMacOSSigningTool} from '../../src/sdl-macos-signing.mjs';

if (process.platform !== 'darwin') throw new Error('Distribution keychains require macOS');
const statePath = resolve('.build/macos-signing-state.json');
const temporary = resolve(process.env.RUNNER_TEMP || '');
if (!process.env.RUNNER_TEMP) throw new Error('RUNNER_TEMP is required');
const security = args => runMacOSSigningTool('/usr/bin/security', args);

async function cleanup() {
    let state;
    try { state = JSON.parse(await readFile(statePath, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if (dirname(state.keychain) !== temporary || !/^crispbasic-sign-[0-9a-f]{16}\.keychain-db$/.test(basename(state.keychain)) ||
        !Array.isArray(state.previousKeychains) || state.previousKeychains.some(path => typeof path !== 'string'))
        throw new Error('Unexpected distribution keychain cleanup state');
    let failure, deleted = false;
    try { security(['list-keychains', '-d', 'user', '-s', ...state.previousKeychains]); }
    catch (error) { failure = error; }
    try { security(['delete-keychain', state.keychain]); deleted = true; }
    catch (error) { failure ??= error; }
    if (deleted) await rm(statePath);
    if (failure) throw failure;
}

if (process.argv[2] === '--cleanup') {
    await cleanup();
} else {
    if (process.argv.length !== 2) throw new Error('Unexpected distribution setup argument');
    const config = macOSSigningConfiguration({identity: process.env.CRISP_BASIC_MACOS_SIGN_IDENTITY});
    if (config.mode !== 'developer-id') throw new Error('Configure MACOS_SIGN_IDENTITY for Developer ID distribution');
    const required = ['MACOS_CERTIFICATE_BASE64', 'MACOS_CERTIFICATE_PASSWORD', 'GITHUB_ENV'];
    const notarize = process.env.CRISP_BASIC_NOTARIZE === '1';
    if (notarize) required.push('MACOS_NOTARY_APPLE_ID', 'MACOS_NOTARY_TEAM_ID', 'MACOS_NOTARY_APP_PASSWORD');
    for (const name of required) if (!process.env[name]) throw new Error(`Missing distribution configuration: ${name}`);
    if (notarize && !/^[A-Z0-9]{10}$/.test(process.env.MACOS_NOTARY_TEAM_ID)) throw new Error('Invalid notarization team ID');
    const certificateBytes = Buffer.from(process.env.MACOS_CERTIFICATE_BASE64, 'base64');
    if (!certificateBytes.length || certificateBytes.length > 1024 * 1024) throw new Error('Invalid distribution certificate size');
    const keychain = join(temporary, `crispbasic-sign-${randomBytes(8).toString('hex')}.keychain-db`);
    const certificate = keychain + '.p12', password = randomBytes(32).toString('hex');
    const previous = security(['list-keychains', '-d', 'user']).stdout.toString('utf8');
    const previousKeychains = [...previous.matchAll(/"([^"\r\n]+)"/g)].map(match => match[1]);
    await mkdir(dirname(statePath), {recursive: true});
    let created = false, stateWritten = false, setupFailure;
    try {
        await writeFile(certificate, certificateBytes, {flag: 'wx', mode: 0o600});
        security(['create-keychain', '-p', password, keychain]);
        created = true;
        await writeFile(statePath, JSON.stringify({keychain, previousKeychains}), {flag: 'wx', mode: 0o600});
        stateWritten = true;
        security(['set-keychain-settings', '-lut', '3600', keychain]);
        security(['unlock-keychain', '-p', password, keychain]);
        security(['import', certificate, '-P', process.env.MACOS_CERTIFICATE_PASSWORD, '-k', keychain,
            '-T', '/usr/bin/codesign', '-T', '/usr/bin/security']);
        security(['set-key-partition-list', '-S', 'apple-tool:,apple:,codesign:', '-s', '-k', password, keychain]);
        security(['list-keychains', '-d', 'user', '-s', ...previousKeychains, keychain]);
        const environment = [`CRISP_BASIC_MACOS_SIGN_KEYCHAIN=${keychain}`];
        if (notarize) {
            const profile = 'crispbasic-distribution';
            runMacOSSigningTool('/usr/bin/xcrun', ['notarytool', 'store-credentials', profile, '--keychain', keychain,
                '--apple-id', process.env.MACOS_NOTARY_APPLE_ID, '--team-id', process.env.MACOS_NOTARY_TEAM_ID,
                '--password', process.env.MACOS_NOTARY_APP_PASSWORD]);
            environment.push(`CRISP_BASIC_MACOS_NOTARIZE_PROFILE=${profile}`, `CRISP_BASIC_MACOS_NOTARIZE_KEYCHAIN=${keychain}`);
        }
        await appendFile(process.env.GITHUB_ENV, environment.join('\n') + '\n');
    } catch (error) {
        setupFailure = error;
        // A state-file failure must still remove this newly created keychain,
        // without following an older run's state or obscuring the setup error.
        const failures = [];
        let deleted = false;
        if (created) {
            try { security(['list-keychains', '-d', 'user', '-s', ...previousKeychains]); }
            catch { failures.push('restoring the search list'); }
            try { security(['delete-keychain', keychain]); deleted = true; }
            catch { failures.push('deleting the temporary keychain'); }
        }
        if (stateWritten && deleted) {
            try { await rm(statePath); }
            catch { failures.push('removing the cleanup state'); }
        }
        if (failures.length) error.message += `; cleanup also failed while ${failures.join(' and ')}`;
        throw error;
    } finally {
        certificateBytes.fill(0);
        try { await rm(certificate, {force: true}); }
        catch {
            if (setupFailure) setupFailure.message += '; removing the temporary certificate also failed';
            else throw new Error('Removing the temporary distribution certificate failed');
        }
    }
}
