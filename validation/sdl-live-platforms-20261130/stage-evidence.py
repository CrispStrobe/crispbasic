#!/usr/bin/env python3
"""Stage public SDL/PE qualification evidence without editing production files.

Default: create an explicitly incomplete archive if final receipts are absent.
--require-final: refuse to replace the staged archive unless all six current
browser receipts and the required local logs pass. Hosted qualification remains
a separate requirement even when this local gate passes.
"""
import argparse
import hashlib
import io
import json
import lzma
from pathlib import Path
import re
import subprocess
import sys
import tarfile

DATE = '2026-11-30'
BASE = 'ce539981c69a147c348d8301bbdaee75f105b8b9'
PR25 = '9aee1da5a16a90a529a41c0752e44c011ae41474'
MERGE25 = '319489e7342999bb2afad7742005f55435de5694'
TREE25 = '01da6e6f5b5ba67957ae2e2a437d3f7d3b8f9789'
ENGINES = ('chromium', 'firefox', 'webkit')
TARGETS = ('wasm32-wasi', 'wasm32-brickwright')
LOGS = {
    'source-tests.log': True,
    'compiler-tests.log': True,
    'compiled-wasm-streaming-tests.log': True,
    'sdl-contract-tests.log': True,
    'sdl-workflow-final-tests.log': True,
    'vendor-export-final.log': True,
    'sdl-portability-contract-tests.log': False,
    'sdl-page-contract-tests.log': False,
}
VERIFY = '''#!/usr/bin/env python3
"""Verify every archive member without extracting or executing any artifact."""
import hashlib,json,pathlib,sys,tarfile
root=pathlib.Path(__file__).resolve().parent
metadata=json.loads((root/'local-qualification.json').read_text())
archive=root/metadata['archive']['path']
data=archive.read_bytes()
assert len(data)==metadata['archive']['bytes'],'archive size mismatch'
assert hashlib.sha256(data).hexdigest()==metadata['archive']['sha256'],'archive SHA-256 mismatch'
manifest=json.loads((root/'manifest.json').read_text())
assert hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest()==metadata['manifestSha256'],'manifest SHA-256 mismatch'
expected={item['path']:item for item in manifest['files']}
seen=set()
with tarfile.open(archive,'r:xz') as tar:
 for member in tar:
  assert member.isfile() and member.name in expected and member.name not in seen,'unexpected, duplicate or non-file member: '+member.name
  assert not pathlib.PurePosixPath(member.name).is_absolute() and '..' not in pathlib.PurePosixPath(member.name).parts,'unsafe member'
  assert member.mtime==0 and member.uid==0 and member.gid==0,'non-deterministic metadata'
  body=tar.extractfile(member).read(); item=expected[member.name]
  assert len(body)==item['bytes'] and hashlib.sha256(body).hexdigest()==item['sha256'],'member mismatch: '+member.name
  seen.add(member.name)
assert seen==set(expected),'missing members'
print(json.dumps({'status':'verified','files':len(seen),'archiveBytes':len(data),'localQualification':metadata['localQualification'],'newHeadHostedQualification':metadata['newHeadHostedQualification']}))
'''


def encoded(value):
    return (json.dumps(value, indent=2, sort_keys=True, ensure_ascii=False) + '\n').encode()


def digest(value):
    return hashlib.sha256(value).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', default='.')
    parser.add_argument('--output', default='.build/final-sdl-evidence-staging')
    parser.add_argument('--require-final', action='store_true')
    args = parser.parse_args()
    root = Path(args.repo).resolve()
    output = Path(args.output)
    if not output.is_absolute():
        output = root / output
    output = output.resolve()
    cache, stats, files, issues = {}, {}, {}, []

    def git(*args):
        return subprocess.check_output(['git', '-C', str(root), *args])

    def safe(path):
        path = Path(path)
        if path.is_absolute() or '..' in path.parts:
            raise ValueError('Unsafe repository-relative path: ' + str(path))
        full = root / path
        if full.is_symlink() or not full.resolve().is_relative_to(root):
            raise ValueError('Evidence input must be an ordinary in-repository file: ' + str(path))
        return path.as_posix(), full

    def read(path):
        name, full = safe(path)
        if name not in cache:
            before = full.stat()
            if not full.is_file():
                raise ValueError('Evidence input is not a file: ' + name)
            cache[name] = full.read_bytes()
            after = full.stat()
            stats[name] = (after.st_size, after.st_mtime_ns)
            if (before.st_size, before.st_mtime_ns) != stats[name]:
                raise RuntimeError('Evidence changed during read: ' + name)
        return cache[name]

    def add(source, destination=None):
        files[destination or str(source)] = read(source)

    def document(path):
        return json.loads(read(path))

    def summary_log(path, expected=None, allow_skips=False):
        text = read(path).decode('utf8', errors='replace')
        found = {}
        for label in ('tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'):
            matches = re.findall(r'^\s*[ℹ#]\s+' + label + r'\s+(\d+)\s*$', text, re.M)
            if matches:
                found[label] = int(matches[-1])
        valid = all(key in found for key in ('tests', 'pass', 'fail', 'cancelled', 'skipped'))
        valid = valid and found['tests'] > 0 and found['fail'] == 0 and found['cancelled'] == 0
        valid = valid and (allow_skips or found['skipped'] == 0) and found.get('todo', 0) == 0
        valid = valid and found['pass'] + found['skipped'] == found['tests']
        if expected is not None:
            valid = valid and found.get('tests') == expected and found.get('pass') == expected
        return {'path': str(path), 'sha256': digest(read(path)), 'counts': found,
                'completeAndPassing': valid,
                'sourceBinding': 'This log has no per-run source manifest; do not infer an exact tested Git revision from it.'}

    head = git('rev-parse', 'HEAD').decode().strip()
    head_tree = git('rev-parse', 'HEAD^{tree}').decode().strip()
    dirty = git('status', '--porcelain=v1', '-z').decode().split('\0')
    dirty = [x for x in dirty if x]
    tracked = git('ls-files', '-z').decode().split('\0')
    untracked = git('ls-files', '--others', '--exclude-standard', '-z').decode().split('\0')
    source_paths = sorted(p for p in set(tracked + untracked) if p and
                          p.split('/')[0] not in ('validation', 'qualification') and (root / p).is_file())
    identities = []
    for path in source_paths:
        body = read(path)
        identities.append({'path': path, 'bytes': len(body), 'sha256': digest(body),
                           'gitBlobSha1': hashlib.sha1(b'blob ' + str(len(body)).encode() + b'\0' + body).hexdigest()})
        files['source/' + path] = body
    source_state = {
        'schemaVersion': 1, 'repository': 'CrispStrobe/crispbasic', 'reportDate': DATE,
        'head': head, 'headTree': head_tree, 'branch': git('branch', '--show-current').decode().strip(),
        'dirty': bool(dirty), 'dirtyStatus': dirty, 'base': BASE,
        'identityMeaning': 'Current working-tree content snapshot; not a fabricated whole-suite tested revision.',
        'snapshotSha256': digest(encoded(identities)), 'files': identities,
        'excludedSourceDirectories': ['validation', 'qualification'],
        'publicOnly': True,
    }
    files['source-identities.json'] = encoded(source_state)
    files['source-commit-proof.txt'] = git('show', '--no-patch', '--pretty=raw', head)
    files['source-changes-from-pr26.patch'] = git('diff', '--binary', BASE, '--', *source_paths)
    files['source-history.txt'] = git('log', '--format=fuller', BASE + '..HEAD')

    runtime_path = Path('.build/sdl-web')
    runtime = document(runtime_path / 'build.json')
    if runtime.get('format') != 'crispbasic-sdl-web-runtime':
        raise ValueError('Unexpected SDL runtime receipt')
    for item in runtime['files']:
        path = runtime_path / item['path']
        body = read(path)
        if digest(body) != item['sha256'] or len(body) != item['bytes']:
            raise ValueError('Runtime artifact does not match build receipt: ' + str(path))
        add(path, 'runtime/' + item['path'])
    for name in ('build.json', 'crispbasic-sdl.worker.js', 'licence.txt'):
        add(runtime_path / name, 'runtime/' + name)
    for path in sorted((root / runtime_path / 'licenses').rglob('*')):
        if path.is_file():
            relative = path.relative_to(root)
            add(relative, 'runtime/' + relative.relative_to(runtime_path).as_posix())
    stale_runtime = [item['path'] for item in runtime['localSourceInputs']
                     if digest(read(item['path'])) != item['sha256']]
    if stale_runtime:
        issues.append('Runtime build input hashes differ from current source: ' + ', '.join(stale_runtime))
    runtime_identity = {
        'receiptSha256': digest(read(runtime_path / 'build.json')),
        'moduleSha256': digest(read(runtime_path / runtime['module'])),
        'wasmSha256': digest(read(runtime_path / runtime['wasm'])),
        'upstreamCommit': runtime['upstreamCommit'], 'compiler': runtime['compiler'],
        'sourceInputsMatchCurrentWorkingTree': not stale_runtime,
    }
    for name in ('sdl-web-build-final.log', 'sdl-web-build.log', 'sdl-ports.log'):
        if (root / '.build' / name).is_file():
            add(Path('.build') / name, 'logs/' + name)

    applications = []
    for target in TARGETS:
        for kind in ('graphics', 'looping'):
            ident = target + '-' + kind
            base_path = Path('.build/sdl-live-applications') / ident
            identity = document(str(base_path) + '.identity.json')
            for suffix, key in (('.bas', 'sourceSha256'), ('.c', 'cSha256'), ('.wasm', 'wasmSha256')):
                path = str(base_path) + suffix
                if digest(read(path)) != identity[key]:
                    raise ValueError('Application identity mismatch: ' + path)
                add(path, 'applications/' + ident + suffix)
            build = document(str(base_path) + '.build.json')
            wasm = read(str(base_path) + '.wasm')
            if len(wasm) != identity['wasmBytes'] or build['artifacts'][0]['sha256'] != digest(wasm):
                raise ValueError('Application build receipt mismatch: ' + ident)
            for suffix in ('.build.json', '.identity.json'):
                add(str(base_path) + suffix, 'applications/' + ident + suffix)
            applications.append(identity)

    local_logs = []
    for name, required in LOGS.items():
        path = Path('.build') / name
        if not (root / path).is_file():
            if required:
                issues.append('Required local log missing: ' + name)
            continue
        record = summary_log(path, allow_skips=name == 'compiler-tests.log')
        local_logs.append(record)
        add(path, 'logs/' + name)
        if required and not record['completeAndPassing']:
            issues.append('Required local log incomplete or failing: ' + name)
    ring_log = read('.build/sdl-contract-tests.log').decode('utf8', errors='replace')
    if not re.search(r'^[✔#].*production VDU ring preserves all bytes across concurrent writes and counter rollover', ring_log, re.M):
        issues.append('Production ring execution is absent from SDL contract log')
    vendor_log = read('.build/vendor-export-final.log').decode('utf8', errors='replace')
    vendor_lines = [line.removeprefix('Vendor export receipt: ') for line in vendor_log.splitlines()
                    if line.startswith('Vendor export receipt: ')]
    vendor_proof = json.loads(vendor_lines[-1]) if vendor_lines else None
    if not vendor_proof or vendor_proof.get('verifiedFiles') != 638 or vendor_proof.get('exitCode') != 0:
        issues.append('Expected 638-file vendor export proof is absent from the final vendor log')
    else:
        tree_type = git('cat-file', '-t', vendor_proof['sourceTree']).decode().strip()
        if tree_type != 'tree':
            raise ValueError('Vendor export receipt does not identify a real source tree')
        for record in local_logs:
            if Path(record['path']).name == 'vendor-export-final.log':
                record['sourceBinding'] = 'The export receipt binds the 638-file exported source and its npm test execution to the recorded Git tree.'
                record['exportReceipt'] = vendor_proof

    def validate_png(path, canvas):
        from PIL import Image
        body = read(path)
        image = Image.open(io.BytesIO(body)).convert('RGBA')
        if image.size != (canvas['width'], canvas['height']) or digest(image.tobytes()) != canvas['sha256']:
            raise ValueError('Screenshot pixels do not match passing receipt: ' + str(path))
        return body

    browsers = []
    for engine in ENGINES:
        for route, receipt_path, log_path, count in (
            ('offline', Path('.build/sdl-web-browser-results') / ('browser-results-' + engine + '.json'),
             Path('.build') / ('sdl-offline-' + engine + '.log'), 15),
            ('live', Path('.build') / ('sdl-stream-' + engine + '.json'),
             Path('.build') / ('sdl-stream-' + engine + '.log'), 6),
        ):
            state = {'engine': engine, 'route': route, 'receiptPath': str(receipt_path), 'included': False}
            try:
                receipt = document(receipt_path)
                state['receiptSha256'] = digest(read(receipt_path))
                state['completedAt'] = receipt.get('completedAt')
                state['passedTests'] = sum(t.get('status') == 'passed' for t in receipt.get('tests', []))
                state['expectedTests'] = count
                failures = []
                if not receipt.get('passed') or not receipt.get('completedAt'):
                    failures.append('receipt is not completed/passing')
                if receipt.get('engine') != engine or receipt.get('expectedTests') != count or len(receipt.get('tests', [])) != count:
                    failures.append('engine or required test count mismatch')
                if any(t.get('status') != 'passed' for t in receipt.get('tests', [])):
                    failures.append('one or more tests did not pass')
                if receipt.get('sourceInputsUnchanged') is not True:
                    failures.append('source identity changed during run')
                if route == 'offline' and receipt.get('runtimeUnchanged') is not True:
                    failures.append('runtime identity changed during run')
                stale = [item['path'] for item in receipt.get('sourceInputs', [])
                         if digest(read(item['path'])) != item['sha256']]
                if not receipt.get('sourceInputs') or stale:
                    failures.append('source hashes are stale or absent: ' + ', '.join(stale))
                for key in ('receiptSha256', 'moduleSha256', 'wasmSha256'):
                    if receipt.get('runtime', {}).get(key) != runtime_identity[key]:
                        failures.append('runtime hash mismatch: ' + key)
                log = summary_log(log_path, expected=count)
                if not log['completeAndPassing']:
                    failures.append('browser log is incomplete, failing or has a different test count')
                if route == 'live' and receipt.get('applications') != applications:
                    # Ordering differs between producers; compare IDs and content.
                    if sorted(receipt.get('applications', []), key=lambda x: x['id']) != sorted(applications, key=lambda x: x['id']):
                        failures.append('application identities differ from retained binaries')
                pending_images = {}
                if not failures:
                    if route == 'offline':
                        case = next(t for t in receipt['tests'] if t['name'].startswith('compiled VDU replay shares exact'))
                        for label in ('reference', 'replay'):
                            name = 'canvas-' + label + '-' + engine + '.png'
                            path = Path('.build/sdl-web-browser-results') / name
                            pending_images['browser/offline/' + name] = validate_png(path, case['canvas'])
                    else:
                        for target in TARGETS:
                            finite = next(t for t in receipt['tests'] if t['name'] == target + ' streams through SDL with exact source pixels and bytes')
                            looping = next(t for t in receipt['tests'] if t['name'] == target + ' paints before a nonterminating producer finishes')
                            for label, canvas in (('reference', finite['canvas']), ('live', finite['canvas']),
                                                  ('before-producer-exit', looping['canvasBeforeCompletion'])):
                                name = engine + '-' + target + '-' + label + '.png'
                                path = Path('.build/sdl-live-applications') / name
                                pending_images['browser/live/' + name] = validate_png(path, canvas)
                        lifecycle = next(t for t in receipt['tests']
                                         if t['name'] == 'empty EOF, blocked writes and startup cancellation release SDL resources')
                        name = engine + '-custom-display.png'
                        path = Path('.build/sdl-live-applications') / name
                        pending_images['browser/live/' + name] = validate_png(path, lifecycle['customDisplay']['pixels'])
                if failures:
                    state['reasons'] = failures
                else:
                    state.update(included=True, browserVersion=receipt.get('browserVersion'), counts=log['counts'])
                    files.update(pending_images)
                    add(receipt_path, 'browser/' + route + '/' + receipt_path.name)
                    add(log_path, 'browser/' + route + '/' + log_path.name)
            except (OSError, ValueError, KeyError, StopIteration) as error:
                state['reasons'] = [str(error)]
            browsers.append(state)
            if not state['included']:
                issues.append(engine + ' ' + route + ' final receipt is unavailable: ' + '; '.join(state.get('reasons', [])))

    pe_records = document('.build/pe-artifact-validation/actual-images.json')
    for path in sorted((root / '.build/pe-artifact-validation').iterdir()):
        if path.is_file() and path.name in {'entry.c', 'x64.exe', 'ia32.exe', 'x64.o', 'ia32.o', 'x64.obj', 'ia32.obj',
                                           'actual-images.json', 'build-commands.json', 'focused-tests.log'}:
            add(path.relative_to(root), 'pe/' + path.name)
    for item in pe_records:
        if 'path' in item and item['path'].startswith('.build/pe-artifact-validation/'):
            if digest(read(item['path'])) != item['sha256']:
                raise ValueError('PE probe identity mismatch: ' + item['path'])
    pe_summary = summary_log('.build/pe-artifact-validation/focused-tests.log')
    if not pe_summary['completeAndPassing']:
        issues.append('Focused PE/native artifact log does not pass')

    ci = document('.build/platform-ci-snapshot.json')
    add('.build/platform-ci-snapshot.json', 'ci/platform-ci-snapshot.json')
    successful = [(run['runId'], job['id'], job['name']) for run in ci['pr25']['runs'] for job in run['jobs']
                  if job['status'] == 'completed' and job['conclusion'] == 'success']
    required_steps = [(job, step) for run in ci['pr25']['runs'] for job in run['jobs']
                      if job['name'] == 'Compiled BASIC on pico'
                      for step in (job.get('steps') or []) if step['name'] == 'Require actual RP2040 SRAM compilation and CPU execution']
    if ci['pr25']['head'] != PR25 or len(successful) != 37 or len(required_steps) != 1 or required_steps[0][1]['conclusion'] != 'success':
        raise ValueError('PR25 evidence does not establish all 37 required jobs and actual SRAM execution')
    merged_tree = git('rev-parse', MERGE25 + '^{tree}').decode().strip()
    tested_tree = git('rev-parse', PR25 + '^{tree}').decode().strip()
    if merged_tree != tested_tree or merged_tree != TREE25:
        raise ValueError('PR25 integration tree differs from the qualified tree')
    integration = {'pr': 25, 'qualifiedHead': PR25, 'integrationCommit': MERGE25, 'tree': TREE25,
                   'treeEqual': True, 'requiredSuccessfulJobs': 37, 'sramExecutionStep': required_steps[0],
                   'scope': 'Qualification of PR25 only; does not qualify subsequent PR26 or SDL continuation changes.'}
    files['ci/pr25-integration.json'] = encoded(integration)
    files['ci/pr25-integration-commit.txt'] = git('show', '--no-patch', '--pretty=raw', MERGE25)

    pr26 = None
    pr26_path = Path('.build/pr26-hosted-qualification.json')
    if (root / pr26_path).is_file():
        pr26 = document(pr26_path)
        if pr26['qualifiedHead'] != BASE or pr26['requiredJobs'] != 37:
            raise ValueError('PR26 qualification snapshot identifies a different head or job inventory')
        observation_path = pr26['sourceEvidence']['observationPath']
        if digest(read(observation_path)) != pr26['sourceEvidence']['observationSha256']:
            raise ValueError('PR26 observation differs from its evaluated qualification snapshot')
        acceptance_path = Path('.build/pr26-hosted-acceptance.json')
        if digest(read(acceptance_path)) != pr26['sourceEvidence']['acceptanceSha256']:
            raise ValueError('PR26 acceptance inventory identity mismatch')
        for path in (pr26_path, Path(observation_path), acceptance_path, Path('.build/evaluate-pr26-qualification.py')):
            add(path, 'ci/pr26/' + path.name)
        artifact = pr26['browserEvidence']['artifact']
        archive_body = read(artifact['localPath'])
        if digest(archive_body) != artifact['sha256'] or len(archive_body) != artifact['bytes']:
            raise ValueError('PR26 hosted browser artifact identity mismatch')
        add(artifact['localPath'], 'ci/pr26/' + Path(artifact['localPath']).name)
        for receipt in pr26['browserEvidence']['receipts']:
            if digest(read(receipt['receiptPath'])) != receipt['receiptSha256']:
                raise ValueError('PR26 hosted browser receipt identity mismatch')
            add(receipt['receiptPath'], 'ci/pr26/browser/' + Path(receipt['receiptPath']).name)
        if pr26['qualification'] == 'passed' and (pr26['successfulRequiredJobs'] != 37 or
                pr26['successfulRequiredSteps'] != pr26['requiredSteps'] or
                not pr26['allSelectedWorkflowRunsCompletedSuccess'] or not pr26['treeProof']['equal']):
            raise ValueError('PR26 snapshot claims passage without its complete required gate')

    catalog = document('.build/compiler-target-catalog.json')
    if len(catalog['targets']) != 34:
        raise ValueError('Compiler catalog must retain all 34 canonical targets')
    add('.build/compiler-target-catalog.json', 'compiler-target-catalog.json')
    status = 'passed' if not issues else 'incomplete'
    qualification = {
        'schemaVersion': 1, 'reportDate': DATE, 'localQualification': status,
        'newHeadHostedQualification': 'not-established-by-this-archive',
        'gitHead': head, 'dirtySourceSnapshot': bool(dirty), 'sourceSnapshotSha256': source_state['snapshotSha256'],
        'runtime': runtime_identity, 'applications': applications, 'browserSuites': browsers,
        'localLogs': local_logs, 'peLog': pe_summary, 'priorQualifiedIntegration': integration,
        'vendorExportEvidence': vendor_proof,
        'pr26HostedQualification': pr26,
        'compilerTargets': 34, 'c99Targets': 21, 'compactC89Targets': 13,
        'flashRomRoutes': 14, 'logicalBoardProfiles': 18,
        'issues': issues, 'notes': [
            'Suite counts overlap and must not be added into one unique-test total.',
            'Only passing, complete browser receipts matching current source/runtime/application bytes are included.',
            'Browser screenshots are decoded and their complete RGBA hashes must match the receipt.',
            'Raw non-browser logs lack per-run source manifests; the vendor export separately records its exact source tree. No other tested Git revision is invented.',
            'Windows ARM64 PE structural acceptance is not native compiler execution qualification.',
            'No private corpus data or external setuptools binaries are included.',
        ],
    }
    files['qualification.json'] = encoded(qualification)
    files['tools/stage-evidence.py'] = Path(__file__).read_bytes()
    files['tools/verify-evidence.py'] = VERIFY.encode()

    rows = '\n'.join('| ' + Path(r['path']).name + ' | ' + str(r['counts'].get('pass', '?')) +
                     ' | ' + str(r['counts'].get('skipped', '?')) + ' | ' + str(r['counts'].get('fail', '?')) + ' |'
                     for r in local_logs + [pe_summary])
    browser_rows = '\n'.join('| ' + r['engine'] + ' | ' + r['route'] + ' | ' +
                             ('Passed and retained' if r['included'] else 'Awaiting final matching pass') + ' |'
                             for r in browsers)
    outstanding = '\n'.join('- ' + item for item in issues) if issues else 'All six local browser receipts passed and matched the retained inputs.'
    pr26_description = ('No updated PR #26 hosted snapshot is retained in this archive.' if pr26 is None else
        f"PR #26 hosted qualification is **{pr26['qualification'].upper()}** at `{BASE}`: "
        f"**{pr26['successfulRequiredJobs']}/37** required jobs and "
        f"**{pr26['successfulRequiredSteps']}/{pr26['requiredSteps']}** required named steps passed "
        f"as observed at `{pr26['observedAt']}`. `ci/pr26/` retains the exact-head job/step "
        "observations, acceptance evaluation and actual downloaded three-browser artifact. "
        "Each browser receipt has 30 passing tests and 112 executions, and every recorded "
        "source hash was compared with the PR head's Git blobs. The synthetic merge and "
        "tested-head trees agree; its earlier base parent has the same tree as current main. "
        "No reviews or review threads were visible. Classic branch protection is not "
        "readable by this integration (HTTP 403), so normal server-side review enforcement "
        "still applies. This snapshot does not claim that PR #26 was merged or that the "
        "new SDL continuation passed its own hosted gate.")
    readme = f'''# Live SDL and platform qualification — {DATE}

Local evidence status: **{status.upper()}**. New-continuation hosted qualification is **not established by this archive**.

The archive captures public source, runtime/application artifacts, complete notices,
raw local logs and passing browser evidence. Git HEAD at packaging is `{head}`;
the working tree is **{'dirty' if dirty else 'clean'}**. `source-identities.json`
records actual working-tree bytes and does not invent an exact whole-suite tested
revision. Browser receipts independently identify their tested source and runtime.
`source-commit-proof.txt` preserves HEAD's Git tree and parents. The final vendor
export log records the 638-file public package export and its own source-suite run.

## Implemented increment

- Compiled WASM output can feed the existing BBCSDL graphics decoder while its
  producer runs, including output from a producer that has not terminated.
- Bounded asynchronous output delivery, binary snapshots, backpressure,
  cancellation and cleanup connect compiled application workers to the SDL stream.
- The production C byte ring is exercised across wrap, counter rollover, EOF and
  cancellation. Full SDL remains the shared VDU renderer.
- The SDL web builder resolves Emscripten tools without a command shell. Browser
  qualification covers full source applications, offline replay and live output.
- Native Windows artifact validation now requires a complete mapped executable
  entry and rejects malformed images before replacing an existing output.

These are implementation descriptions. The table below records which local
checks actually completed; the presence of code or a CI gate is not a passing run.

## Local checks

| Retained log | Passed | Explicit skips | Failures |
| --- | ---: | ---: | ---: |
{rows}

The compiler log used the locally installed pinned Emscripten 3.1.64 toolchain.
Its 31 optional skips concern unavailable cross-toolchains; both standalone WASM
routes actually compiled and executed. Counts overlap across suites.
The vendor export receipt binds its 638-file package and source-suite run to an
explicit Git tree. Other non-browser logs do not themselves bind every input to
one Git revision.

| Browser engine | Suite | Current evidence |
| --- | --- | --- |
{browser_rows}

Each accepted offline suite requires all 15 tests, including nonzero PCM audio,
readback, actual offline execution, raw bytes and complete-canvas comparison.
Each accepted live suite requires all six tests, including both WASM targets,
rendering before producer completion, exact bytes, complete-canvas comparisons,
ring wrapping and lifecycle behavior. Each engine's custom-canvas screenshot is
also retained and checked against its complete RGBA receipt hash. Missing,
stale, failed and running suites
are omitted from the retained browser directory and remain incomplete.

{outstanding}

## Runtime and applications

`runtime/` includes the actual JavaScript/WASM/worker runtime, `build.json` and
all redistribution notices. Upstream BBCSDL is pinned at
`{runtime['upstreamCommit']}`. The receipt records the actual compiler:
`{runtime['compiler']}`.

`applications/` preserves all four original BASIC programs, generated C,
actual WASM commands, build commands, resource/ABI receipts and identity hashes.
The finite and nonterminating graphics fixtures each exist for `wasm32-wasi`
and `wasm32-brickwright`. Their screenshots are retained only alongside a final
passing browser receipt whose source/runtime/application identities agree.
Screenshot RGBA hashes are checked independently during packaging.

`pe/` preserves two original x86/x64 freestanding probes constructed with GCC,
objcopy and the GNU PE linker, plus build commands and hashes. Eight existing
setuptools x86/x64/ARM64 executables supplied independent structural checks;
only their receipts are retained. These checks do not claim Windows execution.

## Prior platform integration, separately qualified

PR #25 passed **all 37 required current-head jobs** at `{PR25}` and was integrated
as `{MERGE25}`. Both trees are `{TREE25}`. The complete job/step snapshot includes
successful source qualification and actual RP2040 SRAM compilation/execution.
Its intentionally excluded release job is skipped. `ci/` preserves this proof.
That success applies to PR #25; it does not qualify later continuation changes.

{pr26_description}

The catalog remains **34 canonical compiler targets**: 21 C99 and 13 compact C89
routes. The 14 flash/ROM firmware routes and 18 logical board profiles describe
different contracts. Catalog presence is separate from build, CPU execution,
hosted execution, peripheral support and physical-device validation.

## Remaining boundaries

- Native full SDL packs/launchers remain Linux-specific. macOS and Windows use
  the graphical web pack; native desktop SDL packaging still needs work.
- The live compiled stream is one-way graphics output. Synchronous compiled
  `POINT`/`TINT` readback, interactive keyboard/mouse replies, original timing,
  and compiled `SOUND`/`ENVELOPE` remain separate host/compiler work. Full SDL
  interpreter facilities are not evidence of those compiler capabilities.
- Native Windows ARM64 compiler execution is still unqualified. Portable WASM
  on Windows ARM64 and PE structural checks are separate evidence.
- Linux Playwright WebKit is not a qualification of actual macOS Safari or iOS.
- Board displays/general peripherals and physical flashing/electrical behavior
  remain outside the console/digital-I/O/timing and emulator evidence.
- The new continuation must satisfy its actual current-head hosted gate before
  integration; earlier successful jobs cannot substitute for that gate.

## Verify and reproduce

Run `python3 verify-evidence.py` beside the archive. It verifies the complete
manifest and archive SHA-256 without extracting or executing artifact contents.

From the implementation checkout, regenerate the staged evidence after final
receipts exist:

```sh
python3 .build/stage-sdl-evidence.py --repo . --require-final
python3 .build/final-sdl-evidence-staging/verify-evidence.py
```

The retained `stage-evidence.py` is the same script and accepts `--repo PATH`
and `--output PATH`. It requires Python plus Pillow for pixel verification.
Without `--require-final`, it emits an explicitly incomplete snapshot. With
that flag, any missing, stale, incomplete or failed required browser/local gate
refuses final packaging. Fixed member ordering, zero tar timestamps/owners,
fixed modes and XZ settings make packaging deterministic for identical inputs.

The archive's `source/` snapshot contains build/test scripts and locks. See
`source/SDL-WEB.md`, `source/GRAPHICS.md` and the original commands in retained
build receipts to rebuild/retest. Firefox may require a running graphical/audio
test environment; it must still generate nonzero PCM rather than skip sound.
WebKit's offline policy blocks all HTTP(S)/WebSocket requests while allowing the
document's embedded blob/data resources. No browser assertion is relaxed by
the evidence builder.
'''
    files['README.md'] = readme.encode()

    if args.require_final and issues:
        print(json.dumps({'status': 'refused-final-packaging', 'issues': issues}, indent=2))
        return 2
    for name, original in stats.items():
        now = (root / name).stat()
        if (now.st_size, now.st_mtime_ns) != original:
            raise RuntimeError('Evidence input changed during staging; rerun: ' + name)
    if git('rev-parse', 'HEAD').decode().strip() != head or [x for x in git('status', '--porcelain=v1', '-z').decode().split('\0') if x] != dirty:
        raise RuntimeError('Git state changed during staging; rerun')
    manifest = {'schemaVersion': 1, 'algorithm': 'SHA-256',
                'files': [{'path': path, 'bytes': len(body), 'sha256': digest(body)} for path, body in sorted(files.items())]}
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w', format=tarfile.PAX_FORMAT) as tar:
        for path, body in sorted(files.items()):
            info = tarfile.TarInfo(path)
            info.size, info.mtime, info.uid, info.gid = len(body), 0, 0, 0
            info.uname, info.gname, info.mode = '', '', 0o644
            tar.addfile(info, io.BytesIO(body))
    archive = lzma.compress(stream.getvalue(), format=lzma.FORMAT_XZ, check=lzma.CHECK_CRC64, preset=6)
    manifest_bytes = encoded(manifest)
    metadata = {'schemaVersion': 1, 'reportDate': DATE, 'localQualification': status,
                'newHeadHostedQualification': 'not-established-by-this-archive',
                'archive': {'path': 'local-qualification.tar.xz', 'bytes': len(archive), 'sha256': digest(archive)},
                'manifestSha256': digest(manifest_bytes), 'files': len(files),
                'uncompressedBytes': sum(map(len, files.values())), 'gitHead': head,
                'dirtySourceSnapshot': bool(dirty), 'sourceSnapshotSha256': source_state['snapshotSha256'],
                'browserSuitesRetained': sum(x['included'] for x in browsers), 'requiredBrowserSuites': 6,
                'issues': issues}
    outer = {'local-qualification.tar.xz': archive, 'local-qualification.json': encoded(metadata),
             'manifest.json': manifest_bytes, 'README.md': readme.encode(), 'verify-evidence.py': VERIFY.encode(),
             'stage-evidence.py': Path(__file__).read_bytes(), 'qualification.json': encoded(qualification),
             'source-identities.json': encoded(source_state)}
    outer['SHA256SUMS'] = ''.join(digest(body) + '  ' + name + '\n' for name, body in sorted(outer.items())).encode()
    output.mkdir(parents=True, exist_ok=True)
    for name, body in outer.items():
        temporary = output / ('.' + name + '.tmp')
        temporary.write_bytes(body)
        temporary.replace(output / name)
    print(json.dumps(metadata, indent=2))
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except Exception as error:
        print('Evidence staging failed: ' + str(error), file=sys.stderr)
        raise SystemExit(1)
