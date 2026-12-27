// Only fake API responses are used. These tests never dispatch or merge a PR.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {checkoutShaFromLog, collectPages, evaluateEvidence, expectedJobs, githubApi, ineligibleReason, runAutoMerge, workflows}
    from '../scripts/auto-merge.mjs';

const repo = 'CrispStrobe/crispbasic';
const head = 'a'.repeat(40), base = 'b'.repeat(40), merge = 'c'.repeat(40), other = 'd'.repeat(40);
const clone = value => structuredClone(value);

function checkoutLog(sha = merge, {git = '/usr/bin/git', number = 42, repository = repo, fullHistory = false} = {}) {
    return [
        '##[group]Runner Image', 'Ubuntu', '##[endgroup]',
        '##[group]Run actions/checkout@11d5960a326750d5838078e36cf38b85af677262',
        `  repository: ${repository}`, '##[endgroup]', `Syncing repository: ${repository}`,
        `[command]${git} -c protocol.version=2 fetch ${fullHistory ? '--prune origin +refs/heads/*:refs/remotes/origin/* +refs/tags/*:refs/tags/*' : '--no-tags --prune --no-recurse-submodules --depth=1 origin'} +${sha}:refs/remotes/pull/${number}/merge`,
        `[command]${git} checkout --progress --force refs/remotes/pull/${number}/merge`,
        '##[endgroup]', `[command]${git} log -1 --format=%H`, sha,
        '##[group]Run actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',
        '##[endgroup]', '##[group]Run npm test'
    ].map(line => `2026-12-02T19:23:53.9941918Z ${line}`).join('\n') + '\n';
}

function proof(labels = [], names = ['PLAN.md']) {
    const pr = {number: 42, state: 'open', merged: false, draft: false,
        head: {sha: head, repo: {full_name: repo}}, base: {sha: base, ref: 'main', repo: {full_name: repo}},
        labels: labels.map(name => ({name})), changed_files: names.length,
        mergeable: true, mergeable_state: 'clean', merge_commit_sha: merge};
    const paths = new Map();
    for (const entry of expectedJobs(labels)) {
        const [path, name] = entry.split(': ');
        if (!paths.has(path)) paths.set(path, []);
        paths.get(path).push(name);
    }
    const runs = [...paths].map(([path, names], index) => {
        const id = index + 10;
        return {id, path, status: 'completed', conclusion: 'success', run_attempt: 1,
            head_sha: head, event: 'pull_request', repository: {full_name: repo}, head_repository: {full_name: repo},
            check_suite_id: id + 100,
            pull_requests: [{number: pr.number, head: {sha: head}, base: {sha: base, ref: 'main'}}],
            jobs: names.map((name, j) => ({id: id * 100 + j, name, run_id: id, head_sha: head,
                status: 'completed', conclusion: 'success', checkoutSha: merge}))};
    });
    return {pr, repo, baseSha: base, files: names.map(filename => ({filename})), runs, checks: [], statuses: [], reviews: []};
}

function fakeApi(evidence, options = {}) {
    const writes = [], reads = new Map(), messages = [];
    const api = async (endpoint, request = {}) => {
        const url = new URL(endpoint, 'https://api.github.com/');
        const path = url.pathname.replace(`/repos/${repo}/`, '');
        const count = (reads.get(path) || 0) + 1;
        reads.set(path, count);
        options.beforeRead?.(path, count, evidence);
        if (request.method && request.method !== 'GET') {
            writes.push({path, ...request});
            return options.mergeResult ?? {merged: true, sha: merge};
        }
        const page = Number(url.searchParams.get('page') || 1);
        const slice = items => clone(items.slice((page - 1) * 100, page * 100));
        const collection = (field, items) => ({total_count: items.length, [field]: slice(items)});
        if (path === 'git/ref/heads/main') return {object: {sha: evidence.baseSha}};
        if (path === `git/commits/${merge}`) return {sha: merge,
            parents: options.parents || [{sha: evidence.baseSha}, {sha: evidence.pr.head.sha}]};
        if (path === 'pulls') return slice(options.prs || [evidence.pr]);
        if (path === `pulls/${evidence.pr.number}`) return clone(evidence.pr);
        if (path === `pulls/${evidence.pr.number}/files`) return slice(evidence.files);
        if (path === `pulls/${evidence.pr.number}/reviews`) return slice(evidence.reviews);
        if (path === 'actions/runs') return collection('workflow_runs', evidence.runs.map(({jobs, attemptJobs, ...run}) => run));
        const jobPath = path.match(/^actions\/runs\/(\d+)\/attempts\/(\d+)\/jobs$/);
        if (jobPath) {
            const run = evidence.runs.find(run => run.id === Number(jobPath[1]));
            const attempt = Number(jobPath[2]);
            assert.ok(attempt >= 1 && attempt <= run.run_attempt);
            return collection('jobs', run.attemptJobs?.[attempt] || run.jobs);
        }
        const logPath = path.match(/^actions\/jobs\/(\d+)\/logs$/);
        if (logPath) {
            assert.equal(request.responseType, 'text');
            const id = Number(logPath[1]);
            if (Object.hasOwn(options.logs || {}, id)) {
                const result = options.logs[id];
                if (result instanceof Error) throw result;
                return result;
            }
            const job = evidence.runs.flatMap(run => run.attemptJobs ? Object.values(run.attemptJobs).flat() : run.jobs)
                .find(job => job.id === id);
            assert.ok(job, `Known immutable job ID ${id}`);
            return checkoutLog(job.checkoutSha, {number: evidence.pr.number});
        }
        if (path === `commits/${evidence.pr.head.sha}/check-runs`) return collection('check_runs', evidence.checks);
        if (path === `commits/${evidence.pr.head.sha}/statuses`) return slice(evidence.statuses);
        throw new Error(`Unexpected API request: ${endpoint}`);
    };
    return {api, writes, reads, messages, run: () => runAutoMerge({api, repo, policySha: base,
        log: message => messages.push(message), ...options.invocation})};
}

const jobLogEndpoint = `repos/${repo}/actions/jobs/123/logs`;
const escapedTextRefusal = () => Object.assign(new Error('captured gh refusal'), {status: 1, signal: null,
    stdout: '', stderr: 'the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway\n'});

test('gh captures unmodified escaped job logs on old and new CLI versions without terminal output', () => {
    const raw = checkoutLog() + '\x1b[32mordinary candidate output\x1b[0m\n\x1b]8;;https://example.invalid\x07link\x1b]8;;\x07\n';
    for (const guarded of [false, true]) {
        const calls = [];
        const execute = (command, args, options) => {
            calls.push([...args]);
            assert.equal(command, 'gh');
            assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']);
            assert.equal(options.encoding, 'utf8');
            assert.equal(options.maxBuffer, 32 * 1024 * 1024);
            assert.equal(options.input, undefined);
            if (guarded && calls.length === 1) throw escapedTextRefusal();
            return raw;
        };
        const captured = githubApi(jobLogEndpoint, {responseType: 'text'}, execute);
        assert.equal(captured, raw);
        assert.equal(checkoutShaFromLog(captured, repo, 42), merge);
        const first = ['api', jobLogEndpoint, '--method', 'GET'];
        assert.deepEqual(calls, guarded ? [first, [...first, '--allow-escape-sequences']] : [first]);
    }
});

test('real child-process stderr and escaped response bytes stay inside the adapter', () => {
    const raw = checkoutLog() + '\x1b[32muntrusted output\x1b[0m\n';
    const code = `
        import assert from 'node:assert/strict';
        import {execFileSync} from 'node:child_process';
        import {githubApi} from ${JSON.stringify(new URL('../scripts/auto-merge.mjs', import.meta.url).href)};
        const raw = ${JSON.stringify(raw)};
        let calls = 0;
        const captured = githubApi(${JSON.stringify(jobLogEndpoint)}, {responseType: 'text'}, (command, args, options) => {
            const child = ++calls === 1
                ? ${JSON.stringify(`process.stderr.write(${JSON.stringify(escapedTextRefusal().stderr)}); process.exit(1);`)}
                : 'process.stdout.write(' + JSON.stringify(raw) + ')';
            return execFileSync(process.execPath, ['-e', child], options);
        });
        assert.equal(calls, 2);
        assert.equal(captured, raw);
        assert.throws(() => githubApi(${JSON.stringify(jobLogEndpoint)}, {responseType: 'text'}, (command, args, options) =>
            execFileSync(process.execPath, ['-e', 'process.stderr.write(' + JSON.stringify(raw) + '); process.exit(1)'], options)));
    `;
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', code], {encoding: 'utf8'});
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.signal, null);
    assert.equal(child.stdout, '');
    assert.equal(child.stderr, '');
});

test('captured escapes cannot conceal an invalid checkout identity', () => {
    const raw = checkoutLog().replace(`${merge}\n`, `\x1b[32m${merge}\x1b[0m\n`);
    let calls = 0;
    const captured = githubApi(jobLogEndpoint, {responseType: 'text'}, () => {
        if (++calls === 1) throw escapedTextRefusal();
        return raw;
    });
    assert.equal(captured, raw);
    assert.throws(() => checkoutShaFromLog(captured, repo, 42), /checkout|SHA/i);
});

test('gh only retries the exact isolated CLI refusal, never other transport failures', () => {
    const failures = [
        {status: 2}, {signal: 'SIGTERM'}, {signal: undefined}, {stdout: 'partial log'},
        {stderr: 'gh: Not Found (HTTP 404)\n'}, {stderr: 'unknown flag: --allow-escape-sequences\n'},
        {stderr: `warning\n${escapedTextRefusal().stderr}`},
        {stderr: `${escapedTextRefusal().stderr}candidate diagnostic\n`},
        {code: 'ENOBUFS', status: null, signal: 'SIGTERM'}
    ];
    for (const fields of failures) {
        const failure = Object.assign(escapedTextRefusal(), fields);
        let calls = 0;
        assert.throws(() => githubApi(jobLogEndpoint, {responseType: 'text'}, () => {
            calls++;
            throw failure;
        }), error => error === failure);
        assert.equal(calls, 1);
    }
});

test('gh does not enable escapes for JSON, arbitrary text, request bodies or mutations', () => {
    for (const [endpoint, request] of [
        [jobLogEndpoint, {}], [jobLogEndpoint, {responseType: 'json'}],
        [`repos/${repo}/readme`, {responseType: 'text'}],
        [jobLogEndpoint, {responseType: 'text', method: 'PUT'}],
        [jobLogEndpoint, {responseType: 'text', body: {sha: head}}],
        [jobLogEndpoint + '?other=true', {responseType: 'text'}]
    ]) {
        const failure = escapedTextRefusal();
        let calls = 0;
        assert.throws(() => githubApi(endpoint, request, () => { calls++; throw failure; }), error => error === failure);
        assert.equal(calls, 1);
    }
});

test('failed escaped-log retries propagate without a third attempt or parser fallback', () => {
    for (const failure of [escapedTextRefusal(), Object.assign(new Error('expired log'), {status: 1,
        stdout: '', stderr: 'gh: Not Found (HTTP 404)\n'})]) {
        let calls = 0;
        assert.throws(() => githubApi(jobLogEndpoint, {responseType: 'text'}, () => {
            if (++calls === 1) throw escapedTextRefusal();
            throw failure;
        }), error => error === failure);
        assert.equal(calls, 2);
    }
});

test('gh JSON reads and head-leased writes retain their original request and response bytes', () => {
    const body = {sha: head, merge_method: 'merge'};
    for (const request of [{}, {method: 'PUT', body}]) {
        const result = githubApi(`repos/${repo}/pulls/42/merge`, request, (command, args, options) => {
            assert.equal(command, 'gh');
            assert.deepEqual(args, ['api', `repos/${repo}/pulls/42/merge`, '--method', request.method || 'GET',
                ...(request.body ? ['--input', '-'] : [])]);
            assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']);
            assert.equal(options.input, request.body ? JSON.stringify(body) : undefined);
            return JSON.stringify({merged: true, sha: merge});
        });
        assert.deepEqual(result, {merged: true, sha: merge});
    }
});

test('Markdown-only PR requires the consolidated source check', () => {
    const evidence = proof();
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.runs[0].jobs.pop();
    assert.match(evaluateEvidence(evidence).join('\n'), /Missing executed qualification.*source/);
});

for (const conclusion of ['skipped', 'neutral', 'failure', 'cancelled', 'timed_out', 'action_required']) {
    test(`a selected ${conclusion} job cannot satisfy compiler qualification`, () => {
        const evidence = proof(['ci:compiler'], ['src/compiler/index.mjs']);
        const job = evidence.runs.find(run => run.path === workflows.sdl).jobs[0];
        job.conclusion = conclusion;
        assert.ok(evaluateEvidence(evidence).length);
    });
}

test('one passing job and skipped placeholders never qualify a compiler change', () => {
    const evidence = proof(['ci:compiler'], ['src/compiler/index.mjs']);
    for (const run of evidence.runs) for (const job of run.jobs) job.conclusion = 'skipped';
    evidence.runs[0].jobs[0].conclusion = 'success';
    assert.ok(evaluateEvidence(evidence).filter(reason => reason.startsWith('Missing executed')).length > 20);
});

test('compiler and full scopes require new Windows ARM64 and all portable hosts', () => {
    for (const label of ['ci:compiler', 'ci:full']) {
        const required = expectedJobs([label]);
        assert.ok(required.has(`${workflows.ci}: Native compiled C on Windows ARM64`));
        assert.ok(required.has(`${workflows.sdl}: Full native SDL windows-arm64`));
        assert.equal([...required].filter(name => name.includes(': Portable CLI ')).length, 5);
        assert.ok([...required].every(name => !/release|distribution/i.test(name)));
    }
});

test('target families accumulate instead of weakening compiler qualification', () => {
    const compiler = expectedJobs(['ci:compiler']);
    const selected = expectedJobs(['ci:compiler', 'ci:targets', 'ci:hardware']);
    assert.ok([...compiler].every(name => selected.has(name)));
    assert.equal([...selected].filter(name => name.includes(': sdk (')).length, 7);
    assert.equal([...selected].filter(name => name.includes(': linux (')).length, 4);
    assert.ok(selected.has(`${workflows.direct}: wasm`));
    assert.ok(selected.has(`${workflows.ci}: wasm`));
    assert.ok(selected.has(`${workflows.compact}: compact`));
    assert.deepEqual([...selected].sort(), [...expectedJobs(['ci:full'])].sort());
});

test('source changes and source-to-Markdown renames cannot use the documentation exception', () => {
    for (const files of [[{filename: 'src/compiler/index.mjs'}],
        [{filename: 'notes.md', previous_filename: 'src/compiler/index.mjs'}], []]) {
        const evidence = proof();
        evidence.files = files;
        assert.match(evaluateEvidence(evidence).join('\n'), /require ci:compiler/);
    }
    assert.throws(() => expectedJobs(['ci:unknown']), /Unknown qualification/);
});

for (const kind of ['old head', 'old base', 'different PR', 'fork', 'push', 'manual dispatch']) {
    test(`${kind} results cannot qualify the current integration`, () => {
        const evidence = proof();
        const run = evidence.runs[0];
        if (kind === 'old head') run.head_sha = other;
        if (kind === 'old base') run.pull_requests[0].base.sha = other;
        if (kind === 'different PR') run.pull_requests[0].number++;
        if (kind === 'fork') run.head_repository.full_name = 'another/repo';
        if (kind === 'push') run.event = 'push';
        if (kind === 'manual dispatch') run.event = 'workflow_dispatch';
        assert.match(evaluateEvidence(evidence).join('\n'), /Missing executed qualification/);
    });
}

test('checkout identity is read from the initial pinned action on Linux, macOS and Windows', () => {
    for (const git of ['/usr/bin/git', '/usr/local/bin/git', '"C:\\Program Files\\Git\\bin\\git.exe"']) {
        for (const fullHistory of [false, true]) {
            const log = '\uFEFF' + checkoutLog(merge, {git, fullHistory}).replaceAll('\n', '\r\n');
            assert.equal(checkoutShaFromLog(log, repo, 42), merge);
        }
    }
});

test('later SDK checkout or candidate output cannot replace the first checkout identity', () => {
    const later = checkoutLog(merge);
    assert.equal(checkoutShaFromLog(checkoutLog(other) + later, repo, 42), other);
    const missingIdentity = checkoutLog(other).replace(`Z ${other}\n`, 'Z no commit\n');
    assert.throws(() => checkoutShaFromLog(missingIdentity + later, repo, 42), /do not agree/);
    assert.throws(() => checkoutShaFromLog('##[group]Run echo forged-checkout\n' + later, repo, 42), /First executed step/);
});

test('missing, contradictory and unrelated checkout records fail closed', () => {
    const valid = checkoutLog();
    for (const log of [undefined, '',
        valid.replace('actions/checkout@11d5960a326750d5838078e36cf38b85af677262', 'actions/checkout@main'),
        checkoutLog(merge, {number: 41}), checkoutLog(merge, {repository: 'another/repo'}),
        valid.replace(`Z ${merge}\n`, `Z ${other}\n`),
        valid.replace(`Z ${merge}\n`, 'Z no complete hash\n'),
        valid.slice(0, valid.indexOf('##[group]Run actions/setup-node')),
        valid.replace('checkout --progress --force', 'checkout --progress'),
        valid.replace(`+${merge}:refs/remotes/pull/42/merge`, '+refs/heads/main:refs/remotes/origin/main')]) {
        assert.throws(() => checkoutShaFromLog(log, repo, 42));
    }
});

test('retargeted run metadata cannot qualify jobs that executed an older stacked merge', async () => {
    // Live #64 returned new-main base metadata after retargeting while its
    // immutable checkout remained 79297af (old #63 base). Reproduce that split.
    const evidence = proof();
    for (const job of evidence.runs[0].jobs) job.checkoutSha = other;
    assert.equal(evidence.runs[0].pull_requests[0].base.sha, evidence.baseSha);
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.match(mock.messages.join('\n'), /Unverified current test-merge checkout/);
    assert.equal(mock.writes.length, 0);
});

test('successful status and API-supplied fields cannot replace unavailable job logs', async () => {
    for (const unavailable of ['', new Error('expired log download')]) {
        const evidence = proof();
        const mock = fakeApi(evidence, {logs: {[evidence.runs[0].jobs[0].id]: unavailable}});
        assert.deepEqual(await mock.run(), {merged: false});
        assert.match(mock.messages.join('\n'), /checkout evidence unavailable or invalid/);
        assert.equal(mock.writes.length, 0);
    }
});

test('one stale checkout cannot borrow the current checkout from another selected job', async () => {
    const evidence = proof(['ci:hardware']);
    evidence.runs[0].jobs[1].checkoutSha = other;
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
});

test('fresh complete current-base execution supersedes older stacked successes', async () => {
    const evidence = proof();
    const older = clone(evidence.runs[0]);
    older.id--;
    for (const job of older.jobs) { job.run_id = older.id; job.id -= 100; job.checkoutSha = other; }
    evidence.runs.unshift(older);
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: true, number: 42, sha: merge});
    assert.equal(mock.reads.get('actions/runs'), 2);
    for (const run of evidence.runs) for (const job of run.jobs) {
        assert.equal(mock.reads.get(`actions/jobs/${job.id}/logs`), 1, 'immutable log parsed once per invocation');
    }
});

test('a current-base retry cannot promote stale successful siblings from the old base', async () => {
    const evidence = proof(['ci:hardware']);
    const run = evidence.runs[0];
    const first = clone(run.jobs).map(job => ({...job, checkoutSha: other, run_attempt: 1}));
    first[0].conclusion = 'failure';
    run.run_attempt = 2;
    run.attemptJobs = {1: first, 2: [{...first[0], id: first[0].id + 100,
        run_attempt: 2, conclusion: 'success', checkoutSha: merge}]};
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
});

test('a later unrelated-label skip does not erase real execution or an unresolved failure', () => {
    const evidence = proof();
    const later = clone(evidence.runs[0]);
    later.id++;
    later.conclusion = 'skipped';
    for (const job of later.jobs) { job.run_id = later.id; job.id += 100; job.conclusion = 'skipped'; }
    evidence.runs.push(later);
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.runs[0].jobs[0].conclusion = 'failure';
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification failure/);
});

function cancelledReleaseEvidence() {
    const evidence = proof(['ci:compiler'], ['src/compiler/index.mjs']);
    const current = evidence.runs.find(run => run.path === workflows.ci);
    const cancelled = {...clone(current), id: current.id - 1,
        check_suite_id: current.check_suite_id - 1, conclusion: 'cancelled'};
    // PR #67: job 144019019416 in run 47037977893 was cancelled without
    // receiving a runner or executing a step. Three later runs skipped release;
    // all 26 selected jobs eventually passed. Keep the observed job metadata.
    const release = {id: 144019019416, name: 'release', run_id: cancelled.id,
        head_sha: head, status: 'completed', conclusion: 'cancelled', steps: [],
        started_at: '2026-12-03T04:49:05Z', completed_at: '2026-12-03T04:49:05Z',
        runner_id: null, runner_name: null};
    cancelled.jobs = [release];
    current.jobs.push({...clone(release), id: 144041464025,
        run_id: current.id, conclusion: 'skipped',
        started_at: '2026-12-03T05:43:51Z', completed_at: '2026-12-03T05:43:51Z'});
    evidence.runs.unshift(cancelled);
    return evidence;
}

test('a cancelled unexecuted release placeholder cannot veto later complete PR qualification', async () => {
    const evidence = cancelledReleaseEvidence();
    assert.deepEqual(evaluateEvidence(evidence), []);
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: true, number: 42, sha: merge});
    assert.equal(mock.reads.get('actions/runs'), 2);
    assert.equal(mock.reads.has('actions/jobs/144019019416/logs'), false);
    assert.equal(mock.reads.has('actions/jobs/144041464025/logs'), false);
    assert.equal(mock.writes.length, 1);
});

test('release failures and uncertain or executed cancellations retain their veto after later skips', () => {
    const mutations = [
        job => { job.conclusion = 'failure'; },
        job => { job.conclusion = 'timed_out'; },
        job => { job.status = 'in_progress'; job.conclusion = null; },
        job => { job.steps = [{name: 'Set up job', status: 'completed', conclusion: 'success'}]; },
        job => { delete job.steps; },
        job => { job.steps = null; },
        job => { delete job.id; },
        job => { job.id = 0; },
        job => { job.id = String(job.id); },
        job => { job.id = Number.MAX_SAFE_INTEGER + 1; },
        job => { job.runner_id = 123; job.runner_name = 'assigned-runner'; },
        job => { delete job.runner_id; },
        job => { job.runner_name = 'assigned-runner'; },
        job => { job.completed_at = '2026-12-03T04:49:06Z'; },
        job => { delete job.started_at; },
        job => { job.started_at = job.completed_at = 'invalid'; },
        job => { job.started_at = job.completed_at = '2026'; },
        job => { job.started_at = job.completed_at = 0; },
        job => { job.started_at = job.completed_at = '2026-02-31T04:49:05Z'; },
        job => { job.started_at = job.completed_at = '2026-13-03T04:49:05Z'; },
        job => { job.started_at = job.completed_at = '2026-12-03T24:49:05Z'; }
    ];
    for (const mutate of mutations) {
        const evidence = cancelledReleaseEvidence();
        mutate(evidence.runs[0].jobs[0]);
        assert.match(evaluateEvidence(evidence).join('\n'), /Qualification .*ci\.yml: release/);
    }
});

test('calendar-valid leap-day and fractional release-placeholder timestamps remain supported', () => {
    for (const timestamp of ['2028-02-29T04:49:05Z', '2026-12-03T04:49:05.123Z',
        '2026-12-03T04:49:05.1234567Z']) {
        const evidence = cancelledReleaseEvidence();
        evidence.runs[0].jobs[0].started_at = evidence.runs[0].jobs[0].completed_at = timestamp;
        assert.deepEqual(evaluateEvidence(evidence), []);
    }
});

test('ignoring an unexecuted release placeholder cannot clear an earlier executed release failure', () => {
    const evidence = cancelledReleaseEvidence();
    const earlier = clone(evidence.runs[0]);
    earlier.id--;
    earlier.check_suite_id--;
    earlier.conclusion = 'failure';
    earlier.jobs[0] = {...earlier.jobs[0], id: 144019019415, run_id: earlier.id,
        conclusion: 'failure', runner_id: 123, runner_name: 'assigned-runner',
        steps: [{name: 'Set up job', status: 'completed', conclusion: 'failure'}]};
    evidence.runs.unshift(earlier);
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification failure: .*ci\.yml: release/);
});

test('the release-placeholder exception cannot apply to selected or unknown jobs or another workflow', () => {
    for (const name of ['source', 'unknown-job', 'Release']) {
        const evidence = cancelledReleaseEvidence();
        evidence.runs[0].jobs[0].name = name;
        assert.match(evaluateEvidence(evidence).join('\n'), /Qualification cancelled/);
    }
    const evidence = cancelledReleaseEvidence();
    evidence.runs[0].path = workflows.sdl;
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification cancelled: .*sdl-bundles\.yml: release/);
});

test('a selected cancellation followed only by skips still cannot qualify', () => {
    const evidence = cancelledReleaseEvidence();
    const job = evidence.runs[0].jobs[0];
    job.name = 'source';
    for (const run of evidence.runs.slice(1)) for (const later of run.jobs) {
        if (later.name === 'source') later.conclusion = 'skipped';
    }
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification cancelled: .*ci\.yml: source/);
});

test('release-placeholder identity, workflow and independent-check failures still block integration', () => {
    for (const field of ['head_sha', 'run_id']) {
        const evidence = cancelledReleaseEvidence();
        evidence.runs[0].jobs[0][field] = field === 'head_sha' ? other : 123;
        assert.match(evaluateEvidence(evidence).join('\n'), /Job identity mismatch/);
    }
    const failedWorkflow = cancelledReleaseEvidence();
    failedWorkflow.runs.find(run => run.id === 10).conclusion = 'failure';
    assert.match(evaluateEvidence(failedWorkflow).join('\n'), /Latest workflow did not succeed/);
    const external = cancelledReleaseEvidence();
    external.checks.push({id: 1, name: 'release', head_sha: head,
        app: {id: 900, slug: 'review-bot'}, status: 'completed', conclusion: 'failure'});
    assert.match(evaluateEvidence(external).join('\n'), /Additional check is not successful: release/);
});

test('newer executions replace old failures but a later retry can block again', () => {
    const evidence = proof();
    const older = clone(evidence.runs[0]);
    older.id--;
    older.conclusion = 'failure';
    for (const job of older.jobs) { job.run_id = older.id; job.id -= 100; job.conclusion = 'failure'; }
    evidence.runs.unshift(older);
    assert.deepEqual(evaluateEvidence(evidence), []);
    const latest = evidence.runs[1];
    latest.jobs[0].status = 'in_progress'; latest.jobs[0].conclusion = null;
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification in_progress/);
});

test('rerunning an older workflow cannot hide a new failure behind a higher run ID', () => {
    const evidence = proof();
    const rerun = clone(evidence.runs[0]);
    rerun.id--;
    rerun.run_attempt = 2;
    for (const job of rerun.jobs) { job.run_id = rerun.id; job.id += 100; job.conclusion = 'failure'; }
    evidence.runs.push(rerun);
    assert.match(evaluateEvidence(evidence).join('\n'), /Qualification failure/);
});

test('not-yet-created jobs, job identity mismatches and invalid workflows fail closed', () => {
    for (const state of ['queued', 'job mismatch', 'workflow failure']) {
        const evidence = proof();
        if (state === 'queued') evidence.runs[0].status = 'queued';
        if (state === 'job mismatch') evidence.runs[0].jobs[0].head_sha = other;
        if (state === 'workflow failure') { evidence.runs[0].conclusion = 'failure'; evidence.runs[0].jobs = []; }
        assert.ok(evaluateEvidence(evidence).length, state);
    }
});

test('external checks and statuses veto merging, even with a misleading auto-merge name', () => {
    const evidence = proof();
    evidence.checks = [{id: 5, name: 'auto-merge', head_sha: head, app: {id: 900, slug: 'review-bot'},
        status: 'completed', conclusion: 'failure'}];
    assert.match(evaluateEvidence(evidence).join('\n'), /Additional check/);
    evidence.checks.push({...evidence.checks[0], id: 6, conclusion: 'success'});
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.statuses = [{id: 2, context: 'external/build', state: 'pending', creator: {id: 1}},
        {id: 1, context: 'external/build', state: 'success', creator: {id: 1}}];
    assert.match(evaluateEvidence(evidence).join('\n'), /Commit status/);
});

test('one status publisher cannot clear another publisher\'s failed context', () => {
    const evidence = proof();
    evidence.statuses = [
        {id: 1, context: 'security/scan', state: 'failure', creator: {id: 123}},
        {id: 2, context: 'security/scan', state: 'success', creator: {id: 456}}
    ];
    assert.match(evaluateEvidence(evidence).join('\n'), /Commit status is not successful: security\/scan/);
    evidence.statuses.push({id: 3, context: 'security/scan', state: 'success', creator: {id: 123}});
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.statuses.push({id: 4, context: 'security/scan', state: 'success'});
    assert.match(evaluateEvidence(evidence).join('\n'), /no publisher identity/);
});

function review(id, state, user = 7, submitted = id) {
    return {id, state, user: {id: user, login: `reviewer-${user}`},
        submitted_at: state === 'PENDING' ? null : new Date(Date.UTC(2026, 11, 1) + submitted * 1000).toISOString()};
}

test('active change requests veto a clean merge regardless of head or later commentary', async () => {
    const evidence = proof();
    evidence.reviews = [{...review(1, 'CHANGES_REQUESTED'), commit_id: other},
        review(2, 'COMMENTED'), review(3, 'PENDING')];
    assert.match(evaluateEvidence(evidence).join('\n'), /Changes requested by reviewer-7/);
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
});

test('reviewer approval or dismissal supersedes the earlier decision, without cross-user clearing', () => {
    const evidence = proof();
    evidence.reviews = [review(1, 'CHANGES_REQUESTED'), review(2, 'APPROVED', 8)];
    assert.match(evaluateEvidence(evidence).join('\n'), /Changes requested by reviewer-7/);
    evidence.reviews.push(review(3, 'APPROVED'));
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.reviews[2].state = 'DISMISSED';
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.reviews.push(review(4, 'CHANGES_REQUESTED'));
    assert.match(evaluateEvidence(evidence).join('\n'), /Changes requested by reviewer-7/);
    evidence.reviews[3].state = 'DISMISSED';
    evidence.reviews.push(review(5, 'COMMENTED'), review(6, 'PENDING'));
    assert.deepEqual(evaluateEvidence(evidence), []);
});

test('review decisions use submission order, not creation IDs of pending reviews', () => {
    const evidence = proof();
    evidence.reviews = [review(100, 'CHANGES_REQUESTED', 7, 1), review(2, 'APPROVED', 7, 2)];
    assert.deepEqual(evaluateEvidence(evidence), []);
    evidence.reviews.push(review(3, 'CHANGES_REQUESTED', 7, 3));
    assert.match(evaluateEvidence(evidence).join('\n'), /Changes requested/);
});

test('unidentified reviewers cannot clear one another and malformed opinions fail closed', () => {
    const evidence = proof();
    evidence.reviews = [{...review(1, 'CHANGES_REQUESTED'), user: null}, {...review(2, 'APPROVED'), user: null}];
    assert.match(evaluateEvidence(evidence).join('\n'), /Changes requested/);
    evidence.reviews = [{...review(1, 'APPROVED'), submitted_at: null}];
    assert.match(evaluateEvidence(evidence).join('\n'), /no submission identity/);
});

test('late change requests are re-read in the second complete preflight', async () => {
    const evidence = proof();
    const mock = fakeApi(evidence, {beforeRead(path, count, state) {
        if (path === 'pulls/42/reviews' && count === 2) state.reviews.push(review(1, 'CHANGES_REQUESTED'));
    }});
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.reads.get('pulls/42/reviews'), 2);
    assert.equal(mock.writes.length, 0);
});

test('a change request beyond the first one hundred reviews still vetoes merging', async () => {
    const evidence = proof();
    evidence.reviews = Array.from({length: 100}, (_, i) => review(i + 1, 'COMMENTED', i + 1));
    evidence.reviews.push(review(101, 'CHANGES_REQUESTED', 999));
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.reads.get('pulls/42/reviews'), 2);
    assert.equal(mock.writes.length, 0);
});

test('failed-job-only retries preserve unchanged successful siblings', async () => {
    const evidence = proof(['ci:hardware']);
    const run = evidence.runs[0];
    const first = clone(run.jobs).map(job => ({...job, run_attempt: 1}));
    first[0].conclusion = 'failure';
    const retried = {...first[0], id: first[0].id + 100, run_attempt: 2, conclusion: 'success'};
    run.run_attempt = 2;
    run.attemptJobs = {1: first, 2: [retried]};
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: true, number: 42, sha: merge});
    assert.equal(mock.reads.get(`actions/runs/${run.id}/attempts/1/jobs`), 2);
    assert.equal(mock.reads.get(`actions/runs/${run.id}/attempts/2/jobs`), 2);
});

for (const state of ['queued', 'in_progress', 'failure', 'skipped']) {
    test(`a ${state} retry cannot reuse the previous failed job as successful evidence`, async () => {
        const evidence = proof();
        const run = evidence.runs[0];
        const first = clone(run.jobs).map(job => ({...job, run_attempt: 1}));
        first[0].conclusion = 'failure';
        run.run_attempt = 2;
        run.status = ['queued', 'in_progress'].includes(state) ? state : 'completed';
        run.conclusion = run.status === 'completed' ? state : null;
        run.attemptJobs = {1: first, 2: run.status === 'completed'
            ? [{...first[0], id: first[0].id + 100, run_attempt: 2, conclusion: state}] : []};
        const mock = fakeApi(evidence);
        assert.deepEqual(await mock.run(), {merged: false});
        assert.equal(mock.writes.length, 0);
    });
}

test('a new retry appearing in the second preflight blocks the earlier success', async () => {
    const evidence = proof();
    const mock = fakeApi(evidence, {beforeRead(path, count, state) {
        if (path !== 'actions/runs' || count !== 2) return;
        const run = state.runs[0];
        run.attemptJobs = {1: clone(run.jobs), 2: []};
        run.run_attempt = 2;
        run.status = 'queued'; run.conclusion = null;
    }});
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
});

test('uncaptured or contradictory workflow attempt identities fail closed', async () => {
    const excessive = proof(); excessive.runs[0].run_attempt = 101;
    await assert.rejects(fakeApi(excessive).run(), /attempt count/);
    const mismatch = proof(); mismatch.runs[0].jobs[0].run_attempt = 2;
    const mock = fakeApi(mismatch);
    await assert.rejects(mock.run(), /attempt identity changed/);
    assert.equal(mock.writes.length, 0);
});

test('pagination includes a blocker beyond the first one hundred checks', async () => {
    const evidence = proof();
    evidence.checks = Array.from({length: 101}, (_, i) => ({id: i + 1, name: `check-${i}`, head_sha: head,
        app: {id: 900}, status: 'completed', conclusion: i === 100 ? 'failure' : 'success'}));
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.reads.get(`commits/${head}/check-runs`), 2);
    assert.equal(mock.writes.length, 0);
});

test('pagination rejects an incomplete or changing advertised inventory', async () => {
    await assert.rejects(collectPages(async () => ({total_count: 2, jobs: [{}]}), 'jobs', 'jobs'), /Incomplete/);
    let page = 0;
    await assert.rejects(collectPages(async () => ({total_count: ++page === 1 ? 101 : 102,
        jobs: page === 1 ? Array(100).fill({}) : [{}]}), 'jobs', 'jobs'), /changed during pagination/);
});

test('the only mutation is a head-leased merge after two complete qualifications', async () => {
    const evidence = proof();
    const mock = fakeApi(evidence);
    assert.deepEqual(await mock.run(), {merged: true, number: 42, sha: merge});
    assert.equal(mock.reads.get('actions/runs'), 2);
    assert.deepEqual(mock.writes, [{path: 'pulls/42/merge', method: 'PUT', body: {sha: head, merge_method: 'merge'}}]);
});

for (const change of ['draft', 'hold', 'closed', 'head', 'base', 'labels', 'merge', 'unknown mergeability']) {
    for (const detailRead of [2, 3]) {
        test(`${change} before preflight ${detailRead} prevents mutation`, async () => {
            const evidence = proof();
            const mock = fakeApi(evidence, {beforeRead(path, count, state) {
                if (path !== 'pulls/42' || count !== detailRead) return;
                if (change === 'draft') state.pr.draft = true;
                if (change === 'hold') state.pr.labels.push({name: 'hold'});
                if (change === 'closed') state.pr.state = 'closed';
                if (change === 'head') state.pr.head.sha = other;
                if (change === 'base') state.baseSha = other;
                if (change === 'labels') state.pr.labels.push({name: 'ci:compiler'});
                if (change === 'merge') state.pr.merge_commit_sha = other;
                if (change === 'unknown mergeability') state.pr.mergeable = null;
            }});
            assert.deepEqual(await mock.run(), {merged: false});
            assert.equal(mock.writes.length, 0);
        });
    }
}

test('a new pending check in the second preflight prevents a merge', async () => {
    const evidence = proof();
    const mock = fakeApi(evidence, {beforeRead(path, count, state) {
        if (path === `commits/${head}/check-runs` && count === 2) state.checks.push({id: 10, name: 'new-check',
            head_sha: head, app: {id: 900}, status: 'queued', conclusion: null});
    }});
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
});

test('unverified integration parents and stale trusted policy cannot merge', async () => {
    for (const options of [{parents: [{sha: other}, {sha: head}]}, {invocation: {policySha: other}}]) {
        const mock = fakeApi(proof(), options);
        assert.deepEqual(await mock.run(), {merged: false});
        assert.equal(mock.writes.length, 0);
    }
});

test('no merge is reported for an API refusal or an incomplete file list', async () => {
    const mock = fakeApi(proof(), {mergeResult: {merged: false, message: 'head changed'}});
    await assert.rejects(mock.run(), /did not merge.*head changed/);
    const evidence = proof(); evidence.pr.changed_files++;
    const incomplete = fakeApi(evidence);
    await assert.rejects(incomplete.run(), /Incomplete changed-file inventory/);
    assert.equal(incomplete.writes.length, 0);
});

test('workflow completions require a SHA and process only that candidate', async () => {
    await assert.rejects(fakeApi(proof(), {invocation: {eventName: 'workflow_run'}}).run(), /lacks a head SHA/);
    const mock = fakeApi(proof(), {invocation: {eventName: 'workflow_run', targetSha: other}});
    assert.deepEqual(await mock.run(), {merged: false});
    assert.equal(mock.writes.length, 0);
    assert.ok(ineligibleReason({...proof().pr, draft: true}, repo));
});

// Small, deliberately restrictive parser for the checked-in workflow matrix
// syntax. Unknown matrix syntax fails this contract instead of being ignored.
function matrixRows(block) {
    const match = block.match(/^      matrix:\n([\s\S]*?)(?=^    \S|$(?![\s\S]))/m);
    if (!match) return [{}];
    const text = match[1];
    const array = text.match(/^        (\w+): \[([^\]]+)\]\s*$/m);
    if (array) return array[2].split(',').map(value => ({[array[1]]: value.trim()}));
    assert.match(text, /^        include:/m);
    const rows = text.split(/^          - /m).slice(1).map(row => Object.fromEntries(
        [...row.matchAll(/(\w+): ([^,}\n]+)/g)].map(([, name, value]) => [name, value.trim()])));
    assert.ok(rows.length);
    return rows;
}

function selectedWorkflowJobs(path, labels) {
    const text = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const chunks = text.slice(text.indexOf('\njobs:') + 6).split(/^  ([\w-]+):\s*$/m);
    const names = [];
    const needs = {};
    for (let i = 1; i < chunks.length; i += 2) {
        const id = chunks[i], block = chunks[i + 1];
        const condition = block.match(/^    if: (.+)$/m);
        if (condition) {
            const expression = condition[1].replace(/^\$\{\{\s*|\s*\}\}$/g, '')
                .replaceAll('github.event.pull_request.labels.*.name', 'labels');
            const remainder = expression.replace(/needs\.native\.result|cancelled|github\.(?:event_name|ref_type|event\.(?:action|label\.name|pull_request\.draft))\b|inputs\.(?:suite|release_dry_run)\b|labels|contains|\b(?:true|false)\b|'[^']*'|[\s(),&|=!]/g, '');
            assert.equal(remainder, '', `${path}/${id}: supported selector grammar`);
            const selected = runInNewContext(expression, {labels, needs, cancelled: () => false, contains: (a, v) => a.includes(v), inputs: {},
                github: {event_name: 'pull_request', ref_type: 'branch',
                    event: {action: 'synchronize', label: {}, pull_request: {draft: false}}}}, {timeout: 100});
            if (!selected) { needs[id] = {result: 'skipped'}; continue; }
        }
        needs[id] = {result: 'success'};
        const explicit = block.match(/^    name: (.+)$/m)?.[1];
        for (const row of matrixRows(block)) {
            const name = explicit ? explicit.replace(/\$\{\{ matrix\.(\w+) \}\}/g, (_, field) => {
                assert.ok(row[field], `${path}/${id}: matrix field ${field}`); return row[field];
            }) : Object.keys(row).length ? `${id} (${Object.values(row).join(', ')})` : id;
            names.push(`${path}: ${name}`);
        }
    }
    return names;
}

test('qualification policy exactly matches real workflow selectors and expanded matrices', () => {
    const selections = [[], ...['compiler', 'hardware', 'targets', 'sdk', 'linux', 'wasm', 'riscv32', 'compact', 'full']
        .map(scope => [`ci:${scope}`]), ['ci:compiler', 'ci:hardware', 'ci:targets']];
    for (const labels of selections) {
        const actual = Object.values(workflows).flatMap(path => selectedWorkflowJobs(path, labels));
        const expected = expectedJobs(labels);
        // This job consumes the authenticated producer's artifact in a fresh
        // container. Its result contributes to the required workflow conclusion.
        if (expected.has(`${workflows.sdl}: Full SDL linux-x64`))
            expected.add(`${workflows.sdl}: Relocated Linux x64 installation`);
        assert.deepEqual([...expected].sort(), actual.sort(), labels.join(', ') || 'baseline');
    }
});

test('privileged workflow uses Actions-compatible triggers and only trusted checkout code', () => {
    const text = readFileSync(new URL('../workflows/auto-merge.yml', import.meta.url), 'utf8');
    assert.match(text, /^  workflow_run:/m);
    assert.doesNotMatch(text, /^  check_suite:|^  pull_request_target:/m);
    assert.match(text, /ref: \$\{\{ github.sha \}\}/);
    assert.match(text, /persist-credentials: false/);
    assert.match(text, /POLICY_SHA: \$\{\{ github.sha \}\}/);
    assert.match(text, /actions: read/);
    assert.doesNotMatch(text, /ref:.*(?:head_sha|head\.sha)|download-artifact|npm (?:install|ci)/);
    const trigger = text.split('    workflows:')[1].split('    types:')[0];
    const expectedNames = Object.values(workflows).map(path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
        .match(/^name: (.+)$/m)[1]);
    assert.deepEqual(trigger.trim().split('\n').map(line => line.trim().slice(2)).sort(), expectedNames.sort());
});
