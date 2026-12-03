# PR #67 hosted qualification follow-through

## Preserved checkpoint — qualification pending

Candidate `d8b3d04fb40d4ac763aed95e39ee4ed907f29c55` is based on actual main
`327213a483cbf32cc7450bca300b26ceae20a1de`. Its test merge is
`6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a`, whose ordered parents match that
base and candidate and whose tree is `c170cb8072a886f93152a733885be9f0726b9fa3`.

This checkpoint independently verifies **25 of the 26 required executed jobs**.
Windows x64 native compiled C remains running. The CI metadata snapshot and
exact trusted-policy waiting reasons are in `metadata-capture.json` and
`replay-result.json`. This checkpoint does not qualify or merge the PR.

| Workflow | Selected run | Observed state |
| --- | --- | --- |
| Native/WASM/portable compiler | [47038016127](https://github.com/CrispStrobe/crispbasic/actions/runs/47038016127) | Windows x64 compiler running; other selected jobs passed |
| ARM CPU | [47038015925](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015925) | Passed |
| SDL | [47038015988](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015988) | Passed |
| Windows WASM | [47038015766](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015766) | Passed |

## Immutable checkout evidence

`checkout-receipts.json` records each completed selected job's log URL, complete
decoded UTF-8 byte length and SHA-256, observation time, and exact initial
checkout identity. The compact files in `checkouts/` preserve the beginning of
each original log through the following action boundary. They preserve the
initial pinned checkout, repository identity, fetched PR merge ref, checkout
command, and reported SHA. Full downloaded logs remain transient; their hashes
identify the captured originals, while the durable excerpts are independently
hashed and are sufficient to replay the checkout parser. No artifact ZIP
download or artifact-content verification is claimed here.

`policy.mjs` is copied byte-for-byte from trusted main `327213a`; its Git blob
and SHA-256 are in `policy-identity.json`. `replay.mjs` imports that unchanged
policy and checks the raw API metadata, exact merge parents/tree, every preserved
checkout excerpt, expected-job inventory, all observed attempts, reviews,
statuses and checks. API pagination is preserved, including more than one page
of check runs. Run locally with:

```sh
node validation/array-data-errors-20261203/hosted-final/replay.mjs
```

The pending checkpoint deliberately exits with status 1 and reports the
remaining wait reasons.

## Preserved automatic-integration policy discrepancy

The original unlabelled PR CI run `47037977893` was created at
`2026-12-03T04:48:45Z` and cancelled at `04:49:05Z`. Its `release` job
`144019019416` reports cancellation, zero steps, and identical start/completion
timestamps `04:49:05Z`. All three newer CI runs report that job skipped with
zero steps, including job `144041464025` in selected run `47038016127`.
All captured run attempts are 1.

The workflow's release selector allows only a version-tag push or an explicit
`workflow_dispatch` with `release_dry_run`. It cannot execute for these
`pull_request` events, and the repository integration contract excludes manual
release qualification. Nevertheless, the trusted policy ignores newer skipped
records and retains the old cancelled record in its latest-job map, then vetoes
it even though `release` is absent from the required-job set. The exact
`Qualification cancelled: .github/workflows/ci.yml: release` reason is
preserved. No cancellation was discarded or requirement waived in this record.
The root continuation must resolve this discrepancy before merging.

## Additional independent semantic review

`independent-review/` preserves the separate review's unchanged script, complete
48-program probe set/results and terminal log: **96 generated-C/reference
comparisons passed**, across native and binary64 profiles, with no mismatch.
The script checked the reused interpreter's recorded native binary digest and
upstream commit and all WASM local-source/module/binary digests before running.
It probes additional DATA grouping/error precedence and array shape/type cases.
The script retains its original workspace paths as an honest execution record;
relocate those paths and provide the exact candidate/baseline worktrees before
re-running. These local comparisons do not substitute for hosted qualification.
