#!/usr/bin/env python3
"""Append frozen review directories without modifying existing captures.

Usage: python3 append-reviewed-directories.py SOURCE PREFIX [SOURCE PREFIX ...]
Each source must contain SHA256SUMS covering every other regular file.
"""
import gzip
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
if len(sys.argv) < 3 or len(sys.argv) % 2 != 1:
    raise SystemExit(__doc__)
manifest_path = ROOT / 'MANIFEST.json'
manifest = json.loads(manifest_path.read_text())
original_record_count = len(manifest['records'])

def sha(data):
    return hashlib.sha256(data).hexdigest()

for source_name, prefix_name in zip(sys.argv[1::2], sys.argv[2::2]):
    source_root = Path(source_name).resolve()
    prefix = prefix_name.strip('/') + '/'
    destination_root = (ROOT / prefix).resolve()
    if not destination_root.is_relative_to(ROOT) or destination_root == ROOT:
        raise ValueError(f'Invalid destination prefix: {prefix}')
    if any(row['path'].startswith(prefix) for row in manifest['records']):
        raise ValueError(f'Capture already exists: {prefix}')
    index = (source_root / 'SHA256SUMS').read_bytes()
    captured = {}
    for line in index.decode().splitlines():
        expected_hash, name = line.split('  ', 1)
        path = (source_root / name).resolve()
        if not path.is_relative_to(source_root) or not path.is_file() or name in captured:
            raise ValueError(f'Invalid source index member: {name}')
        data = path.read_bytes()
        if sha(data) != expected_hash:
            raise ValueError(f'Source checksum mismatch: {path}')
        captured[name] = data
    actual = {str(path.relative_to(source_root)) for path in source_root.rglob('*')
              if path.is_file() and str(path.relative_to(source_root)) != 'SHA256SUMS'}
    if actual != set(captured):
        raise ValueError(f'Source inventory differs from index: {source_root}')
    captured['source-SHA256SUMS'] = index
    for name, data in sorted(captured.items()):
        packed = ((name.endswith(('.log', '.tap')) and len(data) > 16384) or
                  (name.endswith('.json') and len(data) > 131072))
        relative = prefix + name + ('.gz' if packed else '')
        target = ROOT / relative
        if target.exists():
            raise ValueError(f'Archive path already exists: {target}')
        target.parent.mkdir(parents=True, exist_ok=True)
        stored = gzip.compress(data, compresslevel=9, mtime=0) if packed else data
        target.write_bytes(stored)
        original_name = 'SHA256SUMS' if name == 'source-SHA256SUMS' else name
        manifest['records'].append({'path': relative, 'sourcePath': str(source_root / original_name),
            'encoding': 'gzip' if packed else 'identity', 'sourceBytes': len(data),
            'sourceSha256': sha(data), 'storedBytes': len(stored), 'storedSha256': sha(stored)})
    if (source_root / 'SHA256SUMS').read_bytes() != index:
        raise ValueError(f'Source index changed during capture: {source_root}')
manifest_path.write_text(json.dumps(manifest, indent=2)+'\n')
print(f'Appended {len(manifest["records"])-original_record_count} original files including source checksum indexes.')
print('Regenerate archive SHA256SUMS after editing the explanatory README/publication records.')
