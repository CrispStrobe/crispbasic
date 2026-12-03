import base64
import json
import subprocess
import sys

repo, head = sys.argv[1:3]


def git(*args, binary=False):
    value = subprocess.check_output(['git', '-C', repo, *args])
    return value if binary else value.decode().strip()


records = []
for commit in git('rev-list', '--reverse', '--topo-order', head,
                  '--not', '--remotes=origin').splitlines():
    parents = git('show', '-s', '--format=%P', commit).split()
    assert parents, 'Existing repository publication requires a parent'
    paths = git('diff-tree', '--no-commit-id', '--name-only', '-r', '-z',
                parents[0], commit, binary=True).decode().split('\0')
    entries = []
    for path in filter(None, paths):
        tree_entry = git('ls-tree', commit, '--', path)
        if not tree_entry:
            entries.append({'path': path, 'mode': '100644', 'type': 'blob', 'sha': None})
            continue
        metadata, exact_path = tree_entry.split('\t', 1)
        mode, kind, sha = metadata.split()
        assert exact_path == path and kind == 'blob', (path, metadata)
        content = git('cat-file', 'blob', sha, binary=True)
        entry = {'path': path, 'mode': mode, 'type': kind, 'expectedBlob': sha}
        try:
            entry['content'] = content.decode('utf-8')
        except UnicodeDecodeError:
            entry['base64'] = base64.b64encode(content).decode()
        entries.append(entry)
    records.append({'localCommit': commit, 'parents': parents,
                    'baseTree': git('rev-parse', parents[0] + '^{tree}'),
                    'expectedTree': git('rev-parse', commit + '^{tree}'),
                    'message': git('show', '-s', '--format=%B', commit),
                    'entries': entries})
print(json.dumps({'head': git('rev-parse', head), 'commits': records}))
