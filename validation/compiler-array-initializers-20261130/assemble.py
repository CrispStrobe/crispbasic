#!/usr/bin/env python3
"""Package this task's inspected receipts and artifacts for durable Git storage."""
import hashlib
import io
import json
from pathlib import Path
import tarfile
import zipfile

root = Path(__file__).resolve().parent


def record(name, data):
    return {"path": name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


paths = []
for name in ("ci", "artifacts", "local", "local-uno-final", "initial-ci-25da378c", "initial-artifacts-25da378c"):
    paths.extend(p for p in (root / name).rglob("*") if p.is_file())
paths.extend(root.glob("initial-*.json"))
paths = sorted(paths)
assert len(paths) == len(set(paths))
members = []
zip_members = {}
archive_path = root / "qualification.tar.xz"
with tarfile.open(archive_path, "w:xz", preset=6) as archive:
    for path in paths:
        assert not path.is_symlink()
        name = path.relative_to(root).as_posix()
        data = path.read_bytes()
        info = tarfile.TarInfo(name)
        info.size = len(data)
        info.mode = 0o644
        info.mtime = 0
        archive.addfile(info, io.BytesIO(data))
        members.append(record(name, data))
        if path.suffix == ".zip":
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                zip_members[name] = {i.filename: {k: v for k, v in record(i.filename, z.read(i)).items() if k != "path"} for i in z.infolist() if not i.is_dir()}
manifest = {**record(archive_path.name, archive_path.read_bytes()), "members": members, "zipMembers": zip_members}
(root / "archive-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
direct_files = ["README.md", "summary.json", "source-provenance.json", "head-merge-equivalence.json", "archive-manifest.json", "verify.py", "assemble.py", "qualification.tar.xz"]
saved = []
for name in direct_files:
    data = (root / name).read_bytes()
    saved.append({**record(name, data), "gitBlob": hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()})
(root / "saved-files.json").write_text(json.dumps(saved, indent=2) + "\n")
print(json.dumps({"archive": manifest["path"], "bytes": manifest["bytes"], "sha256": manifest["sha256"], "members": len(members), "originalZipArchives": len(zip_members), "directFiles": len(saved) + 1}, indent=2))
