import {createHash, randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {chmod, link, mkdir, readFile, realpath, rename, unlink, writeFile} from 'node:fs/promises';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareSource, SourceError} from './source.mjs';
import {hostSDLTarget, sdlNativeTarget, verifySDLNativeBinary} from '../scripts/sdl-native-targets.mjs';
import {createMacAppZipChunks, withSignedMacAppDistribution} from './sdl-app-zip.mjs';
import {macOSSigningConfiguration} from './sdl-macos-signing.mjs';
import {createBundlePathIndex, isFileWithinDirectory} from './bundle-paths.mjs';
import {readBundleFile} from './bundle-file.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const magic = Buffer.alloc(16); magic.write('CRISPSDLBNDL1');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const maximum = 512 * 1024 * 1024;
const archiveEntryHeader = 16;
export function validateSDLAssetPath(path, {windows = false} = {}) {
    if (typeof path !== 'string' || !path || Buffer.byteLength(path) > 1000 ||
        /[\\\x00-\x1f\x7f]/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) {
        throw new Error('SDL asset paths must be relative file paths without empty, dot, parent, or control segments');
    }
    if (windows && path.split('/').some(part => /[<>:"|?*]/.test(part) || /[ .]$/.test(part) ||
        /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part))) {
        throw new Error('SDL Windows asset paths must avoid reserved device names, trailing dots/spaces and forbidden characters');
    }
    return path;
}
function archive(entries) {
    if (entries.length > 10000) throw new Error('Full SDL archive exceeds 10000 files');
    const count = Buffer.alloc(4); count.writeUInt32LE(entries.length);
    const chunks = [count]; let total = 4;
    for (const entry of entries) {
        const path = Buffer.from(validateSDLAssetPath(entry.path)), header = Buffer.alloc(archiveEntryHeader);
        header.writeUInt32LE(path.length); header.writeUInt32LE(entry.executable ? 0o700 : 0o600, 4);
        header.writeBigUInt64LE(BigInt(entry.bytes.length), 8);
        total += archiveEntryHeader + path.length + entry.bytes.length;
        if (total > maximum) throw new Error('Full SDL bundle payload exceeds 512 MiB');
        chunks.push(header, path, entry.bytes);
    }
    return {chunks, size: total};
}
async function canonical(path) {
    try { return await realpath(path); }
    catch (error) { if (error.code === 'ENOENT') return resolve(path); throw error; }
}
/** Package the full SDL host as a native executable or relocatable macOS app.
 * Receipts and hashes are mandatory; resources are addressed through @dir$.
 */
export async function bundleSDL(source, options = {}) {
    const filename = options.filename ?? 'main.bas';
    const prepared = prepareSource(source, {filename}), program = Buffer.from(prepared.numberedSource, 'latin1');
    if (program.length > 4 * 1024 * 1024) throw new SourceError('prepared source exceeds 4 MiB', {filename, code: 'source-too-large'});
    return packageSDLApplication({program, sourceMap: prepared.sourceMap}, options);
}

// Shared package writer. The dedicated IDE entry verifies its locked stage
// before selecting an existing binary program in the runtime closure.
export async function packageSDLApplication(application, {
    filename = 'main.bas', output, target = hostSDLTarget(), runtimePack,
    title = basename(filename), assets = [], overwrite = false, macosSigning
} = {}) {
    const configuration = sdlNativeTarget(target);
    if (configuration.platform !== 'darwin' && macosSigning !== undefined) throw new Error('macosSigning requires a macOS SDL target');
    const signing = configuration.platform === 'darwin' ? macOSSigningConfiguration(macosSigning) : null;
    if (signing?.mode === 'developer-id' && process.platform !== 'darwin') throw new Error('Developer ID signing and notarization require macOS');
    const validatePath = path => validateSDLAssetPath(path, {windows: configuration.platform === 'win32'});
    if (typeof overwrite !== 'boolean') throw new TypeError('overwrite must be boolean');
    if (typeof title !== 'string' || !title || title.includes('\0')) throw new TypeError('title must be a nonempty string');
    if (!Array.isArray(assets)) throw new TypeError('assets must be an array of {source,path}');
    const {program: input, sourceMap, runtimeEntry, ideResources, expectedReceiptSha256} = application;
    if (!(input instanceof Uint8Array) || input.length > 4 * 1024 * 1024) throw new TypeError('Invalid SDL application bytes');
    const program = Buffer.from(input);
    if (runtimeEntry !== undefined) validatePath(runtimeEntry);
    const pack = resolve(runtimePack ?? join(root, '.build/sdl/native', target, 'runtime'));
    const packRoot = await canonical(pack);
    const receiptPath = await canonical(join(packRoot, 'runtime.json'));
    const packFile = async (path, description) => {
        const input = await canonical(join(packRoot, path));
        if (!isFileWithinDirectory(packRoot, input)) throw new Error(description + ' escapes runtime pack');
        return input;
    };
    const destination = resolve(output ?? join(dirname(filename), basename(filename, extname(filename)) + configuration.extension));
    const initialDestination = await canonical(destination);
    const inputs = new Set();
    const outputAlias = () => new Error('Bundle output must differ from source, runtime, and asset inputs');
    const rememberInput = input => {
        if (input === initialDestination) throw outputAlias();
        inputs.add(input);
        return input;
    };
    rememberInput(await canonical(resolve(filename)));
    rememberInput(receiptPath);
    let receipt;
    try {
        const receiptBytes = await readFile(receiptPath);
        if (expectedReceiptSha256 && digest(receiptBytes) !== expectedReceiptSha256) throw new Error('SDL runtime receipt changed during packaging');
        receipt = JSON.parse(receiptBytes.toString('utf8'));
    }
    catch (error) {
        if (error.code === 'ENOENT') throw new Error('Full SDL runtime pack not found; run npm run build:sdl:native or select --runtime-pack');
        throw error;
    }
    if (receipt.schemaVersion !== 1 || receipt.format !== 'crispbasic-sdl-runtime' || receipt.target !== target ||
        receipt.profile !== 'bbcsdl-full-native' || !Array.isArray(receipt.files) || receipt.files.length > 9000) {
        throw new Error('Invalid or incompatible full SDL runtime pack');
    }
    if (receipt.files.length + assets.length + 1 > 10000) throw new Error('Full SDL archive exceeds 10000 files');
    if (runtimeEntry && receipt.launcher?.programEntry !== 'crispbasic-sdl-entry-v1')
        throw new Error('SDLIDE packaging requires a rebuilt runtime with the native program-entry launcher contract');
    if (signing?.mode === 'developer-id' && (receipt.macOSSigning?.mode !== 'developer-id' ||
        receipt.macOSSigning.identity !== signing.identity || receipt.macOSSigning.hardenedRuntime !== true ||
        receipt.macOSSigning.secureTimestamp !== true))
        throw new Error('Developer ID app signing requires a runtime pack built with the same Developer ID identity and hardened runtime');
    if (signing?.entitlements) {
        const path = rememberInput(await canonical(resolve(signing.entitlements)));
        if (receipt.macOSSigning.runtimeEntitlementsSha256 !== digest(await readFile(path)))
            throw new Error('macOS runtime entitlements differ from the signed pack; rebuild it before bundling');
    }
    const entries = [], paths = new Set(), notices = [];
    const programEntry = runtimeEntry ? {
        path: 'crispbasic/entrypoint', bytes: Buffer.from('CRISPBASIC-SDL-ENTRY-1\nbinary\nruntime/' + runtimeEntry + '\n')
    } : {path: 'program/main.bas', bytes: program};
    let payloadSize = 4 + archiveEntryHeader + Buffer.byteLength(programEntry.path) + programEntry.bytes.length;
    const readEntry = async (path, input, description, label) => {
        const header = archiveEntryHeader + Buffer.byteLength(path);
        const bytes = await readBundleFile(input, 'SDL', info => {
            if (!info.isFile()) throw new Error(description + ' must be an ordinary file: ' + label);
            if (info.size > maximum) throw new Error(description + ' exceeds 512 MiB: ' + label);
            if (payloadSize + header + info.size > maximum) throw new Error('Full SDL bundle payload exceeds 512 MiB');
        });
        payloadSize += header + bytes.length;
        return bytes;
    };
    const addPath = createBundlePathIndex();
    const reservePath = path => {
        validatePath(path);
        const normalized = configuration.platform === 'linux' ? path : path.normalize('NFC').toLowerCase();
        const conflict = addPath(normalized);
        if (conflict === 'duplicate') throw new Error('Duplicate SDL archive path (case or normalization collision): ' + path);
        if (conflict) throw new Error('Conflicting SDL file and directory paths: ' + path);
        paths.add(path);
        return path;
    };
    const runtimeFiles = receipt.files.map(file => {
        const path = validatePath(file.path);
        if (Object.hasOwn(file, 'executable') && typeof file.executable !== 'boolean')
            throw new Error('Invalid SDL runtime executable flag: ' + path);
        if (path === configuration.runtime && file.executable !== true)
            throw new Error('SDL runtime must be marked executable: ' + path);
        return {file, path, archivePath: reservePath('runtime/' + path)};
    });
    reservePath(programEntry.path);
    const applicationFiles = assets.map(asset => {
        const path = validatePath(asset?.path);
        if (typeof asset.source !== 'string' || !asset.source) throw new TypeError('SDL asset source must name a file');
        return {asset, path, archivePath: reservePath('program/' + path)};
    });
    const launcherPath = rememberInput(await packFile(validatePath(receipt.launcher?.path), 'SDL launcher'));
    for (const runtime of runtimeFiles)
        runtime.input = rememberInput(await packFile(runtime.path, 'SDL runtime entry'));
    for (const applicationFile of applicationFiles)
        applicationFile.input = rememberInput(await canonical(resolve(applicationFile.asset.source)));

    const launcher = await readFile(launcherPath);
    if (digest(launcher) !== receipt.launcher.sha256) throw new Error('SDL launcher SHA-256 mismatch');
    verifySDLNativeBinary(launcher, configuration);
    for (const {file, path, archivePath, input} of runtimeFiles) {
        const bytes = await readEntry(archivePath, input, 'SDL runtime file', path);
        if (digest(bytes) !== file.sha256 || bytes.length !== file.bytes) throw new Error('SDL runtime SHA-256/size mismatch: ' + path);
        if (path === configuration.runtime || path === 'libstb.so' || path.endsWith('.so.0')) verifySDLNativeBinary(bytes, configuration);
        entries.push({path: archivePath, bytes, executable: file.executable === true});
        if (path.startsWith('notices/') && !path.includes('/upstream/')) notices.push({path, text: bytes.toString('utf8')});
    }
    if (configuration.platform !== 'linux' && receipt.linkage !== 'static') throw new Error('Desktop SDL packs require their statically linked dependency closure');
    const requiredFiles = receipt.linkage === 'static' ? [configuration.runtime, 'notices/BBCSDL-LICENSE.txt', 'notices/dependencies.json'] :
        ['bbcsdl', 'libstb.so', 'libSDL2-2.0.so.0', 'libSDL2_ttf-2.0.so.0', 'libSDL2_net-2.0.so.0', 'notices/BBCSDL-LICENSE.txt'];
    for (const required of requiredFiles) {
        if (!paths.has('runtime/' + required)) throw new Error('Incomplete SDL runtime pack: ' + required);
    }
    if (runtimeEntry) {
        const entry = entries.find(entry => entry.path === 'runtime/' + runtimeEntry);
        if (!entry || !entry.bytes.equals(program)) throw new Error('SDL runtime entry does not match the selected program');
    }
    entries.push(programEntry);
    const resources = [];
    for (const {asset, path, archivePath, input} of applicationFiles) {
        const bytes = await readEntry(archivePath, input, 'SDL asset', input);
        const assetSha256 = digest(bytes);
        if (asset.sha256 !== undefined && asset.sha256 !== assetSha256) throw new Error('SDL asset SHA-256 mismatch: ' + path);
        entries.push({path: archivePath, bytes, executable: false});
        resources.push({path, bytes: bytes.length, sha256: assetSha256});
    }
    const metadata = {
        schemaVersion: 1, format: 'crispbasic-sdl-bundle', profile: 'bbcsdl-full-native', target, title,
        filename: basename(filename), upstreamCommit: receipt.upstreamCommit, cpuRequirement: receipt.cpuRequirement,
        sourceSha256: digest(program), ...(sourceMap ? {sourceMap} : {}),
        ...(runtimeEntry ? {programEntry: {path: 'runtime/' + runtimeEntry, encoding: 'tokenized-bbc', contract: receipt.launcher.programEntry}} : {}),
        ...(ideResources ? {ideResources} : {}),
        implementation: runtimeEntry ? 'Pinned full BBCSDL interpreter and SDL host; unchanged tokenized BASIC is loaded by the native binary loader' :
            'Pinned full BBCSDL interpreter and SDL host; original BASIC source is embedded and tokenized by BBCSDL',
        lifetime: 'END/fallthrough exits the application; QUIT preserves the exit status; ON ERROR remains active',
        packageFormat: configuration.packageFormat,
        ...(configuration.platform === 'darwin' ? {macAppSigning: process.platform === 'darwin' ?
            `${signing.mode}-resource-sealed` : 'unsealed-cross-host', notarizationRequested: Boolean(signing.notarizationProfile)} : {}),
        extraction: {privateDirectory: configuration.platform !== 'darwin', cleanupAfterExit: configuration.platform !== 'darwin',
            ...(runtimeEntry && configuration.platform !== 'darwin' ? {waitsForOwnedDescendants: true, exitStatus: 'original editor process'} : {}),
            parent: configuration.platform === 'darwin' ? 'Unzip the persistent .app package' : configuration.platform === 'win32' ? 'TMPDIR or Windows user temporary directory' : 'TMPDIR or /tmp', callerWorkingDirectory: 'preserved',
            applicationResources: '@dir$', executableTemporaryFiles: true},
        capabilities: {graphics: true, graphicsReadback: true, sound: true, envelope: true, mouse: true,
            files: true, time: true, timeString: true, eval: true, inlineAssembler: configuration.architecture,
            indirection: true, nativeSystemCalls: true, osCommands: true, timeout: false, outputLimit: false,
            physicalPins: false, description: 'Full upstream native SDL host, subject to target architecture, operating system, drivers and supplied libraries/resources'},
        systemDependencies: receipt.systemDependencies, excludedOptionalLibraries: receipt.excludedOptionalLibraries,
        resources, notices, runtimeFiles: receipt.files.map(({path, sha256, bytes}) => ({path, sha256, bytes}))
    };
    const payload = archive(entries), encoded = Buffer.from(JSON.stringify(metadata));
    if (encoded.length > 8 * 1024 * 1024) throw new Error('SDL bundle metadata exceeds 8 MiB');
    let chunks, macEntries, distribution;
    if (configuration.platform === 'darwin') {
        // Stable app folder name; the user's title is data, never a path.
        const prefix = 'CrispBASIC.app/Contents/';
        const xml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
        const bundleIdentifier = runtimeEntry === 'examples/tools/touchide.bbc' ? 'org.crispbasic.touchide' :
            runtimeEntry === 'examples/tools/SDLIDE.bbc' || ideResources?.variant === 'readable-menus' ?
                'org.crispbasic.sdlide' : 'org.crispbasic.application';
        const plist = '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
            '<plist version="1.0"><dict><key>CFBundleExecutable</key><string>launcher</string>' +
            '<key>CFBundleIdentifier</key><string>' + bundleIdentifier + '</string><key>CFBundleName</key><string>' + xml(title) +
            '</string><key>CFBundlePackageType</key><string>APPL</string>' +
            '<key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1.0</string>' +
            '<key>NSHighResolutionCapable</key><true/></dict></plist>\n';
        macEntries = [
            {path: prefix + 'Info.plist', bytes: Buffer.from(plist)},
            {path: prefix + 'MacOS/launcher', bytes: launcher, executable: true},
            {path: prefix + 'Resources/bundle.json', bytes: Buffer.from(JSON.stringify(metadata, null, 2) + '\n')},
            ...entries.map(entry => {
                let path = entry.path;
                if (path === 'runtime/' + configuration.runtime)
                    return {...entry, path: prefix + 'MacOS/' + configuration.runtime};
                // Staged IDE examples, including keywords.txt, are siblings
                // of lib/ in both the interpreter app and compiled renderer.
                if (path.startsWith('runtime/') && (runtimeEntry || path.startsWith('runtime/lib/') ||
                    (receipt.ideResources && path.startsWith('runtime/examples/'))))
                    path = path.slice('runtime/'.length);
                return {...entry, path: prefix + 'Resources/' + path};
            }),
            // BBCSDL's @lib$ is Resources/lib/ in every app; the reference
            // starts child interpreters as @lib$+"../bbcsdl" (SDLIDE *RUN).
            {path: prefix + 'Resources/bbcsdl', symlink: '../MacOS/bbcsdl'}
        ];
        if (process.platform !== 'darwin') chunks = createMacAppZipChunks(macEntries);
    } else {
        const footer = Buffer.alloc(32); magic.copy(footer);
        footer.writeBigUInt64LE(BigInt(payload.size), 16); footer.writeBigUInt64LE(BigInt(encoded.length), 24);
        chunks = [launcher, ...payload.chunks, encoded, footer];
    }
    const hash = createHash('sha256');
    let size = 0;
    async function* measuredChunks(parts) {
        for await (const chunk of parts) {
            size += chunk.length;
            hash.update(chunk);
            yield chunk;
        }
    }
    await mkdir(dirname(destination), {recursive: true});
    const temporary = destination + '.tmp-' + randomBytes(8).toString('hex');
    const writePackage = parts => writeFile(temporary, measuredChunks(parts),
        {flag: 'wx', mode: configuration.platform === 'darwin' ? 0o644 : 0o755});
    try {
        if (macEntries && process.platform === 'darwin') {
            distribution = await withSignedMacAppDistribution(macEntries,
                filename => writePackage(createReadStream(filename)), {configuration: signing});
        } else await writePackage(chunks);
        if (configuration.platform !== 'darwin') await chmod(temporary, 0o755);
        if (inputs.has(await canonical(destination))) throw outputAlias();
        if (overwrite) await rename(temporary, destination);
        else { await link(temporary, destination); await unlink(temporary); }
    } finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
    return {path: destination, target, profile: 'sdl', bytes: size, sha256: hash.digest('hex'), capabilities: metadata.capabilities, metadata,
        ...(distribution ? {distribution} : {})};
}
