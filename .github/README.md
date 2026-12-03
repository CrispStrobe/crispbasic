# CrispBASIC

CrispBASIC is a BBC BASIC-compatible runtime built on the pinned
[BBCSDL](https://github.com/rtrussell/BBCSDL) interpreter by R. T. Russell. It
uses the original tokenizer and executor in two backends: a native Linux
process, and a restricted WebAssembly worker for browsers and Node. It also
provides a deterministic simulation bridge to logical pins and simulated time,
which [Brickwright](https://github.com/CrispStrobe/brickwright) uses to run
BASIC against its circuit simulator.

It also provides full SDL executable/offline-page bundling and an independent
BBC BASIC-to-C99 compiler. Compiler and bundler changes are developed here;
Brickwright stages a pinned compiler revision into its existing C workflow.

The package documentation starts at the [package README](../README.md) and [documentation index](../docs/README.md).

This repository is the source of truth. Brickwright vendors it unmodified at the
`crispbasic` commit in its `vendor-pins.json` (`scripts/sync-crispbasic.mjs`,
held byte-identical by `test/crispbasic-vendor-identity.test.mjs`). The extracted
Brickwright history and the prepared switchover history remain reachable; CI
checks the imported baseline ancestry. New work is authored here and adopted
in Brickwright by an immutable commit pin.

## Routes

These are summarised from [PORTABILITY.md](../PORTABILITY.md), which has the
details and the exact qualification runs.

| Route | Host | Build needs |
| --- | --- | --- |
| Native CLI and Node session API | Linux x86-64, ARM64, ARMv7 hard-float | Node 22+, Git, GCC/binutils, NASM (x64) |
| Cross-built ARM executables under QEMU ([CPU-EMULATION.md](../CPU-EMULATION.md)) | x86-64 Linux host, emulated Cortex-A7/A53 | cross GCC, sysroot, `qemu-user` |
| Restricted WASM in a browser worker | any modern browser | Emscripten 3.1.64 (build only) |
| Portable WASM CLI and Node worker | Linux, macOS, Windows | the built `.mjs`/`.wasm` only |
| Simulation bridge ([SIMULATION.md](../SIMULATION.md)) | WASM worker plus a host adapter | as for WASM |
| Brickwright Code tab and Circuit ([BRICKWRIGHT.md](../BRICKWRIGHT.md)) | Brickwright | Brickwright's build |
| Full SDL native bundles ([SDL-BUNDLING.md](../SDL-BUNDLING.md)) | Linux x64, ARM64, ARMv7 with NEON | Matching GCC, SDL2/ttf/net, NASM on x64 |
| Full SDL offline page ([SDL-WEB.md](../SDL-WEB.md)) | Isolated browser page served on loopback | Emscripten 3.1.64; all runtime assets embedded |
| Independent C99 compilation ([COMPILER.md](../COMPILER.md)) | Native, Pico, Arduino Uno | GCC, pico-sdk or qualified AVR GCC14/libf7 |
| [PicoBB interpreter](../docs/picobb.md) | RP2040 console firmware plus portable BASIC library | Locked PicoBB sources/SDK/ARM toolchain; consumer machine tests |

Native execution keeps host access. The restricted session WASM backend has no
filesystem, process, network, native-call or arbitrary JavaScript interface.
The full SDL browser bundle has its separate upstream virtual filesystem and
supported SYS-wrapper contract, recorded in the bundle manifest.

## Build and test

Run these from the repository root. The build scripts fetch the exact BBCSDL
commit recorded in `upstream.lock.json` and verify the SHA-256 of every input.

```sh
npm test                    # source, CLI options, simulation contract; no build needed
node --test .github/tests/*.test.mjs # upstream repository CI contracts
node .github/scripts/check-vendor-export.mjs # exact tracked consumer export at HEAD
npm run build:native        # .build/crispbasic-native
npm run test:native
node bin/crispbasic.mjs examples/structured.bas --json

EMCC=/path/to/emcc npm run build:wasm   # Emscripten 3.1.64, the validated version
npm run test:wasm
npm run test:parity         # both backends against fixed expected bytes
npm ci --ignore-scripts && npx playwright install chromium
npm run test:browser        # real browser workers
```

The integration tests that import Brickwright's generator, GUI adapter and
packaging code live in Brickwright (`npm run test:crispbasic-integration` there).
The portable `npm test` suite includes release-asset integrity checks. The
release-event and hardware-selection policy checks live under `.github/tests/` with the workflow they
inspect; native and CPU-emulation CI run them explicitly. Brickwright's unchanged
vendor policy excludes `.github/`, so its package tests remain self-contained.
Both CI routes also export the committed package under the consumer's exact
`.github/` and `tools/` exclusions, verify every exported Git blob and mode,
create a local index for the tracked BASIC census, and run its real `npm test`.

## CI

Ordinary branch pushes and unlabelled PRs run the baseline source/contract,
imported-history and board-catalog checks. Expanded jobs are selected explicitly:

| Request | Expanded scope |
| --- | --- |
| PR `ci:compiler` | Native, WASM, portable CLI, actual macOS/Windows C compilation, CPU-emulation and SDL bundle jobs |
| PR `ci:hardware` | WASM prerequisite and compiled MCU board jobs |
| PR `ci:full` | Every host/runtime, MCU, SDL, direct target and compact CPU job |
| PR `ci:targets` | Direct SDK, Linux, WASM and RISC-V targets plus all compact CPUs |
| PR `ci:sdk`, `ci:linux`, `ci:wasm`, `ci:riscv32`, `ci:compact` | Only the named direct or compact target family |
| Manual dispatch | Selected workflow's expanded jobs; `release_dry_run` only stages assets |
| Version tag push | Main `ci.yml` qualification and release publication gates; CPU/SDL workflows have separate selectors |

Add `ci:full` once to a ready PR to request the complete platform qualification.
Existing labels also select their tiers on new commits, reopening and marking
ready for review. Expanded PR jobs wait while a PR is a draft; ordinary source,
history and board-catalog checks still run. An explicit workflow dispatch can
qualify a draft revision. Direct workflow dispatch retains its `suite` selector.

Label events select only the incoming label's tier. Each label has its own
concurrency group, separate from source-update and manual-dispatch groups, so
adding documentation or another tier cannot cancel active qualification. A
newer run can replace an older run in the same group. An older label-triggered
run may finish after a new commit; integration must require the actual current
candidate's executed jobs. The label is a scheduling request, never evidence.
The [workflow policy regressions](tests/release-workflow.test.mjs) exercise these
selection, dependency and cancellation contracts. A source-only run or skipped
job is not target-execution evidence.

- [`ci.yml`](workflows/ci.yml): native x64 and ARM64 builds and tests, the
  Emscripten WASM build with WASM, parity and Chromium tests, and portable CLI
  qualification of the built WASM on Linux ARM64, macOS ARM64/x64 and Windows
  x64/ARM64. Separate native compiler jobs build and execute real Mach-O
  applications on both macOS CPUs and PE applications on Windows x64. It also
  verifies the extracted baseline remains in history, and checks the generated
  board-target catalog against bw-board at the `pins.json` commit. On a `v*` tag push
  it publishes the qualified WASM runtime as release assets with a `SHA256SUMS`
  file; `workflow_dispatch` with `release_dry_run` stages the same assets as an
  Actions artifact without publishing, including when dispatched against a tag.
  The independent compiler runs against native and binary64 interpreter
  references. Board jobs require ten firmware fixtures, each run from two
  cold boots in the real Brickwright AVR/RP2040 adapters, with GPIO/UART checks.
- [`cpu-emulation.yml`](workflows/cpu-emulation.yml): ARMv7 and AArch64
  cross-builds whose real native test suite runs under QEMU.
- [`direct-targets.yml`](workflows/direct-targets.yml): complete SDK firmware
  packaging, Linux and WASM execution, and the generic RV32IMAC loader image
  with two executions in the pinned 4 MiB console machine.
- [`compact-targets.yml`](workflows/compact-targets.yml): actual direct C89
  builds and independent CPU execution for all thirteen compact targets.
- [`sdl-bundles.yml`](workflows/sdl-bundles.yml): full SDL native x64/ARM64 and
  ARMv7-under-QEMU execution, plus complete offline HTML builds and actual
  isolated Chromium graphics/audio/input/file/byte comparisons. It uploads
  matching runtime packs and single-file sample applications.

The integration checks that stay in Brickwright cover the GUI packaging, the
generator round trips, the controller profiles, CAD physics and the production
editor build.

### Automatic integration

[`auto-merge.yml`](workflows/auto-merge.yml) reacts to completion of the six
automatic qualification workflows. It runs the
[merge policy](scripts/auto-merge.mjs) from the trusted default-branch revision,
with no candidate checkout or artifact execution. GitHub does not trigger a
workflow from an Actions-created `check_suite` completion, so this uses
[`workflow_run`](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run).

A same-repository, non-draft PR to `main` can merge only when its current head
and current base have complete, successful PR qualification. The policy requires
the three baseline jobs and every expanded matrix job selected by its existing
`ci:*` labels. Changes outside Markdown require `ci:compiler` or `ci:full`;
Markdown-only changes may use baseline qualification. Labels select work but
never stand in for executed checks. Missing, skipped, neutral, failed and pending
required jobs cannot satisfy a gate. Manual release and macOS distribution
signing workflows are not automatic integration requirements.

The policy reads every page of PRs, changed files, runs, jobs, additional checks,
commit statuses and reviews. It keeps workflow identities separate when job
names overlap and status publishers separate when context names overlap. It
reads all captured attempts so a failed-job-only retry retains successful
siblings, and preserves earlier execution when an unrelated label merely skips
a job. One explicit exception excludes a cancelled `ci.yml` `release`
placeholder on a PR when it has no assigned runner, an empty step list and
valid identical start/end timestamps. That job is selected only by tag pushes
or manual release dry runs; GitHub can cancel its unscheduled placeholder when
replacing a PR run. This exclusion supplies no qualification and cannot clear
an earlier executed failure. Actual release failures, cancellations with any
execution or incomplete metadata, all selected jobs, unknown jobs, workflow
failures and independent checks retain their existing vetoes.
An active reviewer request for changes vetoes integration until that
reviewer's later approval or dismissal; comments and pending reviews do not
clear it. The policy validates the test-merge parents and binds every selected
successful job to that exact merge commit using its immutable checkout log.
GitHub can update an older run's PR/base association when a stacked PR is
retargeted, so that association alone is not evidence of the tested base. The
first pinned checkout must identify this repository, fetch and check out the
correct PR merge ref, and report the current test-merge SHA. Later SDK checkouts
and candidate output cannot supply this identity. Missing, expired, malformed
or over-32-MiB logs leave the gate unqualified; the policy reads inert text and
never executes downloaded content. Successful siblings from a failed-job-only
retry must each satisfy the same check. Parsed completed-job identities are
cached only within one invocation, while run/job states and all other gates
are read again in the second preflight.

The policy repeats qualification and checks head, base, labels, draft and hold state again
immediately before submitting a head-SHA-leased merge. `hold` and `do-not-merge`
prevent integration. A missing gate produces a waiting reason and no mutation.
Completion of an external check or status, review resolution, or removal of a
hold after the last watched Actions run does not trigger this workflow. Use its
manual dispatch to evaluate those changes against the same qualification policy.

Only one PR merges per invocation; a base advance requires fresh qualification
against that base. GitHub's REST merge endpoint offers a head-SHA lease, not an
atomic base-SHA lease. The final base check reduces the race with a concurrent
external merge but cannot eliminate it. Repository merge queues or enforced
branch protections would be needed for that additional guarantee. This workflow
does not change repository protections, dispatch qualification, or publish a
release. Its behavior and workflow-matrix inventory are covered by
[mock API tests](tests/auto-merge.test.mjs).

## Verify the source package before a release

```sh
npm run verify:release -- --json --require-clean-git
npm run verify:release -- --version 0.2.0 --require-changelog --require-clean-git
```

The verifier checks package metadata, legal documents and every advertised
entry point against npm's actual dry-run file inventory. It refuses omitted
exports/documents, empty required files, invalid SemVer and leaked build/cache
or environment files. An explicit `--version` requires that version in the
changelog when present; `--require-changelog` also requires the document.
`Unreleased` does not satisfy a requested version heading.

The inventory runs with lifecycle scripts disabled and a temporary npm cache.
It is a source-package check, not a build or a signed-artifact qualification.
The ordinary `npm test` gate includes its regression tests, including fixtures
whose `.npmignore` excludes advertised files. Successful inventory validation
does not publish a version, tag, package or release. The hosted gates and asset
staging below remain required for a release cut.

## Cutting a release

1. Set `package.json` `version` to the release version (for example `0.1.0`)
   on `main`, and let CI pass.
2. Dry run: `gh workflow run ci.yml --ref main -f release_dry_run=true`. Check
   that the `release` job is green and that the `crispbasic-release-<sha>`
   artifact holds the expected files and `SHA256SUMS`.
   Dispatching against an existing version tag also only stages assets; manual
   dispatch never publishes, and omitting `release_dry_run` skips release staging.
3. Tag that same commit and push the tag:
   `git tag -a v0.1.0 -m "CrispBASIC 0.1.0" <sha> && git push origin v0.1.0`.
   The tag run rebuilds, qualifies and publishes the release. It refuses a tag
   that differs from `v` + `package.json` `version`.
4. Consumers pin each asset by its `SHA256SUMS` line.


## Licence

CrispBASIC's own code is under the BSD 3-Clause licence ([LICENSE](../LICENSE)).
The interpreter is BBCSDL, under the zlib licence. Its unmodified notice is
[native/BBCSDL-LICENSE.txt](../native/BBCSDL-LICENSE.txt). The build patches
generated copies of the upstream source; these are marked as modified and
recorded in `native/patch-upstream.mjs` and `wasm/patch-upstream.mjs`. The
compiled WASM also contains Emscripten runtime and library code, whose notices
are kept in [wasm/licenses/](../wasm/licenses/). The full account is in
[THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).

References to BBC BASIC describe language compatibility. No endorsement by the
BBC or by the upstream author is claimed.
