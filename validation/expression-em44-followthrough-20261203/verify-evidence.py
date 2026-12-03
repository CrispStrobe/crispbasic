#!/usr/bin/env python3
"""Verify inert receipt bytes; never run archived programs or build tools."""
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def digest(data):
    return hashlib.sha256(data).hexdigest()

def member(name):
    path = (ROOT / name).resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise ValueError(f'Invalid archive member: {name}')
    return path

manifest = json.loads((ROOT / 'MANIFEST.json').read_text())
raw_bytes = 0
for row in manifest['records']:
    stored = member(row['path']).read_bytes()
    assert len(stored) == row['storedBytes'], row['path']
    assert digest(stored) == row['storedSha256'], row['path']
    raw = gzip.decompress(stored) if row['encoding'] == 'gzip' else stored
    assert len(raw) == row['sourceBytes'], row['path']
    assert digest(raw) == row['sourceSha256'], row['path']
    if row['sourcePath'].endswith('.json'):
        json.loads(raw)
    raw_bytes += len(raw)

expected = set()
for line in (ROOT / 'SHA256SUMS').read_text().splitlines():
    checksum, name = line.split('  ', 1)
    assert name not in expected, name
    expected.add(name)
    assert digest(member(name).read_bytes()) == checksum, name
actual = {str(path.relative_to(ROOT)) for path in ROOT.rglob('*')
          if path.is_file() and path.name != 'SHA256SUMS'}
assert actual == expected, {'missing': sorted(actual - expected), 'extra': sorted(expected - actual)}
publication = json.loads((ROOT / 'publication.json').read_text())
assert all(row['localTree'] == row['publishedTree'] for row in publication['mappings'])
assert all(path.endswith('.md') for path in publication['candidate']['onlyChangesFromQualificationSource'])
if 'integrationRefresh' in publication:
    refresh = publication['integrationRefresh']
    previous = publication['preRefreshCandidate']
    assert publication['candidate']['tree'] == previous['tree'] == refresh['sameTree']
    assert refresh['parents'] == [previous['commit'], refresh['incorporatedMain']]
    assert refresh['changedPaths'] == []
    snapshot = json.loads(member(refresh['snapshot']).read_text())
    assert snapshot['identity']['head'] == publication['candidate']['commit']
    assert snapshot['identity']['head_tree'] == publication['candidate']['tree']
    assert snapshot['identity']['main'] == refresh['incorporatedMain']
    assert snapshot['identity']['head_parents'] == refresh['parents']
    assert snapshot['identity']['merge_parents'] == [refresh['incorporatedMain'], publication['candidate']['commit']]
print(f'Verified {len(expected)} archive members and {len(manifest["records"])} captured receipts; '
      f'{raw_bytes} original bytes preserved.')
