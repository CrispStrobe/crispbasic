# Default file-record reconciliation and qualification — 2026-12-02

## Saved implementation

[PR #57](https://github.com/CrispStrobe/crispbasic/pull/57) now contains
candidate `b8f4ca4c7aade946400fafe45c7df54ed9520ad4`, exact tree
`f7f939be365878130e1d73d1caaa2b244c72705a`, based on
`7039cfc71244b340274905fa7d93f06b7da0b8d7`. Both the original proposal
`d5097e679e1d7d2334334fd8aa7f4b05ad32622a` and the independent implementation
checkpoint `1caddd6541958a4b3b0ddc438e51da5d11bdca01` are parents of the
reconciliation. The fixture contribution `5ea2a00e45005ca5ed74e04bce607c7387cf94e0`
is its third parent. No source history was force-replaced or deleted.

This evidence branch preserves receipts separately and must not be merged as
another implementation proposal. The candidate itself is already saved on
`work/compiler-file-records-20261202` and
`work/compiler-file-record-reconciliation-20261202`.

## Behavior and reproduced defects

Native opt-in `PRINT#` and `INPUT#` use the default untagged five-byte numeric
and forward CR-terminated string format through the existing 256-byte managed
file cache. The implementation and fixtures preserve default refusal, both
WASM host refusals, every cross-target refusal and compact C89 refusal.
Alternate OS-selected 64-bit/80-bit file formats remain unsupported.

Independent review reproduced three errors in original PR #57 and checked the
corrections against the pinned native interpreter in both generated profiles:

| Probe | Original proposal | Reference and reconciled compiler |
| --- | --- | --- |
| Legacy signed integer and truncated numeric records | Decoded all values as zero | Retains signed integer payload and zero-fills only missing bytes |
| Three expressions just below FLOAT40 halfway boundaries | Rounded extended arithmetic directly | Narrows to binary64 first, producing exact oracle bytes |
| `PRINT#5,2^128` with no open channel | ERR 222, Invalid channel | ERR 20, Number too big, before channel lookup |

`INPUT#` also participates in the existing string-mutation guards: unsafe slice
RHS and RETURN-formal argument mutations now fail closed with source diagnostics.
The original PR's completed-record fixture remains intact. Historical record
programs from `48bb900` were restored against the new opt-in transport, including
all three formerly failing overflow cases. Fixed fixtures cover additional
256-byte boundaries, nested operations and strings longer than 65,535 bytes.

The [independent oracle evidence](https://github.com/CrispStrobe/crispbasic/blob/1514268f56a7ea6e05084596d856e725fe5e4f5f/validation/file-record-oracle-20261202/README.md)
contains 56 anchored native observations and their replay procedure.
`review/independent-record-review.json` preserves the old/new/reference outputs,
bytes, effect diagnostics and allocation counts. Both reviewed compiler-file
hashes exactly match this candidate (`candidate.json`). Four caught-error
scenarios, each run once and 200 times in both profiles, retained only the
current error-report allocation with no growth.

## Completed local gates

| Gate | Result |
| --- | --- |
| `npm test` | 381 passed; zero skips |
| `npm run test:compiler` | 501 passed; 35 explicit platform/toolchain skips; zero failures |
| Native compiler parity | 904 passed; zero skips |
| WASM compiler parity | 798 passed; zero skips |
| Workflow contracts | 90 passed; zero skips |
| Consumer export verification | 857 tracked files verified; exported source suite 381 passed |
| Focused record/core/ownership/sanitizer checks | 72 passed; zero skips |
| ASan/UBSan native cross-reader suite | 11 passed; zero skips |
| Target boundary sweep | 136 refusals and two opted-in native cases passed |
| Repository execution corpus | 97 programs, 170 GCC builds/executions, 156 interpreter runs, 154 exact comparisons; zero unexpected failures |

Counts from overlapping suites must not be added as independent cases. Native
and WASM parity used the unchanged package test lists with Node
`--test-concurrency=2`; assertions, budgets and source were unchanged. The
35 compiler skips are explicitly retained in `local/compiler.log`: unavailable
cross compilers/CPU oracles and the Windows-only boundary on this Linux host.
They are not platform qualification.

The corpus emitted 85 programs and recorded 12 reviewed refusals per profile
across native, binary64, Pico and Uno. Its 16 additional native compiled runs
have no interpreter pin bridge; another 22 reference routes need SDL. Pico/Uno
results in this audit are C emission, not firmware or physical-board execution.
Full report, exact status counts and reference identities are in `corpus/`.

The oracle binaries were reused from verified build receipts, not rebuilt in
this session. Native/WASM asset hashes and all ten WASM local-source input
hashes match the candidate; see `local/oracle-identities.json`.

An initial focused test run passed 38 checks. The first expanded run passed
68/69 and failed a newly written test's expected diagnostic-code predicate;
the actual compiler correctly refused the unsafe slice. The expected code and
RETURN fixture were corrected, and the final 72-check run and full compiler
suite passed. Both earlier raw logs are retained. The corrected test did not
relax the compiler refusal.

## Other reconciled PRs

- [#52](https://github.com/CrispStrobe/crispbasic/pull/52) is saved at
  `e0bae415a26419ab31f455ba0363a81955d9cb2c`. The reviewed signal-masking C
  implementation is unchanged. Follow-ups preserve compiler-optional source
  tests while requiring the deterministic fork regression in the Linux/macOS
  SDL jobs. 105 focused/CI-policy checks passed; `sdl/` retains controlled
  missing/broken/required-compiler probes, including intentional negative exits.
  No evidence connects this to the earlier #49 hold-process failure.
- [#56](https://github.com/CrispStrobe/crispbasic/pull/56) is saved at
  `1bbe7b215dd8d464448bbaa7ca731dcc9011fcd7`. The reviewed roadmap/changelog
  separates supplier/corpus/consumer evidence, corrects the default file format
  and compact PROC boundary, and requires a release dry run. Existing source
  history is retained; no release was published.

## Hosted gate and continuation

`hosted-snapshot.json` records all three PRs open and main still at `7039cfc`.
The current compiler, SDL, ARM and Windows-WASM workflows remain queued.
`ci:compiler` selects the complete 26-job gate for implementation PRs; neither
labels nor skipped jobs establish execution. The docs PR uses baseline checks.
No PR was merged on these local results. Re-read remote heads and the current
integration base before continuing; any base advance needs qualification under
the existing policy. Downstream supplier pins remain at the previously qualified
implementation until a new qualified supplier is available.

To reproduce the candidate checks, check out `b8f4ca4`, prepare the pinned
native/WASM references and run the package scripts above, then:

```sh
node --test .github/tests/*.test.mjs
node .github/scripts/check-vendor-export.mjs
npm run audit:corpus
CRISP_BASIC_TEST_FILE_RECORD_SANITIZERS=1 node --test tests/compiler-file-record-native.test.mjs
```

`local/parity-results.json` records the exact parity commands. The archived
independent review script retains its original workspace paths; checked-in
tests reproduce the corresponding regressions without those paths.
`SHA256SUMS` verifies all receipt files without executing archived programs.
