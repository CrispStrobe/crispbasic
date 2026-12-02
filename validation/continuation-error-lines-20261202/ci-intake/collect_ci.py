import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import subprocess
import urllib.request

OUT = pathlib.Path(__file__).parent
REPO = pathlib.Path('/workspace/scratch/de65083529fd/crispbasic')
API = 'https://api.github.com/repos/CrispStrobe/crispbasic/'
HEADS = {63: '5fa18dc08e538102ebafa10df3843505fd25343f', 64: '6815a0ae957dc84b63a98ec187365305c2766445'}
STAMP = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')

def get(endpoint):
    req = urllib.request.Request(API + endpoint, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'CrispBASIC-CI-readonly-review'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)

def pages(endpoint, field=None):
    found = []
    for page in range(1, 101):
        d = get(endpoint + ('&' if '?' in endpoint else '?') + f'per_page=100&page={page}')
        items = d[field] if field else d
        found.extend(items)
        if len(items) < 100:
            if field and isinstance(d.get('total_count'), int) and len(found) != d['total_count']:
                raise RuntimeError(f'Incomplete collection {endpoint}')
            return found
    raise RuntimeError('Pagination limit')

def batch(items):
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        return dict(zip(items, executor.map(lambda fn: fn(), items.values())))

def commit(sha):
    d = get(f'git/commits/{sha}')
    return {'sha': d['sha'], 'tree': d['tree']['sha'], 'parents': [p['sha'] for p in d['parents']]}

def compact_job(j, attempt):
    keys = ['id', 'run_id', 'run_attempt', 'head_sha', 'name', 'status', 'conclusion', 'created_at', 'started_at', 'completed_at', 'html_url', 'runner_id', 'runner_name', 'runner_group_id', 'runner_group_name', 'labels', 'check_run_url']
    result = {k: j.get(k) for k in keys}
    result['collectedAttempt'] = attempt
    result['steps'] = [{k: s.get(k) for k in ['number', 'name', 'status', 'conclusion', 'started_at', 'completed_at']} for s in j.get('steps', [])]
    return result

main = get('git/ref/heads/main')['object']['sha']
expected = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', "import {expectedJobs} from './.github/scripts/auto-merge.mjs'; console.log(JSON.stringify([...expectedJobs(['ci:compiler'])]));"], cwd=REPO, text=True))
receipt = {'observed_at': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'repository': 'CrispStrobe/crispbasic', 'main': main, 'policy_source': main, 'required_jobs': expected, 'pull_requests': []}
for number, sha in HEADS.items():
    d = batch({
        'pr': lambda: get(f'pulls/{number}'),
        'runs': lambda: pages(f'actions/runs?head_sha={sha}', 'workflow_runs'),
        'checks': lambda: pages(f'commits/{sha}/check-runs?filter=all', 'check_runs'),
        'statuses': lambda: pages(f'commits/{sha}/statuses'),
        'reviews': lambda: pages(f'pulls/{number}/reviews'),
        'files': lambda: pages(f'pulls/{number}/files'),
    })
    pr = d['pr']
    if pr['head']['sha'] != sha:
        raise RuntimeError(f'PR {number} head advanced; rebuild census')
    base = pr['base']['sha']
    selected = [r for r in d['runs'] if r['event'] == 'pull_request' and r['head_sha'] == sha and any(p['number'] == number and p['head']['sha'] == sha and p['base']['sha'] == base and p['base']['ref'] == pr['base']['ref'] for p in r['pull_requests'])]
    for run in selected:
        run['jobs'] = []
        for attempt in range(1, run['run_attempt']+1):
            run['jobs'].extend(compact_job(j, attempt) for j in pages(f"actions/runs/{run['id']}/attempts/{attempt}/jobs", 'jobs'))
    latest = {}
    for run in selected:
        for j in run['jobs']:
            key = run['path'] + ': ' + j['name']
            if j['conclusion'] == 'skipped':
                continue
            previous = latest.get(key)
            if previous is None or j['id'] > previous['id']:
                latest[key] = {k: j.get(k) for k in ['id', 'run_id', 'run_attempt', 'head_sha', 'name', 'status', 'conclusion', 'started_at', 'completed_at', 'html_url']}
    synthetic = commit(pr['merge_commit_sha'])
    head_tree = subprocess.check_output(['git', 'rev-parse', sha+'^{tree}'], cwd=REPO, text=True).strip()
    normalized_runs = []
    for run in d['runs']:
        keys = ['id', 'name', 'path', 'event', 'head_sha', 'head_branch', 'status', 'conclusion', 'run_attempt', 'check_suite_id', 'created_at', 'updated_at', 'run_started_at', 'html_url', 'pull_requests', 'jobs']
        normalized = {k: run.get(k) for k in keys}
        normalized['repository'] = {'full_name': run.get('repository', {}).get('full_name')}
        normalized['head_repository'] = {'full_name': run.get('head_repository', {}).get('full_name')}
        normalized_runs.append(normalized)
    normalized_checks = [{k: c.get(k) for k in ['id', 'name', 'head_sha', 'status', 'conclusion', 'details_url', 'check_suite', 'app', 'output']} for c in d['checks']]
    item = {
        'number': number, 'url': pr['html_url'], 'head': sha, 'base_ref': pr['base']['ref'], 'base': base, 'head_tree': head_tree,
        'synthetic_merge': synthetic, 'synthetic_parents_exact': synthetic['parents'] == [base, sha], 'synthetic_tree_equals_head': synthetic['tree'] == head_tree,
        'state': pr['state'], 'merged': pr['merged'], 'draft': pr['draft'], 'mergeable': pr['mergeable'], 'mergeable_state': pr['mergeable_state'],
        'labels': [l['name'] for l in pr['labels']], 'reviews': d['reviews'], 'statuses': d['statuses'], 'checks': normalized_checks, 'runs': normalized_runs,
        'required_job_results': {name: latest.get(name) for name in expected},
        'required_success_count': sum(latest.get(name,{}).get('status') == 'completed' and latest.get(name,{}).get('conclusion') == 'success' for name in expected),
        'required_missing': [name for name in expected if name not in latest],
        'required_not_successful': [name for name in expected if latest.get(name,{}).get('status') != 'completed' or latest.get(name,{}).get('conclusion') != 'success'],
        'changed_files': [{k:f.get(k) for k in ['filename', 'status', 'sha', 'previous_filename']} for f in d['files']],
    }
    item['policy_pr'] = {k: pr.get(k) for k in ['number', 'state', 'merged', 'draft', 'mergeable', 'mergeable_state', 'merge_commit_sha', 'changed_files', 'labels']}
    item['policy_pr']['head'] = {'sha': sha, 'ref': pr['head']['ref'], 'repo': {'full_name': pr['head']['repo']['full_name']}}
    item['policy_pr']['base'] = {'sha': base, 'ref': pr['base']['ref'], 'repo': {'full_name': pr['base']['repo']['full_name']}}
    receipt['pull_requests'].append(item)
    print(json.dumps({k:item[k] for k in ['number', 'head', 'base_ref', 'base', 'required_success_count', 'required_missing', 'required_not_successful', 'synthetic_merge']}), flush=True)

receipt['completed_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
path = OUT / f'ci-receipt-{STAMP}.json'
path.write_text(json.dumps(receipt, indent=2)+'\n')
(OUT/'latest-receipt.txt').write_text(path.name+'\n')
print(path, hashlib.sha256(path.read_bytes()).hexdigest())
