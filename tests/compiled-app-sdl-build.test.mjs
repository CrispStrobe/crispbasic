// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareCompiledApp} from '../src/compiled-app.mjs';
import {requireCompiledAppSDLProfile, splitPkgConfigFlags} from '../scripts/compiled-app-sdl-build.mjs';

const descriptor = {schemaVersion: 1, id: 'org.crispbasic.renderertest', name: 'Renderer test', entry: 'main.bas',
    profile: 'bbc-aot-v1', target: 'linux-x64', numericProfile: 'binary64', encoding: 'latin1',
    capabilities: ['bbc.vdu', 'clock'], resources: []};
const plan = (source, extra = {}) => prepareCompiledApp({descriptor: {...descriptor, ...extra}, source, host: 'direct-c-v1'});

test('renderer/readback admission accepts graphics and clock but refuses unimplemented services', () => {
    const valid = plan('10 MODE 8\n20 PRINT POINT(0,0),TINT(0,0),POS,VPOS,GET(0,0),WIDTH("ABC"),TIME\n30 END\n');
    assert.equal(requireCompiledAppSDLProfile(valid), valid);
    for (const [source, capability] of [
        ['10 INPUT A$\n', 'bbc.keyboard'], ['10 PRINT GET\n', 'bbc.keyboard'],
        ['10 MOUSE X,Y,B\n', 'bbc.mouse'], ['10 SOUND 1,-15,100,10\n', 'bbc.sound']]) {
        assert.throws(() => requireCompiledAppSDLProfile(plan(source, {capabilities: [...descriptor.capabilities, capability]})),
            {code: 'unsupported-app-sdl-capability'});
    }
    assert.throws(() => requireCompiledAppSDLProfile(plan('10 WAIT 1\n')), {code: 'unsupported-app-sdl-operation'});
    assert.throws(() => requireCompiledAppSDLProfile(plan('10 END\n', {capabilities: [...descriptor.capabilities, 'bbc.sound']})),
        {code: 'unsupported-app-sdl-capability'});
    assert.throws(() => requireCompiledAppSDLProfile(prepareCompiledApp({descriptor, source: '10 END\n'})),
        {code: 'unsupported-app-sdl-profile'});
});

test('renderer/readback admission refuses resources until package delivery is implemented', () => {
    const resource = {source: 'art.bin', path: 'art.bin', sha256: 'a'.repeat(64)};
    assert.throws(() => requireCompiledAppSDLProfile(plan('10 END\n', {resources: [resource]})),
        {code: 'unsupported-app-sdl-resources'});
});

test('pkg-config flags preserve spaces and metacharacters as literal argument bytes', () => {
    assert.deepEqual(splitPkgConfigFlags('-I/SDK\\ folder/include -L"/lib folder" -lSDL2 -pthread'),
        ['-I/SDK folder/include', '-L/lib folder', '-lSDL2', '-pthread']);
    assert.deepEqual(splitPkgConfigFlags("'-Dliteral=$(id)' `uname`"), ['-Dliteral=$(id)', '`uname`']);
    assert.throws(() => splitPkgConfigFlags('-I"unfinished'), /Unterminated/);
    assert.throws(() => splitPkgConfigFlags('-Iunfinished\\'), /Unterminated/);
});
