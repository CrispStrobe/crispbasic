# PR #76: timestamped partial qualification receipt

Frozen observation: **2026-12-03 14:12:21 UTC**. Metadata (including labels, reviews, checks and trusted retry) was read at **2026-12-03 14:11:47 UTC**.

**10 of 26 required jobs passed. All 10 successful jobs have verified initial checkout proofs for the exact current test merge. Two jobs are running, five are queued without a runner, and nine have not been created because they depend on wasm. No executed failure was observed. This is incomplete CI, and PR #76 was not merged at this observation.**

## Immutable integration identity

- Repository: CrispStrobe/crispbasic; PR: https://github.com/CrispStrobe/crispbasic/pull/76
- Source branch: `work/ide-build-audit-20261203`
- Head: `ec49f4bf516b163bdd87176fa7dba2d7b02853db`
- Tree: `22fb7cd70b9c4acd673e60600a9b1891123195ac`
- Main/base: `a46472e6835824469250a5584f7e8c3cb4f4f70a`
- Test merge: `f91463bd505f7230747bd09e74a6fd16388384fd`
- Test-merge parents, in order: `a46472e6835824469250a5584f7e8c3cb4f4f70a`, `ec49f4bf516b163bdd87176fa7dba2d7b02853db`.
- Trusted policy was read from main `a46472e6835824469250a5584f7e8c3cb4f4f70a`, never executed from the candidate.

## Passed jobs and exact checkout proofs

| Job | Job ID | Runner labels | Created at (UTC) |
| --- | --- | --- | --- |
| Native arm64 | 144296551832 | ubuntu-24.04-arm | 2026-12-03T13:43:23Z |
| linux-armv7 on cortex-a7 | 144296545731 | ubuntu-24.04 | 2026-12-03T13:43:22Z |
| linux-arm64 on cortex-a53 | 144296546290 | ubuntu-24.04 | 2026-12-03T13:43:22Z |
| Full SDL linux-arm64 | 144296593868 | ubuntu-24.04-arm | 2026-12-03T13:43:27Z |
| Full native SDL macos-arm64 | 144296594226 | macos-15 | 2026-12-03T13:43:27Z |
| Full native SDL macos-x64 | 144296594082 | macos-15-intel | 2026-12-03T13:43:27Z |
| Full native SDL windows-x64 | 144296593721 | windows-2025 | 2026-12-03T13:43:27Z |
| Full native SDL windows-arm64 | 144296595639 | windows-11-arm | 2026-12-03T13:43:27Z |
| Full SDL single offline HTML page | 144296593768 | ubuntu-24.04 | 2026-12-03T13:43:27Z |
| Windows x64 builds and executes WebAssembly | 144296391607 | windows-2025 | 2026-12-03T13:43:08Z |

The full original decoded logs are retained in `logs/*.log.gz`; initial pinned-checkout excerpts are in `first-checkouts/`. `verified-checkouts.json` records the trusted parser result and SHA-256 for each excerpt. All ten parse to `f91463bd505f7230747bd09e74a6fd16388384fd`.

## Running jobs

| Job | Job ID | Runner labels | Created at (UTC) |
| --- | --- | --- | --- |
| wasm | 144296551695 | ubuntu-24.04 | 2026-12-03T13:43:23Z |
| Full SDL linux-x64 | 144296593516 | ubuntu-24.04 | 2026-12-03T13:43:27Z |

## Queued jobs with no runner

| Job | Job ID | Runner labels | Created at (UTC) |
| --- | --- | --- | --- |
| source | 144296551955 | ubuntu-24.04 | 2026-12-03T13:43:23Z |
| imported-history | 144296551368 | ubuntu-24.04 | 2026-12-03T13:43:23Z |
| board-targets | 144296551624 | ubuntu-24.04 | 2026-12-03T13:43:23Z |
| Native x64 | 144296552063 | ubuntu-24.04 | 2026-12-03T13:43:23Z |
| Full SDL ARMv7 CPU execution | 144296594066 | ubuntu-24.04-arm | 2026-12-03T13:43:27Z |

These five existing jobs have no workflow dependency edge. Their API records have runner_id = 0, an empty runner name, and no executed steps. API started_at equals creation while queued; it is not evidence that execution began. The records establish scheduling/runner-assignment delay, but do not distinguish runner capacity from account concurrency. Two other formerly queued jobs began executing before this receipt was frozen.

## Jobs awaiting wasm

- Portable CLI ubuntu-24.04-arm
- Portable CLI macos-15
- Portable CLI macos-15-intel
- Portable CLI windows-2025
- Portable CLI windows-11-arm
- Native compiled C on macOS arm64
- Native compiled C on macOS x64
- Native compiled C on Windows x64
- Native compiled C on Windows ARM64

These nine jobs explicitly depend on wasm. No substitute result or old-head execution was counted.

## Trusted policy and automatic integration

- Current labels: `ci:compiler`. Root removed the temporary hold after reviewing the frozen candidate and queue state.
- Reviews: 0; commit statuses: 0; concluded unsuccessful checks: 0. No review or additional-check veto was observed.
- GitHub mergeability: `unstable`; current clean-integration guard is false.
- Trusted `ineligibleReason`: null. The trusted evidence evaluator still reports 18 waiting reasons, all retained verbatim in `current-qualification.json`.
- Root requested a retry of trusted auto-merge run **47118683008**, original job **144296592732**, after removing hold. At the metadata observation, **attempt 2 was pending with no job assigned**.
- The first attempt's immutable log proves first checkout of main `a46472e6835824469250a5584f7e8c3cb4f4f70a`, HEAD_SHA = `ec49f4bf516b163bdd87176fa7dba2d7b02853db`, and `PR #76: PR is on hold` at 13:54:50 UTC. The log and run/job metadata are in `auto-merge/`.
- No direct merge, no queued-job retry, and no policy change was performed by this review lane. Automatic integration remains conditional on all 26 exact-current-base jobs passing, clear reviews/checks, and a clean current merge, under the existing trusted policy and double preflight.

## Preserved history and limitations

The parent receipt directory retains the superseded head751 candidate separately: all 27 runs/attempts and 110 job records, including 27 cancellations, with no executed failure. Its four proven SDL successes and original ARMv7 child-test pass remain intact. Those executions are not qualification for replacement ec49.

Replacement ec49 changes only the ARMv7 test fixture's SYS pointer-result width. Original ARMv7 success is not a negative reproduction of the ABI concern. Full metadata, all nine current workflow attempts, all 38 current job records, current checks/reviews/statuses, the replacement diff, and exact immutable identities are preserved in this receipt.

This hosted gate does not erase, reinterpret, or qualify away the separately recorded local sanitizer results, upstream/runtime limitations, or environment limitations. The compiler audit's refusal to compile the two complete IDE sources remains distinct from building and running the supported SDL runtime hosts.

## Files

- `CURRENT.json`: raw current metadata and job-attempt snapshot.
- `CURRENT-with-proofs.json`: the same evidence with checkout parser results supplied to the trusted evaluator.
- `current-qualification.json`: exact counts, all 26 selected identities, queued/running/dependent jobs and evaluator reasons.
- `verified-checkouts.json`, `first-checkouts/`, `logs/`: the 10 successful immutable checkout proofs and logs.
- `snapshots/`: progression, queue analysis and earlier captures.
- `../../snapshots/20261203T1411-superseded-final.json`: complete retained old-head job attempts.

No claim is made about events after the frozen observation.
