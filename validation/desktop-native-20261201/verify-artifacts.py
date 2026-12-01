#!/usr/bin/env python3
"""Verify native SDL hosted artifact bytes and retain compact receipts only."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[2]
REVISION = '6a7bfce21d9554b93d31516a55452018251fc5ea'
RUN = 46704214084
ARTIFACTS = {
    'macos-arm64': (15526518283, '6b627886b138dbf3cf7d78b06d0abfe5950340e8e0c4436c78b093f78d54e25f', 'macos-arm64'),
    'windows-arm64': (15518303716, '4507e17bd5a5e8147b2a2770237cbf6acb6a572719cf02cfff097af6870b42be', 'arm64'),
    'windows-x64': (15523281686, 'd2ef8cbf7e4a3e0d558d0d4581304ebe6e2f1f0aa6be18886c259206e57a654e', 'windows-x64'),
    'macos-x64': (15522690370, '2189d9926a00c8e1b6e6584433cc347ac3b178ec77a08be397b358a0d470f2af', 'macos-x64'),
}
CASES = ['graphics-and-readback','sound-envelope','native-system-api','native-mixed-sys-arguments',
         'binary-vdu','mouse','on-error','resources-and-cwd','quit','native-inline-assembly']
sha = lambda data: hashlib.sha256(data).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archives', type=Path, default=Path('/tmp'))
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    summary = {'schemaVersion':1, 'workflowRun':RUN, 'testedRevision':REVISION,
               'head':'5fb8ea98b6b8a21ecbe4375e7f61ae5c7c19a489',
               'base':'f835e719ca5ee2c7172282a8a498fa6426acf119', 'platforms':{}}
    for target, (artifact_id, expected_hash, archive_suffix) in ARTIFACTS.items():
        archive = args.archives / f'crispbasic-desktop-{archive_suffix}-{RUN}.zip'
        data = archive.read_bytes()
        assert sha(data) == expected_hash, (target, 'archive digest')
        kept = {}
        with zipfile.ZipFile(archive) as z:
            assert z.testzip() is None, (target, 'ZIP CRC')
            record_name = 'sdl-desktop-qualification/results.json'
            record = json.loads(z.read(record_name))
            assert record['revision'] == REVISION and record['passed'] is True
            assert record['worktreeStatus'] == '' and record['target'] == target
            expected_platform = 'win32' if target.startswith('windows') else 'darwin'
            expected_arch = 'arm64' if target.endswith('arm64') else 'x64'
            assert record['host']['platform'] == expected_platform
            assert record['host']['architecture'] == expected_arch
            assert record['expectedCases'] == 10 and [c['name'] for c in record['cases']] == CASES
            source_styles = {'LF':0, 'CRLF':0}
            for path, digest in record['sourceInputs'].items():
                content = subprocess.check_output(['git', 'show', REVISION+':'+path], cwd=ROOT)
                if sha(content) == digest: source_styles['LF'] += 1
                else:
                    assert expected_platform == 'win32' and sha(content.replace(b'\n',b'\r\n')) == digest, (target,path)
                    source_styles['CRLF'] += 1
            pack = f'sdl/native/{target}/runtime/'
            receipt_bytes = z.read(pack+'runtime.json')
            receipt = json.loads(receipt_bytes)
            assert sha(receipt_bytes) == record['runtime']['receiptSha256']
            assert receipt['crossCompiled'] is False and receipt['target'] == target
            assert receipt['linkage'] == 'static'
            assert sha(z.read(pack+receipt['launcher']['path'])) == receipt['launcher']['sha256']
            for file in receipt['files']:
                payload = z.read(pack+file['path'])
                assert len(payload) == file['bytes'] and sha(payload) == file['sha256'], (target,file['path'])
            runtime_name = 'bbcsdl.exe' if expected_platform == 'win32' else 'bbcsdl'
            assert sha(z.read(pack+runtime_name)) == record['runtime']['runtimeSha256']
            for path,digest in receipt['localInputs'].items():
                assert digest == record['sourceInputs'][path], (target,'local input',path)
            for case in record['cases']:
                assert case['direct']['exitCode'] == (7 if case['name'] == 'quit' else 0)
                assert [r['boot'] for r in case['runs']] == [1,2]
                for run in case['runs']:
                    assert run['exitCode'] == case['direct']['exitCode']
                    for stream in ('stdout','stderr'):
                        member=f"sdl-desktop-qualification/{case['name']}.{run['boot']}.{stream}"
                        content=z.read(member)
                        assert sha(content) == run[stream+'Sha256'], (target,member)
                        if stream == 'stdout': assert sha(content) == case['direct']['stdoutSha256']
                        else: assert content == b'', (target,member,'stderr must be empty')
                        kept[member] = content
            sample_name = 'sdl-desktop-qualification/sample'+('.exe' if expected_platform == 'win32' else '.app.zip')
            sample=z.read(sample_name)
            first=record['cases'][0]
            assert sha(sample)==first['packageSha256'] and len(sample)==first['packageBytes']
            kept[record_name]=z.read(record_name)
            kept[pack+'runtime.json']=receipt_bytes
        out=args.output/target
        for member,content in kept.items():
            saved=out/member; saved.parent.mkdir(parents=True,exist_ok=True); saved.write_bytes(content)
        summary['platforms'][target]={'artifactId':artifact_id,'artifactBytes':len(data),
            'artifactSha256':expected_hash,'host':record['host'],'sourceInputsVerified':len(record['sourceInputs']),
            'sourceLineEndings':source_styles,'runtimeFilesVerified':len(receipt['files']),
            'sourceCases':10,'relocatedRuns':20,'stderrEmpty':True,'nativeExecution':True,
            'crossCompiled':False,'retainedFiles':{n:{'bytes':len(v),'sha256':sha(v)} for n,v in kept.items()},
            'limits':record['limits']}
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/'verification.json').write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps({target:{k:v for k,v in result.items() if k not in ('retainedFiles','limits')} for target,result in summary['platforms'].items()},indent=2))

if __name__ == '__main__': main()
