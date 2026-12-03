#!/usr/bin/env python3
"""Read-only GitHub REST metadata capture for the PR67 qualification receipt."""
import concurrent.futures
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
API = 'https://api.github.com/repos/CrispStrobe/crispbasic/'
HEAD = 'd8b3d04fb40d4ac763aed95e39ee4ed907f29c55'
DEST = ROOT / 'metadata'
DEST.mkdir(exist_ok=True)

def get(endpoint):
    request = Request(API + endpoint, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'crispbasic-pr67-readonly-evidence'})
    with urlopen(request, timeout=30) as response:
        value = json.load(response)
    return value

def capture(name, endpoint):
    value = get(endpoint)
    (DEST / (name + '.json')).write_text(json.dumps(value, indent=2) + '\n')
    return value

def collection(name, endpoint, field=None):
    result = []
    advertised = None
    for page in range(1, 101):
        separator = '&' if '?' in endpoint else '?'
        value = capture(f'{name}-page-{page}', f'{endpoint}{separator}per_page=100&page={page}')
        items = value[field] if field else value
        assert isinstance(items, list)
        if field and isinstance(value.get('total_count'), int):
            total = value['total_count']
            assert advertised is None or total == advertised
            advertised = total
        result.extend(items)
        if len(items) < 100:
            assert advertised is None or len(result) == advertised
            assembled = {field: result, 'total_count': len(result)} if field else result
            (DEST / (name + '.json')).write_text(json.dumps(assembled, indent=2) + '\n')
            return assembled
    raise RuntimeError(f'Pagination exceeded 100 pages: {endpoint}')

endpoints = {
    'pr': 'pulls/67',
    'main-ref': 'git/ref/heads/main',
    'merge-commit': 'git/commits/6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a',
}
collections = {
    'files': ('pulls/67/files', None),
    'runs': (f'actions/runs?head_sha={HEAD}', 'workflow_runs'),
    'checks': (f'commits/{HEAD}/check-runs?filter=all', 'check_runs'),
    'statuses': (f'commits/{HEAD}/statuses', None),
    'reviews': ('pulls/67/reviews', None),
}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    futures = {name: pool.submit(capture, name, endpoint) for name, endpoint in endpoints.items()}
    futures.update({name: pool.submit(collection, name, endpoint, field) for name, (endpoint, field) in collections.items()})
    values = {name: future.result() for name, future in futures.items()}
assert len(values['files']) == values['pr']['changed_files']
runs = values['runs']['workflow_runs']
eligible = [run for run in runs if run['event'] == 'pull_request' and run['head_sha'] == HEAD]
jobs = {}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    futures = []
    for run in eligible:
        for attempt in range(1, run['run_attempt'] + 1):
            name = f"jobs-{run['id']}-attempt-{attempt}"
            endpoint = f"actions/runs/{run['id']}/attempts/{attempt}/jobs"
            futures.append((run['id'], attempt, pool.submit(collection, name, endpoint, 'jobs')))
    for run_id, attempt, future in futures:
        value = future.result()
        jobs[f'{run_id}/{attempt}'] = value
(ROOT / 'metadata-capture.json').write_text(json.dumps({
    'capturedAt': datetime.now(timezone.utc).isoformat(),
    'head': HEAD, 'workflowCount': len(runs), 'PRWorkflowCount': len(eligible),
    'pagination': 'Every page was read; advertised collection totals were checked.',
}, indent=2) + '\n')
selected = {47038016127, 47038015925, 47038015988, 47038015766}
print(json.dumps([{'id': run['id'], 'path': run['path'], 'status': run['status'],
    'conclusion': run['conclusion'], 'attempt': run['run_attempt']} for run in runs if run['id'] in selected], indent=2))
