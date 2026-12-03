// BSD-3-Clause. This policy runs only from a trusted default-branch checkout.
// It reads candidate metadata, never candidate files as executable code.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const workflow = name => `.github/workflows/${name}.yml`;
export const workflows = Object.freeze({
    ci: workflow('ci'), cpu: workflow('cpu-emulation'), sdl: workflow('sdl-bundles'),
    direct: workflow('direct-targets'), compact: workflow('compact-targets'), windows: workflow('windows-wasm')
});

// These are executed matrix names, not skipped pre-expansion placeholders.
// Contract tests compare this inventory with the actual workflow matrices.
export const jobGroups = Object.freeze({
    baseline: {[workflows.ci]: ['source', 'imported-history', 'board-targets']},
    compiler: {
        [workflows.ci]: ['Native x64', 'Native arm64', 'wasm',
            ...['ubuntu-24.04-arm', 'macos-15', 'macos-15-intel', 'windows-2025', 'windows-11-arm']
                .map(runner => `Portable CLI ${runner}`),
            'Native compiled C on macOS arm64', 'Native compiled C on macOS x64',
            'Native compiled C on Windows x64', 'Native compiled C on Windows ARM64'],
        [workflows.cpu]: ['linux-armv7 on cortex-a7', 'linux-arm64 on cortex-a53'],
        [workflows.sdl]: ['Full SDL linux-x64', 'Full SDL linux-arm64', 'Full SDL ARMv7 CPU execution',
            ...['macos-arm64', 'macos-x64', 'windows-x64', 'windows-arm64'].map(target => `Full native SDL ${target}`),
            'Full SDL single offline HTML page'],
        [workflows.windows]: ['Windows x64 builds and executes WebAssembly']
    },
    hardware: {[workflows.ci]: ['wasm', 'Compiled BASIC on arduino-uno', 'Compiled BASIC on pico']},
    sdk: {[workflows.direct]: ['microbit-v2', 'esp8266', 'stm32', 'pybadge', 'esp32', 'esp32-c3', 'esp32-s3']
        .map(target => `sdk (${target})`)},
    linux: {[workflows.direct]: [
        'linux (lx386, i686-linux-gnu, qemu-i386)',
        'linux (lxthumb2, arm-linux-gnueabihf, qemu-arm)',
        'linux (lxppc, powerpc-linux-gnu, qemu-ppc)',
        'linux (lx68k, m68k-linux-gnu, qemu-m68k)']},
    wasm: {[workflows.direct]: ['wasm'], [workflows.windows]: ['Windows x64 builds and executes WebAssembly']},
    riscv32: {[workflows.direct]: ['riscv32']},
    compact: {[workflows.compact]: ['compact']}
});

const scopes = new Set(['full', 'compiler', 'hardware', 'targets', 'sdk', 'linux', 'wasm', 'riscv32', 'compact']);
const shaPattern = /^[a-f0-9]{40}$/;
const key = (path, name) => `${path}: ${name}`;
const labelsOf = pr => (pr.labels || []).map(label => String(label.name || '').toLowerCase()).sort();
const successful = item => item.status === 'completed' && item.conclusion === 'success';
const skipped = item => item.status === 'completed' && item.conclusion === 'skipped';

export function expectedJobs(labels) {
    const groups = new Set(['baseline']);
    for (const label of labels) {
        if (!label.startsWith('ci:')) continue;
        const scope = label.slice(3);
        if (!scopes.has(scope)) throw new Error(`Unknown qualification label: ${label}`);
        if (scope === 'full') Object.keys(jobGroups).forEach(group => groups.add(group));
        else if (scope === 'targets') ['sdk', 'linux', 'wasm', 'riscv32', 'compact'].forEach(group => groups.add(group));
        else groups.add(scope);
    }
    const expected = new Set();
    for (const group of groups) for (const [path, names] of Object.entries(jobGroups[group])) {
        for (const name of names) expected.add(key(path, name));
    }
    return expected;
}

export function ineligibleReason(pr, repo) {
    if (pr.state !== 'open' || pr.merged || pr.draft !== false) return 'PR is closed, merged, or draft';
    if (pr.head?.repo?.full_name !== repo || pr.base?.repo?.full_name !== repo || pr.base?.ref !== 'main') {
        return 'PR must have same-repository head and main base';
    }
    if (!shaPattern.test(pr.head.sha) || !shaPattern.test(pr.base.sha)) return 'Missing commit identity';
    if (labelsOf(pr).some(label => label === 'hold' || label === 'do-not-merge')) return 'PR is on hold';
    return null;
}

// Fail if the API truncates or changes a collection while it is being read.
// Pagination applies to PRs, files, runs, jobs, checks and commit statuses.
export async function collectPages(api, endpoint, field = null) {
    const all = [];
    let advertised;
    for (let page = 1; page <= 100; page++) {
        const response = await api(`${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
        const items = field ? response?.[field] : response;
        if (!Array.isArray(items)) throw new Error(`Invalid paginated response: ${endpoint}`);
        if (field && Number.isInteger(response.total_count)) {
            if (advertised !== undefined && advertised !== response.total_count) throw new Error('Collection changed during pagination');
            advertised = response.total_count;
        }
        all.push(...items);
        if (items.length < 100) {
            if (advertised !== undefined && advertised !== all.length) throw new Error(`Incomplete collection: ${endpoint}`);
            return all;
        }
    }
    throw new Error(`Pagination limit reached: ${endpoint}`);
}

function currentIntegration(run, pr, repo, baseSha) {
    // GitHub updates these PR associations after a retarget/base advance.
    // They select possible runs; only each job's immutable checkout log below
    // can establish which test-merge actually executed.
    return run.event === 'pull_request' && run.head_sha === pr.head.sha &&
        run.head_repository?.full_name === repo && run.repository?.full_name === repo &&
        run.pull_requests?.some(item => item.number === pr.number &&
            item.head?.sha === pr.head.sha && item.base?.sha === baseSha && item.base?.ref === 'main');
}

const checkoutAction = 'actions/checkout@11d5960a326750d5838078e36cf38b85af677262';

export function checkoutShaFromLog(log, repo, prNumber) {
    if (typeof log !== 'string' || Buffer.byteLength(log) > 32 * 1024 * 1024) {
        throw new Error('Checkout log is unavailable or exceeds the 32 MiB limit');
    }
    const lines = log.replace(/^\uFEFF/, '').split(/\r?\n/)
        .map(line => line.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z /, ''));
    const start = lines.findIndex(line => line.startsWith('##[group]Run '));
    if (start < 0 || lines[start] !== `##[group]Run ${checkoutAction}`) {
        throw new Error('First executed step is not the pinned checkout action');
    }
    // Restrict evidence to the initial checkout, before any candidate command
    // or later SDK checkout can print a hash. All selected jobs start this way.
    const next = lines.findIndex((line, index) => index > start && line.startsWith('##[group]Run '));
    if (next < 0) throw new Error('Checkout log has no following step boundary');
    const checkout = lines.slice(start, next);
    if (!checkout.includes(`  repository: ${repo}`) || !checkout.includes(`Syncing repository: ${repo}`)) {
        throw new Error('Checkout log does not identify the candidate repository');
    }
    const ref = `refs/remotes/pull/${prNumber}/merge`;
    const fetched = [], checked = [], reported = [];
    for (let index = 0; index < checkout.length; index++) {
        // The pinned action uses an absolute git path; Windows quotes git.exe.
        const command = checkout[index].match(/^\[command\](?:"[^"\r\n]*[\\/]git(?:\.exe)?"|[^\s\r\n]*[\\/]git(?:\.exe)?|git(?:\.exe)?) (.+)$/)?.[1];
        if (!command) continue;
        if (/^(?:-c protocol\.version=2 )?fetch /.test(command)) {
            for (const match of command.matchAll(/(?:^| )\+([a-f0-9]{40}):(refs\/remotes\/pull\/\d+\/merge)(?= |$)/g)) {
                if (match[2] !== ref) throw new Error('Checkout fetched a different pull request');
                fetched.push(match[1]);
            }
        }
        if (command.startsWith('checkout ')) checked.push(command);
        if (command === 'log -1 --format=%H') reported.push(checkout[index + 1]);
    }
    if (!fetched.length || checked.length !== 1 || checked[0] !== `checkout --progress --force ${ref}` ||
            reported.length !== 1 || !shaPattern.test(reported[0]) || fetched.some(sha => sha !== reported[0])) {
        throw new Error('Checkout fetch, ref and final commit do not agree');
    }
    return reported[0];
}

function newest(a, b) {
    // Rerunning an older workflow creates newer jobs without changing run.id.
    if (b && a.run.id === b.run.id && a.job.collectedAttempt !== b.job.collectedAttempt) {
        return a.job.collectedAttempt > b.job.collectedAttempt;
    }
    return !b || a.job.id > b.job.id;
}

function cancelledReleasePlaceholder(run, job) {
    // ci.yml never selects release on pull_request. GitHub may nevertheless
    // mark its unscheduled placeholder cancelled when an earlier PR run is
    // replaced. Only an explicit no-runner, no-step, zero-duration record is
    // ignorable; executed failures and uncertain metadata retain their veto.
    if (run.path !== workflows.ci || job.name !== 'release' ||
            job.status !== 'completed' || job.conclusion !== 'cancelled' ||
            !Number.isSafeInteger(job.id) || job.id <= 0 ||
            job.runner_id !== null || job.runner_name !== null ||
            !Array.isArray(job.steps) || job.steps.length !== 0) return false;
    const started = Date.parse(job.started_at || '');
    return typeof job.started_at === 'string' && job.started_at === job.completed_at &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(job.started_at) &&
        Number.isFinite(started) &&
        new Date(started).toISOString().slice(0, 19) === job.started_at.slice(0, 19);
}

function reviewBlocks(reviews) {
    const reasons = [], decisions = new Map();
    for (const review of reviews) {
        if (review.state === 'COMMENTED' || review.state === 'PENDING') continue;
        if (!['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state)) {
            reasons.push(`Unknown review state: ${review.state}`); continue;
        }
        const submitted = Date.parse(review.submitted_at || '');
        if (!Number.isFinite(submitted)) { reasons.push(`Review has no submission identity: ${review.id}`); continue; }
        // Deleted or otherwise unidentified reviewers cannot cancel one
        // another's requests. A dismissal updates the original review record.
        const user = Number.isSafeInteger(review.user?.id) ? `id:${review.user.id}` : `unknown:${review.id}`;
        const previous = decisions.get(user);
        if (!previous || submitted > previous.submitted ||
            (submitted === previous.submitted && review.id > previous.review.id)) {
            decisions.set(user, {submitted, review});
        }
    }
    // A latest dismissal clears that reviewer's preceding decision, rather
    // than resurrecting an older request. Comments and pending reviews above
    // are not new decisions and cannot clear an active request for changes.
    for (const {review} of decisions.values()) if (review.state === 'CHANGES_REQUESTED') {
        reasons.push(`Changes requested by ${review.user?.login || `reviewer ${review.user?.id ?? review.id}`}`);
    }
    return reasons;
}

export function evaluateEvidence({pr, repo, baseSha, files, runs, checks, statuses, reviews = []}) {
    const reasons = [];
    if (pr.base.sha !== baseSha) reasons.push('PR metadata does not identify current main');
    const labels = labelsOf(pr);
    // Baseline-only qualification is intentionally sufficient for Markdown.
    // Code changes must request the compiler suite; labels request scheduling,
    // and only the actual successful jobs below provide evidence.
    if (!files.length || files.some(file => !/\.md$/i.test(file.filename) ||
            (file.previous_filename && !/\.md$/i.test(file.previous_filename)))) {
        if (!labels.includes('ci:compiler') && !labels.includes('ci:full')) {
            reasons.push('Changes outside Markdown require ci:compiler or ci:full');
        }
    }
    let expected;
    try { expected = expectedJobs(labels); }
    catch (error) { return [error.message]; }

    const latest = new Map();
    const eligible = runs.filter(run => currentIntegration(run, pr, repo, baseSha));
    const latestRun = new Map();
    for (const run of eligible) {
        const previous = latestRun.get(run.path);
        const started = Date.parse(run.run_started_at || run.created_at || '') || run.id;
        const previousStarted = previous && (Date.parse(previous.run_started_at || previous.created_at || '') || previous.id);
        if (!previous || started > previousStarted) latestRun.set(run.path, run);
        if (run.status !== 'completed') reasons.push(`Workflow still ${run.status}: ${run.path} (${run.id})`);
        for (const job of run.jobs) {
            if (job.run_id !== run.id || job.head_sha !== pr.head.sha) {
                reasons.push(`Job identity mismatch: ${run.path} / ${job.name}`);
                continue;
            }
            // An unrelated label may create skipped jobs after a real pass.
            // A skipped job never erases execution evidence or satisfies a gate.
            if (skipped(job)) continue;
            const name = key(run.path, job.name), item = {run, job};
            if (!expected.has(name) && cancelledReleasePlaceholder(run, job)) continue;
            if (newest(item, latest.get(name))) latest.set(name, item);
        }
    }
    for (const name of expected) {
        if (!latest.has(name)) reasons.push(`Missing executed qualification: ${name}`);
    }
    for (const [name, {job}] of latest) {
        if (!successful(job)) reasons.push(`Qualification ${job.conclusion || job.status}: ${name}`);
        else if (expected.has(name) && (!shaPattern.test(pr.merge_commit_sha || '') ||
                job.checkoutSha !== pr.merge_commit_sha)) {
            reasons.push(`Unverified current test-merge checkout: ${name}${job.checkoutError ? ` (${job.checkoutError})` : ''}`);
        }
    }
    // An invalid workflow can fail before creating any jobs.
    for (const run of latestRun.values()) {
        if (run.status === 'completed' && !['success', 'skipped'].includes(run.conclusion)) {
            reasons.push(`Latest workflow did not succeed: ${run.path} (${run.conclusion})`);
        }
    }

    // Action jobs above are resolved by workflow identity (not duplicate job
    // names across unrelated workflows). Independently reported checks and
    // commit statuses remain additional vetoes, with their latest result used.
    const suiteIds = new Set(runs.map(run => run.check_suite_id));
    const external = new Map();
    for (const check of checks) {
        if (check.head_sha !== pr.head.sha) { reasons.push('Check head changed'); continue; }
        if (check.app?.slug === 'github-actions' && suiteIds.has(check.check_suite?.id)) continue;
        const name = `${check.app?.id ?? 'unknown'}:${check.name}`;
        if (!external.has(name) || check.id > external.get(name).id) external.set(name, check);
    }
    for (const check of external.values()) if (!successful(check)) reasons.push(`Additional check is not successful: ${check.name}`);
    const latestStatuses = new Map();
    for (const status of statuses) {
        if (!Number.isSafeInteger(status.creator?.id)) {
            reasons.push(`Commit status has no publisher identity: ${status.context}`); continue;
        }
        const name = `${status.creator.id}:${status.context}`;
        if (!latestStatuses.has(name) || status.id > latestStatuses.get(name).id) {
            latestStatuses.set(name, status);
        }
    }
    for (const status of latestStatuses.values()) if (status.state !== 'success') reasons.push(`Commit status is not successful: ${status.context}`);
    reasons.push(...reviewBlocks(reviews));
    return [...new Set(reasons)];
}

function fingerprint(pr, baseSha) {
    return JSON.stringify({number: pr.number, head: pr.head.sha, base: baseSha,
        merge: pr.merge_commit_sha, labels: labelsOf(pr)});
}

async function integrationIdentity(api, repo, pr, baseSha) {
    if (pr.base.sha !== baseSha || pr.mergeable !== true || pr.mergeable_state !== 'clean' ||
        !shaPattern.test(pr.merge_commit_sha || '')) return false;
    const commit = await api(`repos/${repo}/git/commits/${pr.merge_commit_sha}`);
    return commit.sha === pr.merge_commit_sha && commit.parents?.length === 2 &&
        commit.parents[0].sha === baseSha && commit.parents[1].sha === pr.head.sha;
}

async function snapshot(api, repo, pr, baseSha, gateRunId, checkoutCache) {
    const root = `repos/${repo}`;
    const files = await collectPages(api, `${root}/pulls/${pr.number}/files`);
    if (!Number.isInteger(pr.changed_files) || files.length !== pr.changed_files) throw new Error('Incomplete changed-file inventory');
    const runs = (await collectPages(api, `${root}/actions/runs?head_sha=${pr.head.sha}`, 'workflow_runs'))
        .filter(run => String(run.id) !== String(gateRunId));
    const selected = expectedJobs(labelsOf(pr));
    // Run attempts and job pages must belong to the same snapshot. A retry or
    // concurrent qualification will be noticed by the second preflight below.
    for (const run of runs) {
        run.jobs = [];
        if (!currentIntegration(run, pr, repo, baseSha)) continue;
        if (!Number.isInteger(run.run_attempt) || run.run_attempt < 1 || run.run_attempt > 100) {
            throw new Error(`Invalid or excessive workflow attempt count: ${run.id}`);
        }
        // A failed-job-only retry omits the already successful siblings. Read
        // each captured attempt so those successes remain available, while a
        // newer executed failure/pending job still overrides its own history.
        for (let attempt = 1; attempt <= run.run_attempt; attempt++) {
            const jobs = await collectPages(api, `${root}/actions/runs/${run.id}/attempts/${attempt}/jobs`, 'jobs');
            for (const job of jobs) {
                if (job.run_attempt !== undefined && job.run_attempt !== attempt) throw new Error('Job attempt identity changed');
                const observed = {...job, collectedAttempt: attempt, checkoutSha: undefined, checkoutError: undefined};
                if (successful(job) && selected.has(key(run.path, job.name))) {
                    try {
                        if (!Number.isSafeInteger(job.id) || job.id <= 0) throw new Error('Invalid job ID');
                        const cacheKey = `${pr.number}/${job.id}`;
                        if (!checkoutCache.has(cacheKey)) {
                            const log = await api(`${root}/actions/jobs/${job.id}/logs`, {responseType: 'text'});
                            checkoutCache.set(cacheKey, checkoutShaFromLog(log, repo, pr.number));
                        }
                        observed.checkoutSha = checkoutCache.get(cacheKey);
                    } catch {
                        // Missing/deleted logs, redirects/API failures and changed
                        // action output are not qualification. Do not echo logs or
                        // an API exception that might contain sensitive output.
                        observed.checkoutError = 'checkout evidence unavailable or invalid';
                    }
                }
                run.jobs.push(observed);
            }
        }
    }
    const checks = await collectPages(api, `${root}/commits/${pr.head.sha}/check-runs?filter=all`, 'check_runs');
    const statuses = await collectPages(api, `${root}/commits/${pr.head.sha}/statuses`);
    const reviews = await collectPages(api, `${root}/pulls/${pr.number}/reviews`);
    return {pr, repo, baseSha, files, runs, checks, statuses, reviews};
}

export async function runAutoMerge({api, repo, policySha, targetSha = '', eventName = 'workflow_dispatch', gateRunId = '', log = console.log}) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !shaPattern.test(policySha || '')) throw new Error('Invalid trusted repository or policy SHA');
    if (eventName !== 'workflow_dispatch' && eventName !== 'workflow_run') throw new Error('Unsupported auto-merge event');
    if (eventName === 'workflow_run' && !shaPattern.test(targetSha)) throw new Error('Workflow completion lacks a head SHA');
    const root = `repos/${repo}`;
    // Completed job IDs and their checkout logs are immutable. Reuse only parsed
    // identities within this invocation; run/job status is still read twice.
    const checkoutCache = new Map();
    const mainSha = async () => (await api(`${root}/git/ref/heads/main`)).object?.sha;
    if (await mainSha() !== policySha) { log('main advanced beyond the trusted policy checkout; waiting for a fresh invocation.'); return {merged: false}; }
    const prs = await collectPages(api, `${root}/pulls?state=open&base=main`);
    for (const candidate of prs) {
        if (targetSha && candidate.head?.sha !== targetSha) continue;
        let pr = await api(`${root}/pulls/${candidate.number}`);
        if (targetSha && pr.head?.sha !== targetSha) continue;
        const reject = ineligibleReason(pr, repo);
        if (reject) { log(`PR #${pr.number}: ${reject}`); continue; }
        const baseSha = await mainSha();
        if (baseSha !== policySha) return {merged: false};
        if (!await integrationIdentity(api, repo, pr, baseSha)) {
            log(`PR #${pr.number}: current clean test-merge identity is not available.`); continue;
        }
        const identity = fingerprint(pr, baseSha);
        let reasons = evaluateEvidence(await snapshot(api, repo, pr, baseSha, gateRunId, checkoutCache));
        if (reasons.length) { log(`PR #${pr.number}: waiting\n${reasons.join('\n')}`); continue; }

        // Read everything again to catch head/base/label/draft changes, retries,
        // newly queued jobs and failed checks while pagination was in progress.
        pr = await api(`${root}/pulls/${candidate.number}`);
        if (ineligibleReason(pr, repo) || fingerprint(pr, await mainSha()) !== identity ||
            !await integrationIdentity(api, repo, pr, baseSha)) {
            log(`PR #${candidate.number}: eligibility or integration changed; waiting.`); continue;
        }
        reasons = evaluateEvidence(await snapshot(api, repo, pr, baseSha, gateRunId, checkoutCache));
        if (reasons.length) { log(`PR #${pr.number}: qualification changed; waiting\n${reasons.join('\n')}`); continue; }
        const finalPr = await api(`${root}/pulls/${pr.number}`);
        if (ineligibleReason(finalPr, repo) || fingerprint(finalPr, await mainSha()) !== identity ||
            finalPr.mergeable !== true || finalPr.mergeable_state !== 'clean') {
            log(`PR #${pr.number}: final eligibility changed; waiting.`); continue;
        }
        // GitHub leases the head SHA here. REST does not offer a base-SHA
        // lease; the immediate base recheck and one-merge limit are conservative
        // safeguards, not an atomic guarantee against another actor merging.
        const result = await api(`${root}/pulls/${pr.number}/merge`, {method: 'PUT', body: {sha: pr.head.sha, merge_method: 'merge'}});
        if (result?.merged !== true) throw new Error(`GitHub did not merge PR #${pr.number}: ${result?.message || 'missing result'}`);
        log(`Merged PR #${pr.number} at ${result.sha}.`);
        return {merged: true, number: pr.number, sha: result.sha};
    }
    return {merged: false};
}

export function githubApi(endpoint, options = {}, execute = execFileSync) {
    const args = ['api', endpoint, '--method', options.method || 'GET'];
    if (options.body) args.push('--input', '-');
    const execution = {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
        input: options.body ? JSON.stringify(options.body) : undefined, maxBuffer: 32 * 1024 * 1024};
    let output;
    try {
        output = execute('gh', args, execution);
    } catch (error) {
        // Newer gh refuses escaped non-JSON text even when stdout is a pipe.
        // Only retry its exact refusal for an immutable job-log read. Older gh
        // never emits this refusal, so it never receives the unsupported flag.
        // Both streams stay captured; downloaded text is never terminal output.
        if (options.responseType !== 'text' || (options.method || 'GET') !== 'GET' || options.body ||
            !/^repos\/[\w.-]+\/[\w.-]+\/actions\/jobs\/[1-9]\d*\/logs$/.test(endpoint) ||
            error.status !== 1 || error.signal !== null || error.stdout !== '' ||
            error.stderr !== 'the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway\n') throw error;
        output = execute('gh', [...args, '--allow-escape-sequences'], execution);
    }
    return options.responseType === 'text' ? output : JSON.parse(output);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    runAutoMerge({api: githubApi, repo: process.env.REPO, policySha: process.env.POLICY_SHA,
        targetSha: process.env.HEAD_SHA || '', eventName: process.env.EVENT_NAME,
        gateRunId: process.env.GATE_RUN_ID}).catch(error => {
        console.error(`Auto-merge refused: ${error.message}`);
        process.exitCode = 1;
    });
}
