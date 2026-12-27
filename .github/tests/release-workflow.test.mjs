// Exercise the actual workflow conditions, including a dispatch against a
// valid version tag. No workflow or release is dispatched by these tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {verifySDLInteractionCases} from '../scripts/verify-sdl-interaction-cases.mjs';

const workflow = readFileSync(new URL('../workflows/ci.yml', import.meta.url), 'utf8');
const releaseParts = workflow.split(/^  release:[ \t]*$/m);
assert.equal(releaseParts.length, 2, 'exactly one release job');
const release = releaseParts[1].split(/^  [\w-]+:[ \t]*$/m)[0];
const publishParts = release.split(/^      - name: Publish the release[ \t]*$/m);
assert.equal(publishParts.length, 2, 'exactly one publication step');
const publish = publishParts[1].split(/^      - /m)[0];

function condition(block, indent) {
    const match = block.match(new RegExp(`^ {${indent}}if: \\$\\{\\{ (.+) \\}\\}$`, 'm'));
    assert.ok(match, 'a single-line workflow condition is present');
    const expression = match[1];
    // These gates use only boolean operators, string comparisons and the
    // three context fields below, whose semantics agree in Actions and JS.
    // Refuse syntax outside that subset so this cannot silently become an
    // incomplete evaluator if the workflow changes to use Actions functions.
    const unsupported = expression.replace(/github\.(?:event_name|ref_type)|inputs\.release_dry_run|'[^']*'|[\s()&|=!]/g, '');
    assert.equal(unsupported, '', 'workflow condition stays in the tested boolean subset');
    return context => Boolean(runInNewContext(expression, context, {timeout: 100}));
}

const stage = condition(release, 4);
const publishRelease = condition(publish, 8);
const desktops = condition(jobBlock(workflow, 'release-desktop'), 4);
const cases = [
    {name: 'branch push', event: 'push', ref: 'branch', staged: false, published: false},
    {name: 'release tag push', event: 'push', ref: 'tag', staged: true, published: true},
    {name: 'pull request', event: 'pull_request', ref: 'branch', staged: false, published: false},
    {name: 'other event on a tag', event: 'repository_dispatch', ref: 'tag', dry: true, staged: false, published: false},
    ...['branch', 'tag'].flatMap(ref => [
        {name: `dispatch on ${ref}, input omitted`, event: 'workflow_dispatch', ref, staged: false, published: false},
        {name: `dispatch on ${ref}, dry run false`, event: 'workflow_dispatch', ref, dry: false, staged: false, published: false},
        {name: `dispatch on ${ref}, dry run true`, event: 'workflow_dispatch', ref, dry: true, staged: true, published: false}
    ])
];

for (const item of cases) {
    test(`release event policy: ${item.name}`, () => {
        const context = {github: {event_name: item.event, ref_type: item.ref},
            inputs: item.dry === undefined ? {} : {release_dry_run: item.dry}};
        assert.equal(stage(context), item.staged, 'release job selection');
        assert.equal(desktops(context), item.staged, 'desktop release build selection');
        assert.equal(publishRelease(context), item.published, 'publication step selection');
    });
}

test('one tagged commit supplies all desktop packages and both WASM variants', () => {
    const desktop = jobBlock(workflow, 'release-desktop');
    const preview = readFileSync(new URL('../workflows/ide-macos-preview.yml', import.meta.url), 'utf8');
    const platforms = ['macos-arm64', 'macos-x64', 'linux-arm64', 'linux-x64', 'windows-arm64', 'windows-x64'];
    assert.ok(desktop.includes('platform: [' + platforms.join(', ') + ']'));
    assert.ok(desktop.includes('uses: ./.github/workflows/ide-macos-preview.yml'));
    assert.ok(release.includes('needs: [source, native, wasm, portable-cli, release-desktop]'));
    assert.ok(release.includes('for target in ' + platforms.join(' ') + '; do'));
    const desktopArtifact = 'name: ${{ inputs.platform }}-compiled-ide-package-${{ github.sha }}';
    for (const name of ['preview', 'linux', 'windows']) assert.ok(jobBlock(preview, name).includes(desktopArtifact));
    const providerArtifact = 'name: crispbasic-wasm-crisplib-${{ github.sha }}';
    assert.ok(jobBlock(workflow, 'wasm').includes(providerArtifact));
    assert.ok(release.includes(providerArtifact));
    assert.match(release, /sha256sum -- crispbasic-wasm-crisplib.tar.gz crispbasic-ides-\*/);
    assert.doesNotMatch(release, /sha256sum -- \*\.tar\.gz/);
});

test('the existing Linux release jobs qualify SDKs for the exact release commit', () => {
    const desktop = jobBlock(workflow, 'release-desktop');
    const preview = readFileSync(new URL('../workflows/ide-macos-preview.yml', import.meta.url), 'utf8');
    const linux = jobBlock(preview, 'linux');
    assert.ok(desktop.includes("linux_sdk: ${{ startsWith(matrix.platform, 'linux-') }}"));
    assert.match(linux, /Stage and verify the Linux SDK offline\n\s+if: inputs.linux_sdk/);
    assert.match(linux, /qualify-linux-desktop-sdk\.sh "\$CRISP_BASIC_TARGET" "\.build\/sdl\/native\/\$CRISP_BASIC_TARGET\/runtime"/);
    assert.ok(linux.includes('name: crispbasic-${{ inputs.platform }}-desktop-sdk-${{ github.sha }}'));
    assert.ok(release.includes("pattern: 'crispbasic-linux-*-desktop-sdk-${{ github.sha }}'"));
    assert.match(release, /--linux-sdk "\$RUNNER_TEMP\/linux-sdk" --source-commit "\$GITHUB_SHA"/);
});

test('release staging checks the source package before restoring built assets', () => {
    const inventory = release.indexOf('- name: Verify the release source package and changelog');
    const download = release.indexOf('- name: Restore this commit\'s qualified WASM build');
    assert.ok(inventory >= 0 && inventory < download);
    const step = release.slice(inventory, download);
    assert.match(step, /version=\$\{TAG#v\}/);
    assert.match(step, /require\('\.\/package\.json'\)\.version/);
    assert.match(step, /npm run verify:release -- --version "\$version" --require-changelog --require-clean-git/);
});

// Evaluate the actual workflow expressions. Unknown expression syntax must fail
// rather than silently selecting the wrong qualification tier.
const qualificationFiles = ['ci.yml', 'cpu-emulation.yml', 'sdl-bundles.yml',
    'direct-targets.yml', 'compact-targets.yml'];
const qualificationWorkflows = Object.fromEntries(qualificationFiles.map(name =>
    [name, readFileSync(new URL('../workflows/' + name, import.meta.url), 'utf8')]));

function jobBlock(contents, name) {
    const parts = contents.split(new RegExp('^  ' + name + ':[ \\t]*$', 'm'));
    assert.equal(parts.length, 2, 'exactly one ' + name + ' job');
    return parts[1].split(/^  [\w-]+:[ \t]*$/m)[0];
}

function actionsValue(expression, context) {
    const translated = expression.replaceAll('github.event.pull_request.labels.*.name', 'labelNames');
    const unsupported = translated.replace(
        /github\.(?:event_name|ref_type|workflow|ref|event\.(?:action|label\.name|pull_request\.draft))\b|inputs\.(?:suite|release_dry_run)\b|labelNames|contains|\b(?:true|false)\b|'[^']*'|[\s(),&|=!]/g, '');
    assert.equal(unsupported, '', 'workflow expression stays in the tested subset');
    return runInNewContext(translated, context, {timeout: 100});
}

function qualificationContext(item = {}) {
    return {
        github: {
            event_name: item.event || 'pull_request', ref_type: item.refType || 'branch',
            workflow: item.workflow || 'qualification', ref: item.ref || 'refs/pull/42/merge',
            event: {action: item.action || 'synchronize', label: {name: item.label || ''},
                pull_request: {draft: item.draft || false}}
        },
        inputs: {suite: item.suite || 'all', release_dry_run: item.releaseDryRun || false},
        labelNames: item.labels || [],
        contains: (values, value) => values.includes(value)
    };
}

function jobSelected(filename, name, item) {
    const block = jobBlock(qualificationWorkflows[filename], name);
    const match = block.match(/^    if: \$\{\{ (.+) \}\}$/m);
    assert.ok(match, filename + ': ' + name + ' has an explicit selection gate');
    return Boolean(actionsValue(match[1], qualificationContext(item)));
}

test('one source checkout covers ancestry, package and pinned supplier for releases', () => {
    const source = jobBlock(workflow, 'source');
    assert.match(source, /fetch-depth: 0/);
    assert.match(source, /git merge-base --is-ancestor 7626346440b7dad4691b2e9e782ad2bf3e1e083e HEAD/);
    assert.match(source, /node scripts\/sync-board-targets.mjs --check/);
    assert.match(source, /node \.github\/scripts\/check-vendor-export.mjs/);
    assert.doesNotMatch(jobBlock(workflow, 'native'), /npm test|check-vendor-export/);
    assert.doesNotMatch(workflow, /^  (?:board-targets|imported-history):/m);
    assert.match(workflow, /^    branches: \[main\]$/m);
    assert.match(workflow, /^    tags: \['v\*'\]$/m);
    for (const name of ['cpu-emulation.yml', 'sdl-bundles.yml'])
        assert.doesNotMatch(qualificationWorkflows[name], /^  push:/m);
});

test('qualification labels select every host job and its WASM prerequisite', () => {
    const jobNames = ['native', 'wasm', 'portable-cli', 'compiled-boards', 'macos-compiler', 'windows-compiler', 'windows-arm64-compiler'];
    const dependent = ['portable-cli', 'compiled-boards', 'macos-compiler', 'windows-compiler', 'windows-arm64-compiler'];
    for (const name of dependent) {
        assert.match(jobBlock(workflow, name), /^    needs: wasm\s*$/m,
            name + ' consumes this revision\'s independent WASM reference');
    }
    const none = [false, false, false, false, false, false, false];
    const hardware = [false, true, false, true, false, false, false];
    const compiler = [true, true, true, false, true, true, true];
    const all = [true, true, true, true, true, true, true];
    const selections = [
        {name: 'hardware-only synchronize', labels: ['ci:hardware'], want: hardware},
        {name: 'new hardware label', labels: ['ci:hardware'], action: 'labeled', label: 'ci:hardware', want: hardware},
        {name: 'hardware label on compiler PR', labels: ['ci:compiler', 'ci:hardware'],
            action: 'labeled', label: 'ci:hardware', want: hardware},
        {name: 'unlabelled PR', action: 'opened', want: none},
        {name: 'ordinary branch push', event: 'push', want: none},
        {name: 'unrelated new label', labels: ['ci:full', 'documentation'],
            action: 'labeled', label: 'documentation', want: none},
        {name: 'targets label on full PR', labels: ['ci:full', 'ci:targets'],
            action: 'labeled', label: 'ci:targets', want: none},
        {name: 'compiler-only synchronize', labels: ['ci:compiler'], want: compiler},
        {name: 'new compiler label', labels: ['ci:compiler'], action: 'labeled', label: 'ci:compiler', want: compiler},
        {name: 'full synchronize', labels: ['ci:full'], want: all},
        {name: 'full reopened', labels: ['ci:full'], action: 'reopened', want: all},
        {name: 'full ready for review', labels: ['ci:full'], action: 'ready_for_review', want: all},
        {name: 'new full label', labels: ['ci:full'], action: 'labeled', label: 'ci:full', want: all},
        {name: 'draft synchronize', labels: ['ci:full'], draft: true, want: none},
        {name: 'draft full label', labels: ['ci:full'], draft: true, action: 'labeled', label: 'ci:full', want: none},
        {name: 'release tag push', event: 'push', refType: 'tag', want: all},
        {name: 'manual qualification', event: 'workflow_dispatch', want: all},
        {name: 'release rehearsal on main', event: 'workflow_dispatch', releaseDryRun: true,
            want: [true, true, true, false, false, false, false]},
        {name: 'release rehearsal on a tag', event: 'workflow_dispatch', refType: 'tag', releaseDryRun: true,
            want: [true, true, true, false, false, false, false]},
        {name: 'published release tag', event: 'push', refType: 'tag', want: all},
        {name: 'explicit manual qualification bypasses draft selection', event: 'workflow_dispatch', draft: true, want: all}
    ];
    for (const item of selections) {
        const selected = Object.fromEntries(jobNames.map(name => [name, jobSelected('ci.yml', name, item)]));
        assert.deepEqual(jobNames.map(name => selected[name]), item.want, item.name);
        for (const name of dependent) {
            assert.equal(selected[name] && selected.wasm, selected[name],
                item.name + ': ' + name + ' has its selected prerequisite');
        }
    }
});

test('one full label selects all direct and compact targets and persists across updates', () => {
    const direct = ['riscv32', 'sdk', 'wasm', 'linux'];
    const all = [true, true, true, true, true], none = [false, false, false, false, false];
    const selections = [
        {name: 'unlabelled PR', action: 'opened', want: none},
        {name: 'ordinary branch push', event: 'push', labels: ['ci:full'], want: none},
        {name: 'compiler scope stays separate', labels: ['ci:compiler'], want: none},
        {name: 'hardware scope stays separate', labels: ['ci:hardware'], want: none},
        {name: 'unrelated label on full PR', labels: ['ci:full', 'docs'], action: 'labeled', label: 'docs', want: none},
        {name: 'draft full label', labels: ['ci:full'], action: 'labeled', label: 'ci:full', draft: true, want: none},
        {name: 'draft targets update', labels: ['ci:targets'], draft: true, want: none},
        ...['ci:full', 'ci:targets'].flatMap(label => [
            {name: label + ' newly selected', labels: [label], action: 'labeled', label, want: all},
            ...['opened', 'synchronize', 'reopened', 'ready_for_review'].map(action =>
                ({name: label + ' ' + action, labels: [label], action, want: all}))
        ]),
        ...[...direct, 'compact'].flatMap((family, index) => {
            const want = all.map((_, column) => column === index);
            const label = 'ci:' + family;
            return [
                {name: label + ' synchronize', labels: [label], want},
                {name: label + ' scoped incoming label', labels: ['ci:full', label],
                    action: 'labeled', label, want}
            ];
        })
    ];
    for (const item of selections) {
        const selected = [...direct.map(name => jobSelected('direct-targets.yml', name, item)),
            jobSelected('compact-targets.yml', 'compact', item)];
        assert.deepEqual(selected, item.want, item.name);
    }
    for (const suite of ['all', ...direct]) {
        const item = {event: 'workflow_dispatch', suite, draft: true};
        assert.deepEqual(direct.map(name => jobSelected('direct-targets.yml', name, item)),
            direct.map(name => suite === 'all' || suite === name), 'manual suite ' + suite);
        assert.equal(jobSelected('compact-targets.yml', 'compact', item), true,
            'explicit compact dispatch runs independently of direct workflow inputs');
    }
});

test('ARM and SDL tiers follow compiler and full updates without running on drafts', () => {
    const jobs = [['cpu-emulation.yml', 'arm-cpu'], ['sdl-bundles.yml', 'native'], ['sdl-bundles.yml', 'desktop'],
        ['sdl-bundles.yml', 'armv7'], ['sdl-bundles.yml', 'web']];
    const selections = [
        {name: 'unlabelled', want: false},
        {name: 'ordinary push', event: 'push', want: false},
        {name: 'tag is not an implicit SDL dispatch', event: 'push', refType: 'tag', want: false},
        {name: 'hardware only', labels: ['ci:hardware'], want: false},
        {name: 'targets only', labels: ['ci:targets'], want: false},
        {name: 'unrelated label', labels: ['ci:full', 'update'], action: 'labeled', label: 'update', want: false},
        {name: 'draft compiler', labels: ['ci:compiler'], draft: true, want: false},
        {name: 'draft full label', labels: ['ci:full'], action: 'labeled', label: 'ci:full', draft: true, want: false},
        {name: 'explicit dispatch', event: 'workflow_dispatch', draft: true, want: true},
        ...['ci:full', 'ci:compiler'].flatMap(label => [
            {name: label + ' label', labels: [label], action: 'labeled', label, want: true},
            ...['synchronize', 'reopened', 'ready_for_review'].map(action =>
                ({name: label + ' ' + action, labels: [label], action, want: true}))
        ])
    ];
    for (const [filename, name] of jobs) {
        for (const item of selections) {
            assert.equal(jobSelected(filename, name, item), item.want, filename + '/' + name + ': ' + item.name);
        }
    }
});

test('SDL qualification requires all three real browser engines and preserves their complete receipts', () => {
    const web = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'web');
    assert.match(web, /node --test[^\n]*tests\/sdl-stream-transport\.test\.mjs/,
        'the actual C ring transport is stressed before browser qualification');
    assert.match(web, /npx playwright install --with-deps chromium firefox webkit/);
    assert.match(web, /^          npm run test:bundle:sdl-web$/m, 'Chromium executes the whole renderer suite');
    assert.match(web, /^          node scripts\/test-sdl-stream-browser\.mjs$/m,
        'Chromium also requires actual live stream rendering');
    for (const [engine, display] of [['firefox', 'CRISPBASIC_BROWSER_HEADLESS=0 xvfb-run -a '], ['webkit', '']]) {
        assert.ok(web.includes(`CRISPBASIC_BROWSER=${engine} ${display}npm run test:bundle:sdl-web`), engine + ' executes the same suite');
        assert.ok(web.includes(`CRISPBASIC_BROWSER=${engine} ${display}node scripts/test-sdl-stream-browser.mjs`),
            engine + ' requires actual live stream rendering');
    }
    assert.match(web, /sudo apt-get install -y --no-install-recommends xvfb xauth pulseaudio pulseaudio-utils/,
        'Firefox receives a real software display because its headless host has no WebGL');
    assert.match(web, /pactl load-module module-null-sink sink_name=crispbasic_ci/,
        'Firefox receives an actual audio device clock for the nonzero PCM assertion');
    assert.match(web, /pactl set-default-sink crispbasic_ci/);
    assert.match(web, /assert\.equal\(live\.tests\.length, 6\)/, 'all live producer and ring buffer probes are required');
    assert.match(web, /assert\.equal\(result\.passed, true\)/, 'all required browser receipts must be passing');
    assert.match(web, /assert\.equal\(result\.tests\.length, 15\)/, 'partial browser results cannot qualify');
    assert.match(web, /assert\.deepEqual\(result\.runtime, runtime/,
        'different browser engines cannot accidentally qualify different runtime artifacts');
    assert.match(web, /assert\.equal\(live\.runtime\[key\], result\.runtime\[key\]/,
        'live rendering must use the exact same graphical runtime as offline rendering');
    const upload = web.split(/      - uses: actions\/upload-artifact@/).at(-1);
    assert.match(upload, /^        if: always\(\)$/m, 'failed browser receipts remain available');
    assert.match(upload, /^            \.build\/sdl-web-browser-results\/$/m);
    assert.match(upload, /^            \.build\/sdl-stream-\*\.json$/m);
});

test('every selected tier receives new commits and ready-for-review events', () => {
    for (const [filename, contents] of Object.entries(qualificationWorkflows)) {
        const trigger = contents.split(/^  pull_request:\s*$/m)[1]?.split(/^  [\w-]+:\s*$/m)[0];
        assert.ok(trigger, filename + ' has a pull request trigger');
        const types = trigger.match(/^    types: \[([^\]]+)\]\s*$/m)?.[1].split(',').map(value => value.trim());
        assert.deepEqual(types, ['opened', 'synchronize', 'reopened', 'ready_for_review', 'labeled'],
            filename + ' reruns selected tiers when reviewable source changes');
    }
    assert.match(jobBlock(workflow, 'source'), /^    if: github\.event\.action != 'labeled'\s*$/m,
        'ordinary commits and draft PRs retain the lightweight source gate');
});

test('browser qualification retains both receipt families below the hidden build directory', () => {
    const wasm = jobBlock(workflow, 'wasm');
    const upload = wasm.split(/^      - name: Retain compiled application browser execution results\s*$/m)[1]
        ?.split(/^      - /m)[0];
    assert.ok(upload, 'the browser evidence upload is present');
    assert.match(upload, /^        if: always\(\)$/m, 'failed browser receipts remain available');
    assert.match(upload, /^            \.build\/compiled-wasm-applications\/browser-results\*\.json$/m);
    assert.match(upload, /^            \.build\/graphics-protocol-browser-\*\.json$/m);
    // upload-artifact excludes hidden directories by default. With multiple
    // receipt roots its common search path changes, so successful execution
    // otherwise ends in a missing-artifacts failure before dependent jobs run.
    assert.match(upload, /^          include-hidden-files: true$/m);
    assert.match(upload, /^          if-no-files-found: error$/m,
        'missing evidence still fails qualification');
});

test('portable and direct target qualification retain hidden build evidence', () => {
    const portable = jobBlock(workflow, 'portable-cli');
    const upload = portable.split(/^      - name: Preserve host-specific compiled application execution results\s*$/m)[1]
        ?.split(/^      - /m)[0];
    assert.ok(upload);
    assert.match(upload, /^          include-hidden-files: true$/m);
    for (const name of ['riscv32', 'sdk', 'wasm', 'linux']) {
        const job = jobBlock(qualificationWorkflows['direct-targets.yml'], name);
        const artifact = job.split(/^      - uses: actions\/upload-artifact@/m)[1];
        assert.ok(artifact, name + ' retains qualification evidence');
        assert.match(artifact, /^          include-hidden-files: true$/m, name);
        assert.match(artifact, /^          if-no-files-found: error$/m, name);
    }
});

function concurrencyGroup(contents, item) {
    const template = contents.match(/^  group: (.+)$/m)?.[1];
    assert.ok(template, 'one concurrency group is present');
    const context = qualificationContext(item);
    return template.replace(/\$\{\{ (.+?) \}\}/g,
        (_, expression) => String(actionsValue(expression, context)));
}

test('unrelated labels cannot cancel full, family, source or manual qualification', () => {
    for (const [filename, contents] of Object.entries(qualificationWorkflows)) {
        const group = item => concurrencyGroup(contents, {workflow: filename, ...item});
        const update = group({action: 'synchronize'});
        assert.equal(update, group({action: 'reopened'}), filename + ': a newer update replaces an older update');
        assert.equal(update, group({action: 'ready_for_review'}), filename + ': readiness uses the current update slot');
        const labels = ['ci:full', 'ci:compiler', 'ci:targets', 'ci:hardware',
            'ci:sdk', 'ci:compact', 'documentation', 'update', 'none'];
        const keys = labels.map(label => group({action: 'labeled', label}));
        assert.equal(new Set([update, ...keys]).size, labels.length + 1,
            filename + ': every label event is isolated from updates and other tiers');
        assert.equal(group({action: 'labeled', label: 'ci:full'}),
            group({action: 'labeled', label: 'ci:full'}), filename + ': repeated requests replace their own tier');
        const manual = group({event: 'workflow_dispatch', action: '', ref: 'refs/heads/work'});
        const push = group({event: 'push', action: '', ref: 'refs/heads/work'});
        assert.notEqual(manual, push, filename + ': lightweight push cannot cancel explicit manual qualification');
        assert.notEqual(update, group({ref: 'refs/pull/43/merge'}), filename + ': separate PRs are isolated');
        const cancel = contents.match(/^  cancel-in-progress: (.+)$/m)?.[1];
        assert.ok(cancel, filename + ': obsolete runs in the same slot can be cancelled');
        if (filename === 'ci.yml') {
            assert.equal(cancel, '$' + '{{ github.ref_type != \'tag\' }}');
        } else {
            assert.equal(cancel, 'true');
        }
    }
});

test('host qualification covers both macOS CPUs and both Windows CLI CPUs', () => {
    const portable = jobBlock(workflow, 'portable-cli');
    const runners = portable.match(/^        runner: \[([^\]]+)\]\s*$/m)?.[1].split(',').map(value => value.trim());
    assert.deepEqual(runners, ['ubuntu-24.04-arm', 'macos-15', 'macos-15-intel', 'windows-2025', 'windows-11-arm']);
    assert.match(portable, /^        run: node --test tests\/release-verify\.test\.mjs$/m,
        'the actual host verifies npm inventory, lifecycle suppression and temporary paths');
    const macos = jobBlock(workflow, 'macos-compiler');
    assert.match(macos, /- \{runner: macos-15, arch: arm64\}/);
    assert.match(macos, /- \{runner: macos-15-intel, arch: x64\}/);
    assert.match(macos, /^    runs-on: \$\{\{ matrix\.runner \}\}$/m);
    assert.match(macos, /^      CRISPBASIC_EXPECTED_ARCH: \$\{\{ matrix\.arch \}\}$/m);
    assert.match(macos, /name: crispbasic-macos-compiler-\$\{\{ matrix\.arch \}\}-\$\{\{ github\.sha \}\}/,
        'architecture-specific artifacts cannot overwrite one another');
    assert.match(jobBlock(workflow, 'windows-compiler'),
        /run: node --test tests\/compiler-windows\.test\.mjs tests\/compiler-native-artifacts\.test\.mjs/,
        'actual Windows compilation retains both behavior and binary-identity checks');
    for (const job of ['windows-compiler', 'windows-arm64-compiler']) {
        assert.match(jobBlock(workflow, job),
            /run: node --test[^\n]*tests\/compiler-bbc-extensions-core\.test\.mjs/,
            job + ' executes TIME$ and bare IF fixed anchors on its actual native CPU');
        assert.match(jobBlock(workflow, job),
            /run: node --test[^\n]*tests\/compiler-error-unwind\.test\.mjs/,
            job + ' executes caught errors under optimized and unoptimized native ABI frame layouts');
        assert.match(jobBlock(workflow, job),
            /run: node --test[^\n]*tests\/compiler-error-identity-portable\.test\.mjs/,
            job + ' executes all runtime and DATA error identity anchors on its actual native CPU');
    }
});

test('emulated CPU parity uses the guest suite and direct native parity also runs the clock oracle', () => {
    const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts;
    const guest = scripts['test:compiler:parity:guest'];
    assert.match(guest, /^node --test /);
    assert.match(guest, /tests\/compiler-file-record-native\.test\.mjs/);
    assert.match(guest, /tests\/compiler-bare-if\.test\.mjs/);
    assert.doesNotMatch(guest, /compiler-time-string/);
    assert.equal(scripts['test:compiler:parity'],
        'npm run test:compiler:parity:guest -- tests/compiler-time-string.test.mjs');
    assert.match(workflow, /^ +npm run test:compiler:parity$/m);
    const runner = readFileSync(new URL('../../scripts/run-compiler-cpu-tests.py', import.meta.url), 'utf8');
    assert.match(runner, /command = \[executable\("npm"\), "run", "test:compiler:parity:guest"\]/);
});

test('Pico qualification requires the separate RP2040 SRAM route and retains its actual CPU images', () => {
    const boards = jobBlock(workflow, 'compiled-boards');
    const installAt = boards.indexOf('      - name: Install the exact Brickwright CPU adapters');
    const stepAt = boards.indexOf('      - name: Require actual RP2040 SRAM compilation and CPU execution');
    assert.ok(installAt >= 0 && stepAt > installAt, 'the pinned CPU dependency is installed before SRAM execution');
    const step = boards.slice(stepAt).split(/^      - name: /m)[1];
    assert.match(step, /^        if: matrix\.target == 'pico'$/m);
    assert.match(step, /^          ARM_CC: arm-none-eabi-gcc$/m);
    assert.match(step, /^          CRISPBASIC_REQUIRE_FREESTANDING: '1'$/m,
        'missing compiler or emulator fails instead of skipping the target');
    assert.match(step, /CRISPBASIC_RP2040JS_ROOT:.*\/\.build\/bw-board\/node_modules\/rp2040js/);
    assert.match(step, /CRISPBASIC_FREESTANDING_ARTIFACTS:.*\/\.build\/compiler-board-proof\/rp2040-sram\/artifacts/);
    assert.match(step, /set -o pipefail/);
    assert.match(step, /node --test --test-reporter=tap --test-name-pattern=RP2040 tests\/compiler-freestanding\.test\.mjs \| tee \.build\/compiler-board-proof\/rp2040-sram\/tests\.tap/);
    assert.match(boards, /^          path: \.build\/compiler-board-proof\/$/m,
        'the existing board artifact includes the SRAM log, actual images and execution receipts');
});


test('Windows ARM64 compiler gate executes actual native images using the pinned toolchain', () => {
    const arm = jobBlock(workflow, 'windows-arm64-compiler');
    assert.match(arm, /runs-on: windows-11-arm/);
    assert.match(arm, /install-windows-arm64-compiler\.ps1/);
    assert.match(arm, /verify-windows-compiler\.mjs/);
    assert.match(arm, /tests\/compiler-windows\.test\.mjs tests\/compiler-native-artifacts\.test\.mjs/);
    assert.match(arm, /name: crispbasic-windows-arm64-compiler-/);
    const install = readFileSync(new URL('../scripts/install-windows-arm64-compiler.ps1', import.meta.url), 'utf8');
    assert.match(install, /Get-FileHash.*SHA256/);
    assert.match(install, /c7f56de1d7aca15196c19083a799205390397b8b87a825aec3485e1e4f3c2cdd/);
    assert.match(install, /aarch64-w64-mingw32-clang\.exe/);
});


test('native desktop SDL requires both macOS CPUs and actual Windows runtime execution', () => {
    const desktop = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'desktop');
    for (const target of ['macos-arm64', 'macos-x64', 'windows-x64', 'windows-arm64'])
        assert.match(desktop, new RegExp('target: ' + target));
    assert.match(desktop, /node \.github\/scripts\/verify-desktop-sdl\.mjs/);
    assert.match(desktop, /tests\/sdl-desktop\.test\.mjs/);
    assert.match(desktop, /if-no-files-found: error/);
    assert.match(desktop, /runner: windows-11-arm\s+target: windows-arm64/);
    assert.match(desktop, /if: matrix\.target == 'windows-x64'\s+shell: pwsh\s+run: \.github\/scripts\/install-windows-nasm\.ps1/);
    assert.match(desktop, /if: matrix\.target == 'windows-arm64'\s+shell: pwsh\s+run: \.github\/scripts\/install-windows-arm64-compiler\.ps1/);
});

test('native compiled SDL requires real Linux and macOS execution and retains its receipts', () => {
    const linux = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'native');
    const desktop = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'desktop');
    assert.match(linux, /target: linux-x64/);
    assert.match(linux, /target: linux-arm64/);
    assert.match(linux, /CRISPBASIC_REQUIRE_NATIVE_SDL: '1'/);
    assert.match(linux, /CRISPBASIC_REQUIRE_SDL_LAUNCHER_CC: '1'/);
    assert.match(linux, /xvfb-run -a npm run test:compiler:sdl-native/);
    assert.match(linux, /\.build\/native-sdl-qualification\//);
    const mac = desktop.split('      - name: Compare compiled native graphics on macOS')[1]?.split('      - name:')[0];
    assert.ok(mac, 'the macOS graphics execution gate exists');
    assert.match(mac, /if: runner.os == 'macOS'/);
    assert.match(mac, /CRISPBASIC_REQUIRE_NATIVE_SDL: '1'/);
    assert.match(mac, /CRISPBASIC_REQUIRE_SDL_LAUNCHER_CC: '1'/);
    assert.match(mac, /npm run test:compiler:sdl-native/);
    const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts;
    assert.match(scripts['test:compiler:sdl-native'], /tests\/sdl-launcher-signal\.test\.mjs/);
    assert.match(desktop, /\.build\/native-sdl-qualification\//);
});

test('Linux x64 install consumes the packaged bytes on a separate runner without a checkout', () => {
    const workflow = qualificationWorkflows['sdl-bundles.yml'];
    const build = jobBlock(workflow, 'native');
    const install = jobBlock(workflow, 'linux-x64-install');
    const artifactName = 'name: crispbasic-linux-x64-install-${{ github.sha }}';
    assert.ok(build.includes(artifactName) && install.includes(artifactName));
    assert.match(build, /node scripts\/package-linux-x64\.mjs --runtime-pack \.build\/sdl\/native\/linux-x64\/runtime/);
    assert.match(install, /^    needs: native$/m);
    assert.match(install, /^    container: ubuntu:24\.04$/m);
    assert.doesNotMatch(install, /actions\/checkout/);
    assert.match(install, /node verify-linux-x64-install\.mjs --archive "\$filename" --sha256 "\$digest" --output/);
});

test('manual Linux SDK qualification uses one runner and verifies the sealed archive offline', () => {
    const sdk = readFileSync(new URL('../workflows/linux-desktop-sdk.yml', import.meta.url), 'utf8');
    const triggers = sdk.split(/^on:\s*\n/m)[1].split(/^\S/m)[0];
    assert.deepEqual([...triggers.matchAll(/^  ([\w-]+):/gm)].map(([, name]) => name), ['workflow_dispatch']);
    const jobs = sdk.split(/^jobs:\s*\n/m)[1];
    assert.deepEqual([...jobs.matchAll(/^  ([\w-]+):/gm)].map(([, name]) => name), ['install']);
    assert.match(jobs, /inputs\.target == 'linux-arm64' && 'ubuntu-24.04-arm'/);
    assert.match(jobs, /qualify-linux-desktop-sdk\.sh/);
    const qualifier = readFileSync(new URL('../../scripts/qualify-linux-desktop-sdk.sh', import.meta.url), 'utf8');
    assert.match(qualifier, /cmp "\$sdk\/\$archive" "\$sdk\/repeat.tar.gz"/);
    assert.match(qualifier, /bwrap --unshare-net --clearenv/);
    assert.match(qualifier, /--ro-bind "\$sdk" \/sdk/);
    assert.match(qualifier, /--archive "\/sdk\/\$archive" --sha256 "\$digest"/);
});

test('Linux x64 qualifies both compiled editors against the staged runtime and retains their receipts', () => {
    const linux = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'native');
    const step = linux.split('      - name: Exercise both compiled Linux x64 editors with the SDL dummy display')[1]?.split('      - name:')[0];
    assert.ok(step);
    assert.match(step, /if: matrix.target == 'linux-x64'/);
    assert.ok(step.includes('build-ide.mjs .build/linux-compiled-ides --readable-menus'));
    for (const [editor, directory, options] of [
        ['SDLIDE', 'linux-sdlide-check', ''], ['touchide', 'linux-touchide-check', ''],
        ['touchide', 'linux-touchide-new', ' --new-file']
    ]) {
        assert.ok(step.includes(`headless.mjs ${editor} .build/linux-compiled-ides/${editor} .build/linux-ide-runtime .build/${directory}${options}\n`));
        assert.ok(linux.includes(`.build/${directory}/summary.json`));
    }
});

test('compiled SDL interaction requires every engine and physical Escape regression results', () => {
    const web = jobBlock(qualificationWorkflows['sdl-bundles.yml'], 'web');
    assert.match(web, /CRISPBASIC_REQUIRE_WASM_TOOLCHAIN=1 npm run test:compiler:graphics/);
    assert.match(web, /node --test tests\/sdl-graphics-cancellation\.test\.mjs/);
    assert.match(web, /CRISPBASIC_BROWSER=firefox CRISPBASIC_BROWSER_HEADLESS=0 xvfb-run -a node scripts\/test-sdl-interaction-browser\.mjs/);
    assert.match(web, /CRISPBASIC_BROWSER=webkit node scripts\/test-sdl-interaction-browser\.mjs/);
    assert.match(web, /import \{verifySDLInteractionCases\} from '\.\/\.github\/scripts\/verify-sdl-interaction-cases\.mjs'/);
    assert.match(web, /verifySDLInteractionCases\(interaction\)/);
    assert.match(web, /assert\.equal\(readback\.compiledTextQueries\.queryCount, 44\)/);
    assert.match(web, /assert\.equal\(readback\.hostTextQueries\.queryCount, 44\)/);
    assert.match(web, /assert\.equal\(readback\.compiledTextQueries\.application\.target, target\)/);
    assert.match(web, /assert\.equal\(readback\.compiledTextQueries\.outputSha256, readback\.hostTextQueries\.referenceOutputSha256\)/);
    assert.match(web, /assert\.equal\(interaction\.runtime\[key\], result\.runtime\[key\]/);
    assert.match(web, /\.build\/sdl-interaction-\*\.json/);
    assert.match(web, /\.build\/sdl-interactive-applications\//);
});

test('SDL interaction receipts distinguish missing, repeated and failed cases on each target', () => {
    const receipt = JSON.parse(readFileSync(new URL(
        '../../validation/ide-integrate-20261204/browser/sdl-interaction-chromium.json', import.meta.url)));
    assert.throws(() => verifySDLInteractionCases(receipt), /registered SDL interaction case count/);
    const deviceCases = ['wasm32-wasi', 'wasm32-brickwright'].flatMap(target => [
        {name: `${target} display origin shifts mouse coordinates like the SDL interpreter`, status: 'passed'},
        {name: `${target} display pan and zoom match the SDL interpreter`, status: 'passed'},
        {name: `${target} window fullscreen and VDU fields match the SDL interpreter`, status: 'passed'},
        {name: `${target} locked directory sort and EVAL match the SDL interpreter`, status: 'passed'},
        {name: `${target} BASIC memory bounds and directory descriptor match the SDL interpreter`, status: 'passed'},
        {name: `${target} CHAIN recovers from a missing file and hands the display to tokenized BASIC`, status: 'passed'},
        {name: `${target} SDLIDE window title, performance counter and render hint match the SDL interpreter`, status: 'passed'},
        {name: `${target} SDLIDE palette save and restore match SDL interpreter colours`, status: 'passed'},
        {name: `${target} SDLIDE mouse capture and clipboard calls match the SDL interpreter`, status: 'passed'},
        {name: `${target} SDLIDE synthetic keys preserve byte order and queue bounds`, status: 'passed'},
        {name: `${target} audio device closes and reopens like the SDL interpreter`, status: 'passed'}
    ]);
    const tests = [...receipt.tests, ...deviceCases];
    const expectedTests = receipt.expectedTests + deviceCases.length;
    verifySDLInteractionCases({expectedTests, tests: tests.toReversed()});
    assert.throws(() => verifySDLInteractionCases({expectedTests: 14, tests}), /registered SDL interaction case count/);
    assert.throws(() => verifySDLInteractionCases({expectedTests, tests: tests.slice(1)}), /exactly once/);
    const duplicate = [...tests];
    duplicate[0] = tests.find(test => test.name === 'wasm32-brickwright readback matches actual full SDL source');
    assert.throws(() => verifySDLInteractionCases({expectedTests, tests: duplicate}), /exactly once/);
    const failed = [{...tests[0], status: 'failed'}, ...tests.slice(1)];
    assert.throws(() => verifySDLInteractionCases({expectedTests, tests: failed}), /wasm32-wasi readback/);
});

test('standalone Wasm handlers require portable and browser execution in the selected Emscripten gates', () => {
    const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts;
    assert.match(scripts['verify:compiled-wasm'], /verify-compiled-wasm\.mjs --error-trapping\b/);
    assert.match(scripts['test:compiled-wasm:browser'], /test-compiled-wasm-browser\.mjs --error-trapping\b/);
    const wasm = jobBlock(workflow, 'wasm');
    assert.match(wasm, /npm run verify:compiled-wasm/);
    assert.match(wasm, /CRISPBASIC_BROWSER=firefox npm run test:compiled-wasm:browser/);
    assert.match(wasm, /CRISPBASIC_BROWSER=webkit npm run test:compiled-wasm:browser/);
    assert.match(jobBlock(workflow, 'portable-cli'), /verify-compiled-wasm\.mjs --reuse --error-trapping/);
    const windows = jobBlock(readFileSync(new URL('../workflows/windows-wasm.yml', import.meta.url), 'utf8'), 'windows-wasm');
    assert.match(windows, /CRISPBASIC_REQUIRE_WASM_TOOLCHAIN: '1'/);
    assert.match(windows, /npm run verify:compiled-wasm/);
});
