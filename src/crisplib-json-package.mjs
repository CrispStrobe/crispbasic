// SPDX-License-Identifier: BSD-3-Clause
// The optional browser parser and its license files are qualified as one set.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

export const jsonInputs = Object.freeze({
    "include/crisp/types.h": "63918b3702b0502f695aa34b589bc672fec4f49d86cc4d09120a5a2f1947e214",
    "include/crisp/json.h": "1c457bf3d5699c7755836d84c9933e40f4dd0e893cfb32339ecd7e2e68dd7c1e",
    "c/core/json.c": "1eef3c95f739ca41dc86266a8222560808e37e85c718383411bbb49ebedebfea",
    "bindings/shared/json-stage.h": "016e60e95e51b40a2e9c3cb8a91b90e0cc92fc098de17d4a2bc6e725c9fd1179",
    "vendor/jsmn/jsmn.h": "fb9aa7b57e88c736d0d4faca70c181823f289183331c772672fb733a85e4f38f",
    "vendor/jsmn/LICENSE": "4675b94a50d2afe811c52785463c854f1156056632cce17cc7133939eac8ed55",
    "LICENSE": "bddd7c54c915cd4bf69a13658cc866ae8c913178ce2d807acb53fa1538835e14"
});
export const jsonNotices = Object.freeze({
    'JSMN-LICENSE.txt': 'vendor/jsmn/LICENSE',
    'CRISPLIB-LICENSE.txt': 'LICENSE'
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function jsonBuildInputs(directory) {
    return Object.entries(jsonInputs).map(([path, sha256]) => {
        if (digest(readFileSync(join(directory, path))) !== sha256)
            throw new Error('CrispLib JSON input differs from the qualified revision: ' + path);
        return {path, sha256};
    });
}

export function jsonRuntimeNotices(wasm, receipt, directory) {
    const optedIn = WebAssembly.Module.exports(new WebAssembly.Module(wasm))
        .some(entry => entry.kind === 'function' && entry.name === 'crisp_json_abi');
    const inputs = receipt?.crisplibJsonInputs;
    if (!optedIn && inputs === undefined) return [];
    if (!optedIn || !Array.isArray(inputs) || inputs.length !== Object.keys(jsonInputs).length ||
        !Object.entries(jsonInputs).every(([path, hash]) =>
            inputs.some(record => record?.path === path && record.sha256 === hash)))
        throw new Error('JSON runtime and qualified CrispLib input receipt must match');
    return Object.entries(jsonNotices).map(([name, source]) => {
        let bytes;
        try { bytes = readFileSync(join(directory, 'licenses', name)); }
        catch (error) {
            if (error.code !== 'ENOENT') throw error;
            // Flat release assets keep licenses beside the runtime.
            bytes = readFileSync(join(directory, name));
        }
        if (digest(bytes) !== jsonInputs[source]) throw new Error('Incorrect CrispLib notice: ' + name);
        return {name, bytes};
    });
}
