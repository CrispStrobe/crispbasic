import {createHash} from 'node:crypto';
import {link, mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareSource, SourceError} from './source.mjs';
import {validateSDLAssetPath} from './bundle-sdl.mjs';
import {renderSDLWebPageChunks} from './bundle-sdl-web-page.mjs';
import {canonicalBundlePath, createBundleOutputGuard, createBundlePathIndex, isFileWithinDirectory} from './bundle-paths.mjs';
import {readBundleFile} from './bundle-file.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BYTES = 128 << 20;
const reservedRoots = new Set(['dev', 'proc', 'tmp', 'usr', 'program.bas']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const boundedRead = (filename, remaining = MAX_BYTES) =>
    readBundleFile(filename, 'SDL web', info => {
        if (!info.isFile() || info.size > MAX_BYTES)
            throw new Error(`Expected a regular file of at most ${MAX_BYTES} bytes: ${filename}`);
        if (info.size > remaining) throw new Error('Embedded SDL web inputs exceed 128 MiB');
    });
const noticeText = bytes => {
    try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
    catch { return bytes.toString('latin1'); }
};

async function atomicWrite(destination, chunks, overwrite, checkOutput) {
    const hash = createHash('sha256');
    let bytes = 0;
    function* measuredChunks() {
        for (const chunk of chunks) {
            const buffer = Buffer.from(chunk);
            bytes += buffer.length;
            hash.update(buffer);
            yield buffer;
        }
    }
    await mkdir(dirname(destination), {recursive: true});
    const temporary = await mkdtemp(join(dirname(destination), '.crispbasic-sdl-web-'));
    try {
        const file = join(temporary, 'artifact.html');
        await writeFile(file, measuredChunks());
        await checkOutput();
        if (overwrite) await rename(file, destination);
        else {
            try { await link(file, destination); }
            catch (error) {
                if (error.code === 'EEXIST') throw new Error(`Output already exists: ${destination}; use --force to replace it.`);
                throw error;
            }
        }
        return {bytes, sha256: hash.digest('hex')};
    } finally { await rm(temporary, {recursive: true, force: true}); }
}

/** Package the pinned full SDL WebAssembly host and source into one HTML file. */
export async function bundleSDLWeb(source, {
    filename = 'main.bas', output, runtimePack, title = basename(filename), assets = [], overwrite = false
} = {}) {
    if (typeof overwrite !== 'boolean') throw new Error('overwrite must be a boolean');
    if (typeof title !== 'string' || !title || title.includes('\0')) throw new Error('title must be a nonempty string without NUL');
    if (!Array.isArray(assets)) throw new Error('assets must be an array');
    const prepared = prepareSource(source, {filename});
    const program = Buffer.from(prepared.numberedSource, 'latin1');
    if (program.length > (4 << 20)) throw new SourceError('prepared program exceeds 4 MiB', {filename, code: 'program-too-large'});
    const destination = resolve(output || filename.slice(0, filename.length - extname(filename).length) + '.html');
    const pack = resolve(runtimePack || join(root, '.build/sdl-web'));
    const packRoot = await canonicalBundlePath(pack);
    const {rememberInput, checkOutput} = await createBundleOutputGuard(
        destination, 'Output must not overwrite source, runtime, receipt or asset input');
    rememberInput(await canonicalBundlePath(filename));
    const receiptPath = rememberInput(await canonicalBundlePath(join(packRoot, 'build.json')));
    let receipt;
    try { receipt = JSON.parse((await boundedRead(receiptPath)).toString('utf8')); }
    catch (error) {
        if (error.code === 'ENOENT') throw new Error('SDL web runtime is not built; run node scripts/build-sdl-web.mjs or pass --runtime-pack.');
        throw error;
    }
    if (receipt.schemaVersion !== 1 || receipt.hostABI !== 1 || receipt.format !== 'crispbasic-sdl-web-runtime' ||
        receipt.backend !== 'bbcsdl-sdl-wasm' || !Array.isArray(receipt.files) || receipt.files.length > 9000 ||
        !Array.isArray(receipt.notices) || !Array.isArray(receipt.assets)) {
        throw new Error('Invalid or unsupported SDL web runtime receipt');
    }
    const resources = [];
    const addPath = createBundlePathIndex();
    const reserveResourcePath = name => {
        const path = validateSDLAssetPath(name);
        const firstSlash = path.indexOf('/');
        if (reservedRoots.has(firstSlash === -1 ? path : path.slice(0, firstSlash)))
            throw new Error('Reserved virtual asset path: ' + path);
        if (addPath(path)) throw new Error('Duplicate or conflicting virtual asset path: ' + path);
        return path;
    };
    const runtimeAssets = receipt.assets.map(asset => ({file: asset.file, path: reserveResourcePath(asset.path)}));
    const applicationAssets = assets.map(asset => {
        if (!asset || typeof asset.source !== 'string') throw new Error('Each asset needs source and path strings');
        return {source: asset.source, path: reserveResourcePath(asset.path)};
    });
    for (const asset of applicationAssets)
        asset.input = rememberInput(await canonicalBundlePath(asset.source));
    const runtimeFiles = new Map();
    for (const file of receipt.files) {
        const path = validateSDLAssetPath(file.path);
        if (runtimeFiles.has(path)) throw new Error('Duplicate runtime file: ' + path);
        const input = await canonicalBundlePath(join(packRoot, path));
        if (!isFileWithinDirectory(packRoot, input)) throw new Error('Runtime file escapes the runtime pack: ' + path);
        runtimeFiles.set(path, {file, input: rememberInput(input)});
    }
    const contents = new Map();
    let total = program.length;
    for (const [path, {file, input}] of runtimeFiles) {
        const bytes = await boundedRead(input, MAX_BYTES - total);
        if (bytes.length !== file.bytes || digest(bytes) !== file.sha256) throw new Error('Runtime file SHA-256 or size mismatch: ' + path);
        total += bytes.length;
        contents.set(path, bytes);
    }
    // A verified runtime file can be embedded more than once.
    let embeddedBytes = program.length;
    const embeddedFile = name => {
        const bytes = contents.get(validateSDLAssetPath(name));
        if (bytes) {
            embeddedBytes += bytes.length;
            if (embeddedBytes > MAX_BYTES) throw new Error('Embedded SDL web inputs exceed 128 MiB');
        }
        return bytes;
    };
    const module = embeddedFile(receipt.module);
    const wasm = embeddedFile(receipt.wasm);
    if (!module || !wasm || !wasm.subarray(0, 8).equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])) ||
        !module.includes('createCrispBasicSDL') || !module.includes('mainScriptUrlOrBlob')) {
        throw new Error('Runtime receipt does not identify the supported full SDL module and WASM binary');
    }
    const notices = receipt.notices.map(notice => {
        const bytes = embeddedFile(notice.path);
        if (!bytes || typeof notice.name !== 'string' || !notice.name) throw new Error('Invalid runtime notice');
        return {name: notice.name, text: noticeText(bytes)};
    });
    if (!notices.some(notice => notice.name === 'BBCSDL')) throw new Error('Runtime pack must retain the BBCSDL notice');
    const addResource = (path, bytes) => {
        resources.push({path, size: bytes.length, sha256: digest(bytes), data: bytes});
    };
    for (const {file, path} of runtimeAssets) {
        const bytes = embeddedFile(file);
        if (!bytes) throw new Error('Runtime resource is absent from the receipt: ' + file);
        addResource(path, bytes);
    }
    for (const {path, input} of applicationAssets) {
        const bytes = await boundedRead(input, MAX_BYTES - Math.max(total, embeddedBytes));
        total += bytes.length;
        embeddedBytes += bytes.length;
        addResource(path, bytes);
    }
    const metadata = {
        schemaVersion: 1, format: 'crispbasic-bundle', profile: 'sdl', target: 'web', backend: receipt.backend,
        filename: basename(filename), sourceSha256: digest(Buffer.from(prepared.source, 'latin1')),
        sourceMap: prepared.sourceMap, upstreamCommit: receipt.upstreamCommit,
        moduleSha256: digest(module), runtimeSha256: digest(wasm), capabilities: receipt.capabilities,
        limitations: receipt.limitations, notices,
        assets: resources.map(({path, size, sha256}) => ({path, bytes: size, sha256})),
        execution: {
            singleDocument: true, networkAssets: false, requiresLocalServer: true,
            crossOriginIsolation: true, timeout: false, outputLimit: false,
            captureDefault: false, maxCapturedVduBytes: 16 << 20
        },
        implementation: 'Pinned BBCSDL SDL host; source is embedded and tokenized by BBCSDL, not compiled.'
    };
    const page = renderSDLWebPageChunks({metadata, program, module, wasm, resources}, title);
    const published = await atomicWrite(destination, page, overwrite, checkOutput);
    return {path: destination, target: 'web', profile: 'sdl', backend: receipt.backend,
        ...published, capabilities: receipt.capabilities};
}
