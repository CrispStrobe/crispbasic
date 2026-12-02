# Combined compiler and native graphics qualification — 2 December 2026

## Candidate and scope

Implementation candidate: `1c695b4c18fa932f604c571644b2b1ed0fca8dc0`.
Git tree: `b3a1d8d19189b27bca3150d5a1f4428c5755d621`.
Base: `ae996ea436a5882d36578718f61e5b86c68e9c1c`.
Active integration: [PR #49](https://github.com/CrispStrobe/crispbasic/pull/49),
`work/combined-qualification-20261202`.

This separate evidence branch retains local qualification without changing the
implementation head or restarting its hosted checks. Do not merge this archive
as another implementation PR.

The candidate includes the current heads of #32 and #40–#48, preserving their
histories. The 86-ref inventory in `branch-reconciliation.json` shows that all
observed implementation branches are ancestors of main or the candidate. The
14 remaining divergent branches are historical evidence/qualification records.
No source branch was deleted or force-pushed, and no default branch was advanced.

The package conflict was resolved by retaining every suite from both parents,
including native file-I/O, sanitizer, native graphics and INPUT prompt tests.
The complete merge policy from #45 remains byte-identical to its reviewed
revision; `ci:compiler` requires the 26 jobs in `hosted-acceptance.json`.

## Repairs found during composition

1. Whole structure-array names reached scalar destination and expression
   paths and could throw internal JavaScript `TypeError`s. Unsupported contexts
   now produce a `CompileError` carrying filename, physical line, BASIC line
   and column. The regression checks 11 statements across all 34 compiler
   targets, or 374 mapped refusals. Parameter, LOCAL and DIM-query paths remain
   supported. A shared native/WASM fixture combines continued DIM, a whole
   structure-array parameter and multiple INPUT prompts using buffered fields.
2. The native graphics runner retained completed WIDTH payloads independently
   of its outstanding-queue limit. Its 100,000-request limit could retain over
   6 GiB. `maxGraphicsBytes` now bounds cumulative headers and argument bytes
   (16 MiB default, configurable through 64 MiB), and refuses an over-budget
   operation before renderer effects. Request count, queue, output and deadline
   limits remain independent. Two independent packet-producer regressions fail
   before the repair and pass after it.

`COMPILER.md`, `GRAPHICS.md`, the graphics ABI and `PLAN.md` now describe the
supported language forms, resource limit and single combined integration lane.

## Executed local qualification

| Suite | Passed | Explicit skips | Failures |
| --- | ---: | ---: | ---: |
| Source/API/package | 381 | 0 | 0 |
| Compiler | 438 | 35 | 0 |
| Native BBCSDL differential | 872 | 0 | 0 |
| WASM BBCSDL / binary64 differential | 778 | 0 | 0 |
| Workflow contracts | 90 | 0 | 0 |
| Actual Linux x64 SDL provider and wrapper | 12 | 0 | 0 |
| Exact vendor export and exported source suite | 381 | 0 | 0 |

These are overlapping suites, not a count of unique tests. The compiler's
skips retain unavailable optional cross-toolchain and Windows-only boundaries.
No failed assertion was suppressed. The export independently verifies all 853
included file records against the candidate tree before running its tests.

The full public corpus passes all 97 registered programs: 340 emissions,
48 reviewed refusals, 156 interpreter executions, 170 compiled executions and
154 exact comparisons, with zero unexpected failures. The 38 unavailable
native pin-reference cases remain explicit. `corpus.json` is the full receipt.

The source/compiler/native baselines started at local precursor
`0ec35e8944f45b78af8df6a8088f1cbaa8063157`; the only subsequent tree change was
adding the seven retained language-evidence files listed in
`qualification.json`. Every owning source, test and configuration byte is
identical to the published candidate. WASM, corpus, workflow, vendor-export
and actual SDL checks ran with the published candidate's complete tree.
`source-inputs.json` fingerprints the current owning files.

## Reference provenance and limits

- The native reference is a reused core-only executable recovered from the
  complete verified 123-member RETURN-parameter evidence archive. Its SHA-256
  matches the original native-build receipt, all seven owning native inputs
  remain byte-identical, and a current-session smoke test passed. The original
  receipt has no embedded local-input attestation; `native-reference.json`
  states this limitation. This is not a fresh local build or complete standard
  library qualification.
- The restricted WASM reference comes from successful hosted run `46761085287`,
  artifact `15552163012`. Its ZIP, module and WASM digests were verified; upstream
  inputs match the lock and every local source matches after explicit Windows
  CRLF conversion. `wasm-reference.json` preserves the details. Binary64
  differential tests compile new C locally; they do not prove new generated
  WASM applications built in this environment.
- The SDL runtime comes from artifact `15553085511` of run `46761085238` at
  historical #48 head `666f45a0`. ZIP SHA-256 is
  `8d102db166925aa4514e7fc0c726e0e4f0bacfb35ab1219716ee0783b2528f41`.
  The provider re-verifies pack/runtime provenance before admission. Actual
  Linux x64 software-renderer/dummy-audio tests execute the final compiler and
  host; `native-sdl-results.json` and `native-sdl-wrapper.json` retain their
  source hashes, output/query anchors and renderer identities.
- ASan/UBSan tests run with LeakSanitizer disabled, as recorded by the harness.
  Allocation-counter tests separately cover the tested ownership paths.
- Local checks do not qualify physical hardware, Windows native graphics
  pipes, a public notarized distribution, or all cross-platform toolchains.

## Hosted gate and integration

PR #49 is ready with `ci:compiler` and `hold`. All component PRs retain `hold`
while this combined candidate is qualified. The selected current-head runs are:

| Workflow | Run |
| --- | --- |
| Native/WASM/portable compiler | [46782206733](https://github.com/CrispStrobe/crispbasic/actions/runs/46782206733) |
| ARM CPU execution | [46782206715](https://github.com/CrispStrobe/crispbasic/actions/runs/46782206715) |
| SDL native and browser | [46782206633](https://github.com/CrispStrobe/crispbasic/actions/runs/46782206633) |
| Windows WASM | [46782206652](https://github.com/CrispStrobe/crispbasic/actions/runs/46782206652) |

At this saved snapshot these runs are queued/in progress. The nine portable
and native-desktop jobs depend on the WASM job and have not yet been allocated;
they remain required. Unselected direct/compact workflow skips are not counted
as successful qualification. `hosted-state.json` preserves the observed jobs;
the 26-job acceptance inventory is authoritative for completion.

Require every selected job and relevant execution/artifact step to succeed on
the final head and current main integration base. Recheck reviews/protection,
head/base refs and the prospective merge tree immediately before normal
expected-head integration. Missing, skipped, neutral, failed or cancelled
required jobs do not qualify. Only after these checks may the candidate's hold
be removed. Verify resulting main ancestry/tree, retain all source branches,
and close any still-open superseded component PRs. Refresh downstream supplier
pins only after that supplier qualification.

## Reproduction

With verified matching references available at the standard `.build` paths:

```sh
npm test
npm run test:compiler
npm run test:compiler:parity
npm run test:compiler:wasm-parity
node --test .github/tests/*.test.mjs
node .github/scripts/check-vendor-export.mjs
node scripts/audit-corpus.mjs --output .build/repository-corpus-audit.json
CRISPBASIC_REQUIRE_NATIVE_SDL=1 CRISP_BASIC_SDL_RUNTIME_PACK=/path/to/verified/runtime \
  node --test tests/native-sdl-graphics.test.mjs tests/compiled-native-sdl.test.mjs
```

Verify all retained files without executing them:

```sh
cd validation/combined-qualification-20261202
sha256sum -c SHA256SUMS
```
