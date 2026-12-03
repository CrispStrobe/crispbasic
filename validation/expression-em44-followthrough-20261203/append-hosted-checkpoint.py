#!/usr/bin/env python3
"""Append a frozen, checksummed hosted review without changing older receipts."""
import gzip
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
SOURCE = Path(sys.argv[1] if len(sys.argv) > 1 else
              '/workspace/scratch/5c4d9f5f7de0/hosted-final-review').resolve()
PREFIX = 'hosted-final/'

def sha(data):
    return hashlib.sha256(data).hexdigest()

index_names = ['SHA256SUMS', 'SUPPLEMENT-SHA256SUMS']
original_indexes = {name: (SOURCE / name).read_bytes() for name in index_names}
expected = {}
for index_name, original_index in original_indexes.items():
    for line in original_index.decode().splitlines():
        checksum, name = line.split('  ', 1)
        source = (SOURCE / name).resolve()
        if not source.is_relative_to(SOURCE) or not source.is_file() or name in expected:
            raise ValueError(f'Invalid source index member: {name}')
        data = source.read_bytes()
        if sha(data) != checksum:
            raise ValueError(f'Source checksum mismatch: {name}')
        expected[name] = (checksum, data)
actual = {str(path.relative_to(SOURCE)) for path in SOURCE.rglob('*')
          if path.is_file() and str(path.relative_to(SOURCE)) not in index_names}
if actual != set(expected):
    raise ValueError('Source file inventory differs from its checksum indexes')
for name, data in original_indexes.items():
    stored_name = 'source-SHA256SUMS' if name == 'SHA256SUMS' else name
    expected[stored_name] = (sha(data), data)
manifest_path = ROOT / 'MANIFEST.json'
manifest = json.loads(manifest_path.read_text())
if any(row['path'].startswith(PREFIX) for row in manifest['records']):
    raise ValueError('Hosted checkpoint already captured; preserve it rather than overwrite')

for name, (checksum, data) in sorted(expected.items()):
    packed = ((name.endswith(('.log', '.tap')) and len(data) > 16384) or
              (name.endswith('.json') and len(data) > 131072))
    relative = PREFIX + name + ('.gz' if packed else '')
    target = ROOT / relative
    if target.exists():
        raise ValueError(f'Archive path already exists: {relative}')
    target.parent.mkdir(parents=True, exist_ok=True)
    stored = gzip.compress(data, compresslevel=9, mtime=0) if packed else data
    target.write_bytes(stored)
    original_name = 'SHA256SUMS' if name == 'source-SHA256SUMS' else name
    manifest['records'].append({'path': relative, 'sourcePath': str(SOURCE / original_name),
        'encoding': 'gzip' if packed else 'identity', 'sourceBytes': len(data),
        'sourceSha256': checksum, 'storedBytes': len(stored), 'storedSha256': sha(stored)})
for name, data in original_indexes.items():
    if (SOURCE / name).read_bytes() != data:
        raise ValueError(f'Source index changed during capture: {name}')
manifest_path.write_text(json.dumps(manifest, indent=2)+'\n')
print(f'Appended {len(expected)} original files including both untouched source checksum indexes.')
print('Regenerate the archive SHA256SUMS after editing its explanatory README.')
