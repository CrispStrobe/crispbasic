#!/usr/bin/env python3
"""Package inert, closed receipts without copying toolchains or build trees."""
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

SESSION = Path('/workspace/scratch/5c4d9f5f7de0')
OUT = Path(__file__).resolve().parent
REPO = SESSION / 'crispbasic'
records = []

def sha(data):
    return hashlib.sha256(data).hexdigest()

def keep(source, relative):
    source = Path(source)
    before = source.stat()
    data = source.read_bytes()
    after = source.stat()
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise RuntimeError(f'Input changed during capture: {source}')
    packed = ((source.suffix in {'.log', '.tap'} and len(data) > 16384) or
              (source.suffix == '.json' and len(data) > 131072))
    target = OUT / (relative + ('.gz' if packed else ''))
    if packed and (OUT / relative).exists():
        (OUT / relative).unlink()
    target.parent.mkdir(parents=True, exist_ok=True)
    stored = gzip.compress(data, compresslevel=9, mtime=0) if packed else data
    target.write_bytes(stored)
    records.append({'path': str(target.relative_to(OUT)), 'sourcePath': str(source),
                    'encoding': 'gzip' if packed else 'identity',
                    'sourceBytes': len(data), 'sourceSha256': sha(data),
                    'storedBytes': len(stored), 'storedSha256': sha(stored)})

# First-level artifacts only: never recurse into generated C or executables.
for source in sorted((SESSION / 'expression-evidence').iterdir()):
    if source.is_file() and source.suffix in {'.bas', '.json', '.mjs', '.log', '.tap'}:
        keep(source, 'expression/' + source.name)
for source in sorted((SESSION / 'expression-independent-review').iterdir()):
    if source.is_file() and source.suffix in {'.bas', '.json', '.mjs', '.md', '.log'}:
        keep(source, 'independent-review/' + source.name)
for source in sorted((SESSION / 'expression-independent-review/programs').glob('*.bas')):
    keep(source, 'independent-review/programs/' + source.name)
for source in sorted((SESSION / 'hosted-review').iterdir()):
    if source.is_file() and source.name != 'SHA256SUMS':
        keep(source, 'intake/' + source.name)
for source in sorted((SESSION / 'reference-review').iterdir()):
    if source.is_file() and source.suffix in {'.md', '.json', '.log'}:
        keep(source, 'references/' + source.name)
for source in sorted(Path('/tmp').glob('crispbasic-em44-*.tap')):
    keep(source, 'em44/' + source.name)

completed = ['compiler-final.tap', 'em44-final.tap', 'expression-composed.tap',
             'source-intake.tap', 'workflow-intake.tap', 'qualification-source.json',
             'remote-heads-after-intake.txt']
for name in completed:
    keep(SESSION / 'qualification-local' / name, 'local/' + name)
for name in ['source-final.tap', 'native-parity-final.tap', 'wasm-parity-final.tap']:
    keep(SESSION / 'qualification-local' / name, 'local/interrupted/' + name)
for name in ['debug-transcript-retry.tap', 'native-parity-retry.tap', 'source-retry.tap',
             'workflow-final.tap', 'vendor-final.log', 'wasm-parity-retry.tap', 'corpus-final.log']:
    keep(Path('/tmp/crispbasic-qualification-5c4d9f5f7de0') / name, 'local/' + name)

pairs = [('75beb12','751d2c'),('7f0e2b4','e966b2d'),('5614811','127ba53'),
         ('e6ff498','87fb34f'),('5988a709','4ec63727')]
def git(*args):
    return subprocess.check_output(['git', '-C', str(REPO), *args], text=True).strip()
mappings = []
for local, remote in pairs:
    row = {'localCommit': git('rev-parse', local), 'publishedCommit': git('rev-parse', remote),
           'localTree': git('rev-parse', local+'^{tree}'),
           'publishedTree': git('rev-parse', remote+'^{tree}')}
    if row['localTree'] != row['publishedTree']:
        raise RuntimeError('Publication trees differ: '+repr(row))
    mappings.append(row)
base = git('rev-parse', '4ec63727')
previous = '25f888b6b51c64e4c1c97d4cefc8af8a833c9ab2'
final = '8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5'
changed = git('diff', '--name-only', base, final).splitlines()
if not all(path.endswith('.md') for path in changed):
    raise RuntimeError('Unexpected implementation delta after tested source')
publication = {'schemaVersion': 1, 'baseline': git('rev-parse', '922e49e'),
 'mainAtIntake': git('rev-parse','d9d2bca'), 'mappings': mappings,
 'qualificationSource': {'localCommit': git('rev-parse','5988a709'), 'publishedCommit':base,
                         'tree':git('rev-parse',base+'^{tree}')},
 'previousCandidate': {'commit':previous, 'tree':git('rev-parse',previous+'^{tree}'),
                       'markdownFollowthroughFiles':git('diff','--name-only',previous,final).splitlines()},
 'candidate': {'commit':final,'tree':git('rev-parse',final+'^{tree}'),
               'onlyChangesFromQualificationSource':changed},
 'explanation':'Git Data API publication changes commit identity but each mapped tree is identical. The final candidate differs only in the eight listed Markdown files from the complete local qualification source. The previous candidate adds four initial documentation changes; six later Markdown files reconcile the compact target count, with two files overlapping.'}
(OUT / 'publication.json').write_text(json.dumps(publication,indent=2)+'\n')
(OUT / 'MANIFEST.json').write_text(json.dumps({'schemaVersion':1,'records':records},indent=2)+'\n')
print(json.dumps({'copiedFiles':len(records),'storedBytes':sum(x['storedBytes'] for x in records),
                  'originalBytes':sum(x['sourceBytes'] for x in records)},indent=2))
