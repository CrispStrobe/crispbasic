# Final read-only CI follow-through — 3 December 2026

This continues the intake archive saved by the parent at evidence commit
`fe77c1e`. The earlier archive and original intake files remain unchanged.
Monitoring stopped after the parent's final capture request. No background
monitoring remains active, and no remote mutations were made by this audit.

## Latest qualification snapshot: 06:52:25 UTC

| PR | Successful required jobs | Running | Queued | Not yet created | Failed |
| --- | ---: | ---: | ---: | ---: | ---: |
| #68 | 13 | 0 | 4 | 9 | 0 |
| #70, current ready-state scheduling | 0 | 0 | 17 | 9 | 0 |

Both candidates remain open, non-draft, and labelled `hold` plus `ci:compiler`.
Neither has completed its 26-job integration gate. Main remains
`d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`.

### PR #68

- Candidate: `66702a9752eaadaca0d5d6897bb91c6982ac85bc`.
- Test merge: `3bf3f21c332d16c1d5e306a4e35cd84d0ad0106a`.
- Test tree: `85144d2f74cfdb992e5bec266637a5ae58a3f93e`.
- CI run: `47047060007`.
- ARM CPU run: `47047060038`.
- SDL run: `47047059969`.
- Windows WASM run: `47047060040`.

The four remaining queued jobs are `imported-history`, `board-targets`, `wasm`
and `Full SDL single offline HTML page`. The five portable CLI and four native
desktop compiler jobs depend on the WASM prerequisite and do not yet exist.

All thirteen successful selected jobs have a parsed immutable first-checkout
proof identifying the exact current test merge. The nine original prefixes
are preserved in `checkouts/baseline-prefixes.json`; the new ARMv7 CPU, AArch64
CPU, source and Linux x64 SDL prefixes are separate files. The trusted policy
comes from actual main `d9d2bca`, not from either candidate.

The full latest trusted-main evidence evaluation has no failed-job, independent
check/status, or review veto. Its remaining qualification reasons are queued
workflows, queued jobs and missing dependent jobs. `hold` remains an independent
eligibility veto. No policy rule was relaxed, and the merge orchestrator was
never invoked.

### PR #70

- Candidate: `47be323222056a31318ad55e1043de703ad9e3d0`.
- Test merge: `520efb87382b5a491c1fd7aabb539c4152839666`.
- Test tree: `1d199b5e3debb8d30513c80ffd6c553915d1d06e`.
- Ordered parents: main `d9d2bca` followed by candidate `47be323`.
- CI run: `47052302419`.
- ARM CPU run: `47052302335`.
- SDL run: `47052302485`.
- Windows WASM run: `47052302326`.

The Git commit API verified the exact #70 test-merge parents and tree during
the first scheduling capture. The final PR metadata still identifies that
same merge and unchanged head/base. Its ready-state scheduling created all
17 immediate selected jobs; the remaining nine are dependent jobs. Earlier
draft/baseline skipped and cancelled runs are retained in the metadata and
are not relabelled as successful current qualification.

## Files and replay

- `scheduling-68-and-70.json`: initial second-round scheduling and #70 merge
  identity, captured at 06:44:31–06:44:59 UTC.
- `latest-snapshot.json`: final #68 PR, main, runs/attempts/jobs, checks,
  statuses, reviews and changed files, with capture timestamps.
- `latest-policy.json`: final trusted-main evaluation and all thirteen
  verified checkout identities.
- `pr70-final-scheduling.json`: final #70 ready-state run/job mapping and
  earlier scheduling history, captured alongside the final #68 snapshot.
- `timeline.json`: compact progress observations without duplicating earlier
  multi-megabyte snapshots.
- `evaluate.mjs`: local-only replay of saved inert metadata and logs using
  the trusted main policy; it makes no network requests or merge calls.
- `SHA256SUMS`: hashes of every final file.

Run `node evaluate.mjs` in this directory to reproduce the final policy
evaluation. A future integration decision must recheck live main, candidate,
test-merge identity and all required jobs. These pending snapshots authorize
no merge and establish no release or downstream adoption.
