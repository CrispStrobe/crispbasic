import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import urllib.request

OUT = pathlib.Path(__file__).parent
API = 'https://api.github.com/repos/CrispStrobe/crispbasic/'
EXPECTED = json.loads((OUT.parent/'ci-summary.json').read_text())['required_jobs']
WORKFLOWS = {name.split(': ', 1)[0] for name in EXPECTED}
START = datetime.datetime.now(datetime.timezone.utc)
NUMBERS = [63, 64, 65]

def get(endpoint):
    req = urllib.request.Request(API + endpoint, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'CrispBASIC-CI-readonly-review'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)

def pages(endpoint, field):
    items = []
    for page in range(1, 101):
        d = get(endpoint + ('&' if '?' in endpoint else '?') + f'per_page=100&page={page}')
        new = d[field]
        items.extend(new)
        if len(new) < 100:
            if isinstance(d.get('total_count'), int) and d['total_count'] != len(items):
                raise RuntimeError('Truncated response ' + endpoint)
            return items
    raise RuntimeError('Pagination limit')

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
    values = list(executor.map(get, ['git/ref/heads/main'] + [f'pulls/{num}' for num in NUMBERS]))
main = values[0]['object']['sha']
prs = values[1:]
receipt = {'started_at': START.isoformat(), 'repository': 'CrispStrobe/crispbasic', 'main': main, 'required_jobs': EXPECTED, 'prs': []}

for pr in prs:
    number, sha, base = pr['number'], pr['head']['sha'], pr['base']['sha']
    all_runs = pages(f'actions/runs?head_sha={sha}&event=pull_request', 'workflow_runs')
    selected = [r for r in all_runs if r['event'] == 'pull_request' and r['head_sha'] == sha and r['path'] in WORKFLOWS and any(p['number'] == number and p['head']['sha'] == sha and p['base']['sha'] == base and p['base']['ref'] == pr['base']['ref'] for p in r['pull_requests'])]
    tasks = [(r, attempt) for r in selected for attempt in range(1, r['run_attempt']+1)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        results = list(executor.map(lambda pair: pages(f"actions/runs/{pair[0]['id']}/attempts/{pair[1]}/jobs", 'jobs'), tasks))
    latest = {}
    all_jobs = []
    for (run, attempt), jobs in zip(tasks, results):
        for job in jobs:
            j = {k: job.get(k) for k in ['id', 'run_id', 'run_attempt', 'head_sha', 'name', 'status', 'conclusion', 'created_at', 'started_at', 'completed_at', 'labels', 'runner_id', 'runner_name', 'html_url']}
            j['workflow'] = run['path']
            j['collected_attempt'] = attempt
            all_jobs.append(j)
            if j['head_sha'] != sha or j['run_id'] != run['id']:
                raise RuntimeError('Job identity mismatch')
            if j['conclusion'] == 'skipped':
                continue
            key = run['path'] + ': ' + job['name']
            if key not in latest or job['id'] > latest[key]['id']:
                latest[key] = j
    item = {
        'number': number, 'url': pr['html_url'], 'head': sha, 'head_ref': pr['head']['ref'], 'base': base, 'base_ref': pr['base']['ref'],
        'state': pr['state'], 'merged': pr['merged'], 'draft': pr['draft'], 'mergeable': pr['mergeable'], 'mergeable_state': pr['mergeable_state'],
        'labels': [x['name'] for x in pr['labels']], 'synthetic_merge': pr['merge_commit_sha'],
        'runs': [{k: run.get(k) for k in ['id', 'event', 'head_sha', 'path', 'status', 'conclusion', 'run_attempt', 'created_at', 'updated_at', 'run_started_at', 'html_url']} | {'pr_head': sha, 'pr_base': base, 'pr_base_ref': pr['base']['ref'], 'head_repository': run['head_repository']['full_name'], 'repository': run['repository']['full_name']} for run in selected],
        'jobs': all_jobs,
        'required_results': {name:latest.get(name) for name in EXPECTED},
        'successful_required': sum(latest.get(name,{}).get('status') == 'completed' and latest.get(name,{}).get('conclusion') == 'success' for name in EXPECTED),
        'missing_required': [name for name in EXPECTED if name not in latest],
        'pending_or_failed': [name for name in EXPECTED if name in latest and (latest[name]['status'] != 'completed' or latest[name]['conclusion'] != 'success')],
    }
    receipt['prs'].append(item)
    print(json.dumps({k:item[k] for k in ['number','head','base','base_ref','draft','state','merged','successful_required','missing_required','pending_or_failed']}), flush=True)

receipt['completed_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
p = OUT / f"receipt-{START.strftime('%Y%m%dT%H%M%SZ')}.json"
p.write_text(json.dumps(receipt, indent=2)+'\n')
(OUT/'latest.txt').write_text(p.name+'\n')
print(p, hashlib.sha256(p.read_bytes()).hexdigest())
