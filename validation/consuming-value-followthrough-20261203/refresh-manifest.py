#!/usr/bin/env python3
"""Refresh the evidence digest list after deliberately appending a new snapshot."""
from pathlib import Path
import hashlib

root = Path(__file__).resolve().parent
lines = []
for path in sorted(root.rglob('*')):
    if path.is_file() and path.name != 'SHA256SUMS':
        lines.append(hashlib.sha256(path.read_bytes()).hexdigest() + '  ' + path.relative_to(root).as_posix())
(root / 'SHA256SUMS').write_text('\n'.join(lines) + '\n')
