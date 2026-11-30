#!/usr/bin/env python3
"""Verify final-revision CPU/SDL evidence and every preserved payload byte."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json
import re
import tarfile

root = Path(__file__).resolve().parent
sha = lambda data: hashlib.sha256(data).hexdigest()
summary = json.loads((root / 'summary.json').read_text())
metadata = json.loads((root / 'metadata.json').read_text())
proof = json.loads((root / 'input-equivalence.json').read_text())
retention = json.loads((root / 'retention-manifest.json').read_text())
archive_manifest = json.loads((root / 'receipt-archive.json').read_text())
saved = json.loads((root / 'saved-files.json').read_text())
head = '48c8a0e5117b7349697ed3213b51f3cfe17cc398'
merge = 'e3499ec7b7b2563e32cb9c956b721f89a855bb50'
tree = '374d539471254dc7f59e156c9e7d89cfd58f4e7a'
assert summary['implementationCommit'] == metadata['implementationCommit'] == proof['finalCommit'] == head
assert summary['testedMergeCommit'] == metadata['testedMergeCommit'] == merge
assert summary['implementationTree'] == proof['finalTree'] == tree
merge_object = json.loads((root / 'merge-commit.json').read_text())
assert merge_object['sha'] == merge and merge_object['tree']['sha'] == tree
assert len(proof['unchangedQualificationInputs']) == proof['unchangedQualificationInputCount'] == 228
assert all(row['baseBlobSha'] == row['finalBlobSha'] for row in proof['unchangedQualificationInputs'])
assert {row['path'] for row in proof['completeChangedPaths']} == {
    '.github/workflows/ci.yml', 'COMPILING-BOARDS.md', 'examples/compiler/arrays.bas',
    'examples/compiler/console.bas', 'scripts/verify-compiler-boards.mjs'}
for entry in saved:
    content = (root / entry['path']).read_bytes()
    assert len(content) == entry['bytes'] and sha(content) == entry['sha256'], entry['path']
    assert hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest() == entry['gitBlobSha']

payloads = {}
for source in retention['sourceArchives']:
    name = source['path']
    assert name.startswith('artifacts/') or name.startswith('../compiler-array-cpus-20261130/artifacts/')
    data = (root / name).read_bytes()
    assert len(data) == source['bytes'] and sha(data) == source['sha256'], name
    if source['kind'] == 'zip':
        with ZipFile(root / name) as archive:
            payloads[name] = {n: archive.read(n) for n in archive.namelist() if not n.endswith('/')}
    else:
        with tarfile.open(root / name, 'r:xz') as archive:
            expected = {entry['path']: entry for entry in source['members']}
            assert len(archive.getnames()) == len(expected) and set(archive.getnames()) == set(expected)
            payloads[name] = {}
            for member in archive.getmembers():
                path = Path(member.name)
                assert member.isfile() and not path.is_absolute() and '..' not in path.parts
                content = archive.extractfile(member).read()
                entry = expected[member.name]
                assert len(content) == entry['bytes'] and sha(content) == entry['sha256']
                payloads[name][member.name] = content
artifacts = {}
actions_artifacts = {item['id']: item for group in ('arm', 'sdl') for item in metadata[group]['artifacts']}
assert len(actions_artifacts) == len(retention['artifacts']) == 8
for artifact in retention['artifacts']:
    original = actions_artifacts[artifact['id']]
    assert original['size_in_bytes'] == artifact['originalZipBytes']
    assert original['digest'] == 'sha256:' + artifact['originalZipSha256']
    assert original['workflow_run']['head_sha'] == head
    members = {}
    for member in artifact['members']:
        content = payloads[member['source']][member['path']]
        assert len(content) == member['bytes'] and sha(content) == member['sha256'], member['path']
        members[member['path']] = content
    assert len(members) == artifact['reusedMembers'] + artifact['newMembers']
    assert artifact['originalZipDigestMatchedGitHubActions']
    artifacts[artifact['localFile']] = members

for architecture, elf_class, machine in [('armv7', 1, 40), ('arm64', 2, 183)]:
    files = artifacts[architecture + '-compiler.zip']
    receipt = json.loads(files['receipt.json'])
    assert receipt['sourceCommit'] == merge and receipt['status'] == 'passed'
    assert receipt['counts'] == {'tests': 395, 'pass': 395, 'fail': 0, 'cancelled': 0, 'skipped': 0, 'todo': 0}
    records = [json.loads(line) for line in files['compiled-elfs.jsonl'].decode().splitlines()]
    assert len(records) == receipt['compiledElfCount'] == 351
    assert all(record['elfClass'] == elf_class and record['machine'] == machine for record in records)
    assert sha(files['tests.log']) == receipt['testLogSha256']
    assert sha(files['compiled-elfs.jsonl']) == receipt['compiledElfLogSha256']
    native = artifacts[architecture + '-runtime.zip']
    native_receipt = json.loads(native['native-build.json'])
    assert sha(native['crispbasic-native']) == native_receipt['binarySha256'] == receipt['interpreter']['sha256']
for target in ('linux-x64', 'linux-arm64', 'linux-armv7', 'web'):
    files = artifacts['sdl-' + target + '.zip']
    receipt = json.loads(files['sdl-cli.json'])
    content = files[Path(receipt['path']).name]
    assert len(content) == receipt['bytes'] and sha(content) == receipt['sha256']
    if target != 'web':
        for entry in receipt['metadata']['runtimeFiles']:
            content = files['sdl/native/' + target + '/runtime/' + entry['path']]
            assert len(content) == entry['bytes'] and sha(content) == entry['sha256']

archive = root / archive_manifest['archive']
data = archive.read_bytes()
assert len(data) == archive_manifest['bytes'] and sha(data) == archive_manifest['sha256']
with tarfile.open(archive, 'r:xz') as tar:
    expected = {entry['path']: entry for entry in archive_manifest['members']}
    assert len(tar.getnames()) == len(expected) and set(tar.getnames()) == set(expected)
    for member in tar.getmembers():
        data = tar.extractfile(member).read()
        assert len(data) == expected[member.name]['bytes'] and sha(data) == expected[member.name]['sha256']
        if member.name.startswith('run-'):
            run = json.loads(data)
            assert run['head_sha'] == head and run['status'] == 'completed' and run['conclusion'] == 'success'
        elif member.name.endswith('.log'):
            log = data.decode()
            counts = [int(n) for n in re.findall(r'# tests (\d+)', log)]
            assert counts == [int(n) for n in re.findall(r'# pass (\d+)', log)]
            assert all(int(n) == 0 for n in re.findall(r'# (?:fail|skipped) (\d+)', log))
            if member.name.startswith('arm'):
                assert counts[-2:] == [87, 395]
            elif member.name == 'sdl-web.log':
                assert counts == [15, 13]
            elif member.name == 'sdl-linux-armv7.log':
                assert counts == [12]
            else:
                assert counts == [12, 10]
assert len(metadata['arm']['jobs']) == 2 and len(metadata['sdl']['jobs']) == 4
for group in ('arm', 'sdl'):
    assert all(job['status'] == 'completed' and job['conclusion'] == 'success' for job in metadata[group]['jobs'])
print(json.dumps({'finalCommit': head, 'workflows': 2, 'jobs': 6,
                  'armCompilerComparisonsEach': 395, 'guestElfBuildsEach': 351,
                  'compactTestsCarriedFrom25da': 83, 'unchangedQualificationInputs': 228,
                  'finalArtifactPayloadsVerified': len(artifacts),
                  'reusedMembers': sum(a['reusedMembers'] for a in retention['artifacts']),
                  'newMembers': sum(a['newMembers'] for a in retention['artifacts'])}, indent=2))
print('Final-revision receipts, input equivalence and all preserved payload hashes verified.')
