from pathlib import Path
import hashlib
import json
import re
from zipfile import ZipFile

root = Path(__file__).resolve().parent
metadata = json.loads((root / 'metadata.json').read_text())
head = '25da378c7b75328a7f11d128288b4f8cb46a6d9a'
merge = 'bd6c527a9639062715e272054ffe17482803ca36'
sha = lambda data: hashlib.sha256(data).hexdigest()
files = {
    15354193752: 'compact.zip',
    15355035454: 'armv7-runtime.zip',
    15354800850: 'arm64-runtime.zip',
    15354119207: 'armv7-compiler.zip',
    15353849507: 'arm64-compiler.zip',
    15354461972: 'sdl-linux-x64.zip',
    15354218378: 'sdl-linux-armv7.zip',
    15353719852: 'sdl-linux-arm64.zip',
    15353734910: 'sdl-web.zip',
}
artifacts = []
for group in ('compact', 'arm', 'sdl'):
    record = metadata[group]
    run = json.loads((root / f"run-{record['runId']}.json").read_text())
    assert run['head_sha'] == head and run['status'] == 'completed' and run['conclusion'] == 'success'
    assert all(job['status'] == 'completed' and job['conclusion'] == 'success' for job in record['jobs'])
    for artifact in record['artifacts']:
        assert artifact['workflow_run']['head_sha'] == head
        filename = files[artifact['id']]
        data = (root / filename).read_bytes()
        digest = sha(data)
        assert 'sha256:' + digest == artifact['digest']
        assert len(data) == artifact['size_in_bytes']
        with ZipFile(root / filename) as archive:
            members = [{'path': name, 'bytes': len(archive.read(name)), 'sha256': sha(archive.read(name))}
                       for name in archive.namelist() if not name.endswith('/')]
        artifacts.append({'id': artifact['id'], 'name': artifact['name'], 'file': filename,
                          'runId': record['runId'], 'bytes': len(data), 'sha256': digest, 'members': members})

compact = json.loads((root / 'compact/compact-proof/compact.json').read_text())
tap = (root / 'compact/compact-proof/tests.tap').read_text()
assert re.search(r'^# tests 83$', tap, re.M)
assert re.search(r'^# pass 83$', tap, re.M)
assert re.search(r'^# skipped 0$', tap, re.M)
assert compact['counts'] == {'selected': 8, 'executed': 8, 'passed': 8, 'failed': 0}
for result in compact['results']:
    assert result['status'] == 'passed' and result['stdoutHex'] == compact['expectedOutputHex']
legacy = ['amigacpm', 'ataritos', 'bk10dx', 'unixv7']
for target in legacy:
    assert re.search(r'^ok \d+ - ' + target + r' directly compiles and executes array/control flow on its CPU$', tap, re.M)
assert re.search(r'^ok \d+ - real direct 8086 MZ executes ', tap, re.M)

arm = []
for target, cls, machine in [('armv7', 1, 40), ('arm64', 2, 183)]:
    folder = root / f'{target}-compiler'
    receipt = json.loads((folder / 'receipt.json').read_text())
    ledger = [json.loads(line) for line in (folder / 'compiled-elfs.jsonl').read_text().splitlines()]
    assert receipt['sourceCommit'] == merge and receipt['status'] == 'passed'
    assert receipt['counts'] == {'tests': 395, 'pass': 395, 'fail': 0, 'cancelled': 0, 'skipped': 0, 'todo': 0}
    assert receipt['compiledElfCount'] == len(ledger) == 351
    assert all(item['elfClass'] == cls and item['machine'] == machine for item in ledger)
    assert sha((folder / 'tests.log').read_bytes()) == receipt['testLogSha256']
    assert sha((folder / 'compiled-elfs.jsonl').read_bytes()) == receipt['compiledElfLogSha256']
    native = root / f'{target}-runtime'
    native_receipt = json.loads((native / 'native-build.json').read_text())
    assert sha((native / 'crispbasic-native').read_bytes()) == native_receipt['binarySha256'] == receipt['interpreter']['sha256']
    arm.append({'target': 'linux-' + target, 'runtimeTests': 87, 'compilerTests': receipt['counts'],
                'guestElfBuilds': len(ledger), 'machine': machine, 'elfClass': cls,
                'receipt': f'{target}-compiler/receipt.json', 'ledger': f'{target}-compiler/compiled-elfs.jsonl'})

sdl = []
for name in ('linux-x64', 'linux-armv7', 'linux-arm64', 'web'):
    folder = root / f'sdl-{name}'
    receipt = json.loads((folder / 'sdl-cli.json').read_text())
    payload = folder / Path(receipt['path']).name
    data = payload.read_bytes()
    assert len(data) == receipt['bytes'] and sha(data) == receipt['sha256']
    runtime_members = 0
    if name != 'web':
        runtime = folder / 'sdl/native' / name / 'runtime'
        for item in receipt['metadata']['runtimeFiles']:
            content = (runtime / item['path']).read_bytes()
            assert len(content) == item['bytes'] and sha(content) == item['sha256']
            runtime_members += 1
    sdl.append({'target': name, 'payload': str(payload.relative_to(root)), 'bytes': len(data),
                'sha256': sha(data), 'verifiedRuntimeMembers': runtime_members,
                'tests': {'browser': 13, 'package': 15} if name == 'web' else
                         {'executable': 12, **({'package': 10} if name in ('linux-x64', 'linux-arm64') else {})}})

summary = {
    'schemaVersion': 1,
    'implementationCommit': head,
    'implementationTree': '9a53938bfe77d7cdf111dda11db932afa6572a2d',
    'testedMergeCommit': merge,
    'workflows': [{'name': key, 'runId': metadata[key]['runId'], 'status': 'completed', 'conclusion': 'success',
                   'url': f"https://github.com/CrispStrobe/crispbasic/actions/runs/{metadata[key]['runId']}",
                   'jobs': [{k: j[k] for k in ('id', 'name', 'status', 'conclusion')} for j in metadata[key]['jobs']]}
                  for key in ('compact', 'arm', 'sdl')],
    'compact': {'tests': 83, 'passed': 83, 'skipped': 0,
                'compiledAndExecutedTargets': compact['selected'] + legacy + ['msdos'],
                'directReceipts': 'compact/compact-proof/compact.json', 'allTargetTestLog': 'compact/compact-proof/tests.tap'},
    'arm': arm,
    'sdl': sdl,
    'downloadedArtifacts': {'count': len(artifacts), 'bytes': sum(a['bytes'] for a in artifacts),
                            'allActionsDigestsVerified': True, 'manifest': 'artifact-manifest.json'},
    'limits': ['Suite counts overlap and must not be summed as disjoint coverage.',
               'CPU execution is not physical hardware or complete peripheral/operating-system validation.',
               'BK qualification does not execute vendor EIS ROM.',
               'Compact targets retain the portable-integer language profile.',
               'Source-tree equivalence of implementation and synthetic merge is recorded by the parent verification aggregate.']
}
(root / 'artifact-manifest.json').write_text(json.dumps(artifacts, indent=2) + '\n')
(root / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps({'workflows': 3, 'jobs': 7, 'compactTests': 83, 'compactTargets': 13,
                  'armGuestBuildsEach': 351, 'artifacts': len(artifacts),
                  'artifactBytes': sum(a['bytes'] for a in artifacts)}, indent=2))
