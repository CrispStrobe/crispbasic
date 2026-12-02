#!/usr/bin/env python3
"""Verify receipt archives without extracting or executing their contents."""
import hashlib
import json
from pathlib import Path
import tarfile

root = Path(__file__).resolve().parent
manifests = sorted(root.glob('*-manifest.json'))
assert manifests, 'No receipt manifests found'
for path in manifests:
    manifest = json.loads(path.read_text())
    assert manifest['schemaVersion'] == 1
    archive = root / manifest['archive']['path']
    assert archive.parent == root
    data = archive.read_bytes()
    assert len(data) == manifest['archive']['bytes'], archive.name
    assert hashlib.sha256(data).hexdigest() == manifest['archive']['sha256'], archive.name
    expected = {item['path']: item for item in manifest['files']}
    assert len(expected) == len(manifest['files']), 'Duplicate manifest members'
    with tarfile.open(archive, 'r:xz') as tar:
        members = tar.getmembers()
        assert len(members) == len(expected), 'Unexpected archive member count'
        assert {member.name for member in members} == set(expected)
        for member in members:
            assert member.isfile(), member.name
            assert not member.name.startswith('/') and '..' not in Path(member.name).parts
            content = tar.extractfile(member).read()
            item = expected[member.name]
            assert len(content) == item['bytes'], member.name
            assert hashlib.sha256(content).hexdigest() == item['sha256'], member.name
    print(f'{manifest["stage"]}: {len(expected)} receipt members verified')
