import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import wawoff from 'wawoff2';

process.chdir(import.meta.dirname);
const upstream = 'node_modules/moonotype';
const dist = '../../.build/crispbasic-font';

// Node strips types in the staging directory. Leave the pinned npm sources alone.
cpSync(upstream + '/src', '.build/src', { recursive: true });
cpSync('basic.ts', '.build/src/basic.ts');
execFileSync('git', [
  'apply', '--no-index', '--unidiff-zero', '--directory=experiments/font/.build',
  resolve('moonotype.patch'),
], { cwd: '../..' });

console.log('Building the CrispBASIC OpenType tables…');
const { buildFont } = await import('./.build/src/build.ts');
const { bytes, names, stats } = buildFont();
console.log('Compressing the web font…');
const compressed = await wawoff.compress(bytes);

// The test shaper uses glyph names. The distributed fonts run without them.
writeFileSync('.build/names.json', JSON.stringify(names));
mkdirSync(dist, { recursive: true });
writeFileSync(dist + '/CrispBASIC.ttf', bytes);
writeFileSync(dist + '/CrispBASIC.woff2', compressed);
cpSync(upstream + '/site/OFL.txt', dist + '/OFL.txt');
cpSync(upstream + '/LICENSE', dist + '/Moonotype-LICENSE.txt');
cpSync('../../LICENSE', dist + '/CrispBASIC-LICENSE.txt');
cpSync('index.html', dist + '/index.html');
console.log(stats, compressed.length, 'bytes compressed');
console.log(resolve(dist, 'index.html'));
