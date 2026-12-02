import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const name = process.argv[2];
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
function resolve(name) {
    const script = pkg.scripts[name];
    if (script?.startsWith('node --test ')) return script.split(/\s+/).slice(2);
    const nested = /^npm run ([\w:-]+) -- (.+)$/.exec(script || '');
    if (nested) return [...resolve(nested[1]), ...nested[2].split(/\s+/)];
    throw new Error(`Not an expected Node test script: ${name}: ${script}`);
}
const files = resolve(name);
const args = ['--test', '--test-concurrency=2', ...files];
console.log(JSON.stringify({script: name, executable: process.execPath, args}));
const result = spawnSync(process.execPath, args, {stdio: 'inherit'});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
