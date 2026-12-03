# CrispBASIC intake and qualification snapshot — 3 December 2026

This is a read-only repository intake. No remote branch, PR, label, workflow or
production file was changed by this audit. Repository metadata was captured
starting at 06:23:50 UTC; each saved snapshot records its own capture time.
Subsequent implementation and qualification must recheck the live refs.

## Repository state

- Main: `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63` (qualified #67 merge).
- Open [#68](https://github.com/CrispStrobe/crispbasic/pull/68):
  `work/scalar-structure-ownership-20261203` at
  `66702a9752eaadaca0d5d6897bb91c6982ac85bc`, `ci:compiler` and `hold`.
- Open [#69](https://github.com/CrispStrobe/crispbasic/pull/69):
  `fix/standalone-wasm-on-error` at
  `df8625c955c7e3c7b87cea988fa611dcc63217f6`, no qualification labels at intake.
  Its production/test files do not overlap #68's changed files.

The 145 remote branch heads are captured in `remote-heads.json`. Complete local
Git ancestry was inspected (`--is-shallow-repository` is false). Of these heads,
111 are ancestors of main, three are pending #68 or its included checkpoints,
and 28 have only evidence-file changes in commits not already reachable from
main or #68. `branch-ancestry.json`, `branch-unique-commit-audit.json` and
`branch-classification.json` preserve the per-ref analysis. Merge-base diffs can
make old evidence branches appear to contain additional implementation; the
unique-commit analysis excludes implementation commits already in main/#68.

The remaining three heads are #69, closed/superseded #54, and an opt-in Windows
diagnostic. #54's narrower matrix destination implementation was already
rejected in favor of qualified #53; PLAN.md preserves that decision and its
original unchanged fixture. `diagnostic/crisp-win-record` at `f1a0ca7` adds only
diagnostic tooling and an optional workflow input, not a compiler/runtime
change. Its prior explicit review at `6783683` is retained in
`preserved-windows-diagnostic-review.json`. Neither is an additional production
lane to merge. No further unintegrated production work was found.

## Exact #68 qualification identity

- Candidate: `66702a9752eaadaca0d5d6897bb91c6982ac85bc`.
- Base: `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`.
- Test merge: `3bf3f21c332d16c1d5e306a4e35cd84d0ad0106a`.
- Test tree: `85144d2f74cfdb992e5bec266637a5ae58a3f93e`.
- Ordered parents: base then candidate, verified through the Git commit API.

Required runs:

| Workflow | Run |
| --- | --- |
| Main CI | [47047060007](https://github.com/CrispStrobe/crispbasic/actions/runs/47047060007) |
| ARM CPU | [47047060038](https://github.com/CrispStrobe/crispbasic/actions/runs/47047060038) |
| SDL | [47047059969](https://github.com/CrispStrobe/crispbasic/actions/runs/47047059969) |
| Windows WASM | [47047060040](https://github.com/CrispStrobe/crispbasic/actions/runs/47047060040) |

The first saved snapshot contains 3 successes, 2 running jobs and 12 queued
jobs. The raw-job follow-up at 06:26:22 UTC contains 5 successes and 12 queued
jobs, with 9 dependent jobs not yet created, out of 26 required. This is not a
passing gate. The nine absent jobs are the five portable CLI matrix entries and four
native macOS/Windows compiler entries, which follow the WASM prerequisite.

`pr68-selected-qualification.json` preserves full selected run metadata and
normalized jobs; `pr68-raw-selected-jobs.json` preserves the raw job metadata.
`trusted-auto-merge.mjs` is extracted exactly from main `d9d2bca`; its exported
read-only inventory function produces the 26 jobs in `pr68-expected-jobs.json`.
Only its inventory and checkout-parser functions were called; the merge
orchestrator was not called. Candidate policy code was not used for eligibility.

The successful macOS ARM64 SDL job `144049344294`, macOS x64 SDL job
`144049344296`, Windows WASM job `144049344981`, Windows ARM64 SDL job
`144049344209` and Windows x64 SDL job `144049344344` each identify the expected
test merge in their immutable first checkout. Exact decoded log prefixes
through the following step boundary are in `pr68-checkout-prefixes.json` and
`pr68-windows-sdl-checkout-prefixes.json`. The trusted main checkout parser
independently accepted all five; the parsed identities are in
`pr68-expected-jobs.json`. These five proofs do not qualify the remaining jobs.

## Integration order and follow-up

Keep #68 unchanged while its current hosted gate completes. Review #69 in
parallel. A successful #68 integration advances the base, so any #69 or later
combined candidate then requires fresh full qualification against that actual
main. #69 currently has only baseline CI queued and its expanded workflows
skipped; its local PR-body results are not a hosted integration gate. Its
standalone Emscripten longjmp repair and exact local/global ON ERROR regression
are coherent on inspection; dedicated source/execution review is separate.

PLAN.md still records the present-null SWAP and left-null dot-operand parity
residuals, numeric DATA parsing residuals and explicit empty-array/continued
SWAP refusals. The scalar-structure retained-ownership residual is the work
already preserved in #68 and must not be reimplemented.
