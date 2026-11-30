#!/usr/bin/env python3
"""Verify saved archive parts and every member; optionally extract them."""
from pathlib import Path, PurePosixPath
import argparse, hashlib, io, json, tarfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--extract', type=Path, help='directory for verified archive contents')
args = parser.parse_args()
root = Path(__file__).resolve().parent
index = json.loads((root / 'archives.json').read_text())
total = 0
seen = set()
for entry in index['archives']:
    parts = []
    for part in entry['parts']:
        raw = (root / part['path']).read_bytes()
        assert len(raw) == part['bytes'], part['path']
        assert hashlib.sha256(raw).hexdigest() == part['sha256'], part['path']
        assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest() == part['gitBlobSha']
        parts.append(raw)
    raw = b''.join(parts)
    assert len(raw) == entry['bytes']
    assert hashlib.sha256(raw).hexdigest() == entry['sha256']
    meta = entry['manifest']
    manifest_raw = (root / meta['path']).read_bytes()
    assert len(manifest_raw) == meta['bytes']
    assert hashlib.sha256(manifest_raw).hexdigest() == meta['sha256']
    manifest = json.loads(manifest_raw)
    assert manifest['archive'] == entry['archive']
    assert manifest['bytes'] == entry['bytes'] and manifest['sha256'] == entry['sha256']
    with tarfile.open(fileobj=io.BytesIO(raw), mode='r:xz') as archive:
        members = archive.getmembers()
        assert len(members) == entry['members']
        assert [m.name for m in members] == [m['path'] for m in manifest['members']]
        for member, expected in zip(members, manifest['members']):
            name = PurePosixPath(member.name)
            assert member.isfile() and not name.is_absolute() and '..' not in name.parts
            assert member.name not in seen, member.name
            seen.add(member.name)
            payload = archive.extractfile(member).read()
            assert len(payload) == expected['bytes'], member.name
            assert hashlib.sha256(payload).hexdigest() == expected['sha256'], member.name
            if args.extract:
                target = args.extract / member.name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            total += 1
    print(f"Verified {entry['family']}: {entry['members']} members, {entry['bytes']} compressed bytes")
print(f'Verified all {total} members across {len(index["archives"])} archives')
