#!/usr/bin/env python3
"""Verify the preserved final-head CPU and SDL receipts without running binaries."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
from zipfile import ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--work-dir', type=Path, help='Existing writable parent for temporary extraction')
args = parser.parse_args()
root = Path(__file__).resolve().parent
sha = lambda data: hashlib.sha256(data).hexdigest()
receipt_manifest = json.loads((root / 'receipt-archive.json').read_text())
artifact_manifest = json.loads((root / 'artifact-manifest.json').read_text())
saved_files = json.loads((root / 'saved-files.json').read_text())
for entry in saved_files:
    content = (root / entry['path']).read_bytes()
    assert len(content) == entry['bytes'], entry['path']
    assert sha(content) == entry['sha256'], entry['path']
    blob = hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest()
    assert blob == entry['gitBlobSha'], entry['path']
with tempfile.TemporaryDirectory(prefix='crispbasic-cpu-evidence-', dir=args.work_dir) as temporary:
    work = Path(temporary)
    for name in ['summary.json', 'metadata.json', 'artifact-manifest.json', 'summarize.py']:
        shutil.copyfile(root / name, work / name)
    archive = root / receipt_manifest['archive']
    data = archive.read_bytes()
    assert len(data) == receipt_manifest['bytes'] and sha(data) == receipt_manifest['sha256']
    with tarfile.open(archive, 'r:xz') as tar:
        expected = {entry['path']: entry for entry in receipt_manifest['members']}
        assert len(tar.getnames()) == len(expected) and set(tar.getnames()) == set(expected)
        for member in tar.getmembers():
            path = Path(member.name)
            assert member.isfile() and not path.is_absolute() and '..' not in path.parts
            content = tar.extractfile(member).read()
            record = expected[member.name]
            assert len(content) == record['bytes'] and sha(content) == record['sha256']
            destination = work / path
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(content)
    for artifact in artifact_manifest:
        archive = root / 'artifacts' / artifact['file']
        content = archive.read_bytes()
        assert len(content) == artifact['bytes'] and sha(content) == artifact['sha256']
        shutil.copyfile(archive, work / artifact['file'])
        with ZipFile(archive) as zipped:
            expected = {entry['path']: entry for entry in artifact['members']}
            actual = [name for name in zipped.namelist() if not name.endswith('/')]
            assert len(actual) == len(expected) and set(actual) == set(expected)
            for name in actual:
                path = Path(name)
                assert not path.is_absolute() and '..' not in path.parts
                data = zipped.read(name)
                record = expected[name]
                assert len(data) == record['bytes'] and sha(data) == record['sha256']
                destination = work / Path(artifact['file']).stem / path
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(data)
    subprocess.run([sys.executable, str(work / 'summarize.py')], check=True)
    reproduced = json.loads((work / 'summary.json').read_text())
    assert reproduced == json.loads((root / 'summary.json').read_text())
print('All saved file/blob hashes, archive members, CPU receipts and SDL payloads verified.')
