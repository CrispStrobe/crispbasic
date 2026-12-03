import concurrent.futures
import glob
import json
import os
import pathlib
import shlex
import subprocess
import time

repo = pathlib.Path('/workspace/scratch/a38c0ef607c8/array-bindings')
out = pathlib.Path('/workspace/scratch/a38c0ef607c8/qualification')
out.mkdir(exist_ok=True)
scripts = json.loads((repo / 'package.json').read_text())['scripts']
env = dict(os.environ)
env['EMCC'] = '/workspace/scratch/c6ef72d47d2f/deps/emsdk/upstream/emscripten/emcc'
env['CRISPBASIC_REQUIRE_WASM_TOOLCHAIN'] = '1'

def node_suite(key, extra=()):
    args = shlex.split(scripts[key])
    assert args[:2] == ['node', '--test'], args
    return args[:2] + ['--test-concurrency=2'] + args[2:] + list(extra)

suites = [
    ('source', node_suite('test')),
    ('workflow', ['node', '--test'] + sorted(glob.glob(str(repo / '.github/tests/*.test.mjs')))),
    ('compiler', node_suite('test:compiler')),
    ('native-parity', node_suite('test:compiler:parity:guest', ['tests/compiler-time-string.test.mjs'])),
    ('wasm-parity', node_suite('test:compiler:wasm-parity')),
    ('corpus', ['node', 'scripts/audit-corpus.mjs']),
]
identity = {
    'commit': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo, text=True).strip(),
    'tree': subprocess.check_output(['git', 'rev-parse', 'HEAD^{tree}'], cwd=repo, text=True).strip(),
    'node': subprocess.check_output(['node', '--version'], text=True).strip(),
    'environment': {'EMCC': env['EMCC'], 'CRISPBASIC_REQUIRE_WASM_TOOLCHAIN': '1'},
    'suites': [{'name': name, 'command': command} for name, command in suites],
}
(out / 'commands.json').write_text(json.dumps(identity, indent=2) + '\n')

def run(entry):
    name, command = entry
    started = time.monotonic()
    with (out / (name + '.log')).open('wb') as log:
        result = subprocess.run(command, cwd=repo, env=env, stdout=log, stderr=subprocess.STDOUT)
    receipt = {'name': name, 'exitCode': result.returncode, 'seconds': round(time.monotonic() - started, 3), 'log': name + '.log'}
    (out / (name + '.json')).write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt), flush=True)
    return receipt

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(run, suites))
(out / 'results.json').write_text(json.dumps(results, indent=2) + '\n')
raise SystemExit(1 if any(result['exitCode'] for result in results) else 0)
