#!/usr/bin/env python3
"""Verify the retained archive and every member using only the standard library."""
import hashlib
import json
from pathlib import Path
import tarfile


def main():
    root = Path(__file__).resolve().parent
    metadata = json.loads((root / "archive.json").read_text())
    manifest_bytes = (root / "archive-members.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    archive = root / metadata["filename"]
    data = archive.read_bytes()
    assert len(data) == metadata["bytes"], "archive length mismatch"
    assert hashlib.sha256(data).hexdigest() == metadata["sha256"], "archive hash mismatch"
    git_header = f"blob {len(data)}\0".encode()
    assert hashlib.sha1(git_header + data).hexdigest() == metadata["gitBlobSha"]
    entries = manifest["members"] if isinstance(manifest, dict) else manifest
    expected = {entry["path"]: entry for entry in entries}
    with tarfile.open(archive, "r:xz") as source:
        members = source.getmembers()
        assert len(members) == len(expected) + 1 == metadata["members"]
        assert {member.name for member in members} == set(expected) | {"archive-members.json"}
        assert source.extractfile("archive-members.json").read() == manifest_bytes
        for name, entry in expected.items():
            member = source.getmember(name)
            assert member.isfile(), f"unexpected member type: {name}"
            content = source.extractfile(member).read()
            assert len(content) == entry["bytes"], f"member length mismatch: {name}"
            assert hashlib.sha256(content).hexdigest() == entry["sha256"], f"member hash mismatch: {name}"
    assert len(entries) == metadata["verifiedMembers"]
    print(json.dumps({"status": "verified", "archive": archive.name,
                      "bytes": len(data), "sha256": metadata["sha256"],
                      "verifiedMembers": len(entries)}, indent=2))


if __name__ == "__main__":
    main()
