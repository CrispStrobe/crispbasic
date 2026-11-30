#!/usr/bin/env python3
"""Verify this evidence package, reassemble its archive, and optionally extract it.

Uses only Python's standard library. It never executes a retained binary.
"""
import argparse
import hashlib
import json
import os
import shutil
import tarfile
import tempfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent

def safe_path(name):
    path = PurePosixPath(name)
    if not name or path.is_absolute() or '..' in path.parts or str(path) != name:
        raise ValueError('Unsafe or non-canonical relative path: ' + repr(name))
    return path

def identity(path):
    size = path.stat().st_size
    sha = hashlib.sha256()
    git = hashlib.sha1(('blob ' + str(size) + '\0').encode())
    seen = 0
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            seen += len(chunk)
            sha.update(chunk)
            git.update(chunk)
    if seen != size:
        raise ValueError('File changed during verification: ' + str(path))
    return {'bytes': size, 'sha256': sha.hexdigest(), 'gitBlobSha1': git.hexdigest()}

def check_identity(path, expected):
    found = identity(path)
    if any(found[key] != expected[key] for key in found):
        raise ValueError('Identity mismatch: ' + str(path))

def verify_package():
    manifest = json.loads((ROOT / 'package-files.json').read_text())
    expected = {entry['path']: entry for entry in manifest['files']}
    if len(expected) != len(manifest['files']):
        raise ValueError('Duplicate package manifest path')
    excluded = {ROOT / 'package-files.json'}
    supplemental = ROOT / 'publication-readback.json'
    if supplemental.exists() and not supplemental.is_file():
        raise ValueError('Publication readback receipt must be a regular file')
    if 'publication-readback.json' not in expected:
        excluded.add(supplemental)
    actual = {}
    for path in ROOT.rglob('*'):
        if path.is_symlink():
            raise ValueError('Symlink in package: ' + str(path))
        if path.is_file() and path not in excluded:
            actual[path.relative_to(ROOT).as_posix()] = path
    if set(expected) != set(actual):
        raise ValueError('Package inventory mismatch: ' + repr({
            'missing': sorted(set(expected) - set(actual)),
            'extra': sorted(set(actual) - set(expected))}))
    for name, entry in expected.items():
        safe_path(name)
        check_identity(actual[name], entry)
    return len(actual) + 1

def outside_package(path):
    value = path.resolve()
    if value == ROOT or ROOT in value.parents:
        raise ValueError('Output must be outside the immutable publication directory')
    return value

def verify_archive(path, expected):
    records = expected['files']
    names = [entry['path'] for entry in records]
    if names != sorted(set(names)):
        raise ValueError('Archive manifest paths must be unique and sorted')
    count = 0
    with tarfile.open(path, 'r:xz') as archive:
        for member in archive:
            if count >= len(records):
                raise ValueError('Unexpected archive member: ' + member.name)
            entry = records[count]
            safe_path(member.name)
            if (not member.isfile() or member.name != entry['path'] or
                    member.size != entry['bytes'] or member.mode != 0o644 or
                    member.mtime != 0 or member.uid != 0 or member.gid != 0 or
                    member.uname != '' or member.gname != ''):
                raise ValueError('Archive member metadata mismatch: ' + member.name)
            stream = archive.extractfile(member)
            sha = hashlib.sha256()
            git = hashlib.sha1(('blob ' + str(member.size) + '\0').encode())
            seen = 0
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                seen += len(chunk)
                sha.update(chunk)
                git.update(chunk)
            if (seen != entry['bytes'] or sha.hexdigest() != entry['sha256'] or
                    git.hexdigest() != entry['gitBlobSha1']):
                raise ValueError('Archive member identity mismatch: ' + member.name)
            count += 1
    if count != len(records):
        raise ValueError('Missing archive members')
    return count

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path,
                        help='Archive destination, outside this publication directory')
    parser.add_argument('--extract', type=Path,
                        help='Optional new directory for verified regular files')
    args = parser.parse_args()
    package_files = verify_package()
    description = json.loads((ROOT / 'archive.json').read_text())
    members = json.loads((ROOT / 'archive-members.json').read_text())
    output = outside_package(args.output or ROOT.parent / description['name'])
    if output.exists():
        raise ValueError('Output already exists; choose a new --output path: ' + str(output))
    output.parent.mkdir(parents=True, exist_ok=True)
    extract = outside_package(args.extract) if args.extract else None
    if extract is not None and extract.exists():
        raise ValueError('Extraction destination already exists: ' + str(extract))
    part_names = [part['path'] for part in description['parts']]
    if part_names != sorted(set(part_names)):
        raise ValueError('Parts must be unique and sorted')
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, prefix=output.name + '.',
                                         suffix='.tmp', delete=False) as destination:
            temporary = Path(destination.name)
            for index, part in enumerate(description['parts']):
                relative = safe_path(part['path'])
                if not relative.parts or relative.parts[0] != 'parts':
                    raise ValueError('Part must be under parts/')
                if (part['bytes'] > description['partBytes'] or
                        index < len(description['parts']) - 1 and
                        part['bytes'] != description['partBytes']):
                    raise ValueError('Unexpected part length')
                check_identity(ROOT / relative, part)
                with (ROOT / relative).open('rb') as source:
                    shutil.copyfileobj(source, destination)
        check_identity(temporary, description)
        count = verify_archive(temporary, members)
        if count != description['memberCount']:
            raise ValueError('Archive member count disagrees with archive.json')
        os.replace(temporary, output)
        temporary = None
        if extract is not None:
            extract.mkdir(parents=True)
            with tarfile.open(output, 'r:xz') as archive:
                for member in archive:
                    destination = extract / safe_path(member.name)
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    with archive.extractfile(member) as source, destination.open('xb') as target:
                        shutil.copyfileobj(source, target)
                    destination.chmod(0o644)
        print(json.dumps({'status': 'verified', 'publicationFiles': package_files,
                          'parts': len(description['parts']), 'archiveMembers': count,
                          'archiveBytes': description['bytes'], 'archiveSha256': description['sha256'],
                          'output': str(output), 'extracted': str(extract) if extract else None,
                          'separatePublicationReadbackPresent': (ROOT / 'publication-readback.json').is_file()}))
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)

if __name__ == '__main__':
    main()
