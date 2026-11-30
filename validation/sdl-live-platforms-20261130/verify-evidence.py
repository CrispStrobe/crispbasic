#!/usr/bin/env python3
"""Verify every archive member without extracting or executing any artifact."""
import hashlib,json,pathlib,sys,tarfile
root=pathlib.Path(__file__).resolve().parent
metadata=json.loads((root/'local-qualification.json').read_text())
archive=root/metadata['archive']['path']
data=archive.read_bytes()
assert len(data)==metadata['archive']['bytes'],'archive size mismatch'
assert hashlib.sha256(data).hexdigest()==metadata['archive']['sha256'],'archive SHA-256 mismatch'
manifest=json.loads((root/'manifest.json').read_text())
assert hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest()==metadata['manifestSha256'],'manifest SHA-256 mismatch'
expected={item['path']:item for item in manifest['files']}
seen=set()
with tarfile.open(archive,'r:xz') as tar:
 for member in tar:
  assert member.isfile() and member.name in expected and member.name not in seen,'unexpected, duplicate or non-file member: '+member.name
  assert not pathlib.PurePosixPath(member.name).is_absolute() and '..' not in pathlib.PurePosixPath(member.name).parts,'unsafe member'
  assert member.mtime==0 and member.uid==0 and member.gid==0,'non-deterministic metadata'
  body=tar.extractfile(member).read(); item=expected[member.name]
  assert len(body)==item['bytes'] and hashlib.sha256(body).hexdigest()==item['sha256'],'member mismatch: '+member.name
  seen.add(member.name)
assert seen==set(expected),'missing members'
print(json.dumps({'status':'verified','files':len(seen),'archiveBytes':len(data),'localQualification':metadata['localQualification'],'newHeadHostedQualification':metadata['newHeadHostedQualification']}))
