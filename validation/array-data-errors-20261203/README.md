# Array and DATA error qualification — 2026-12-03

## Candidate and scope

Implementation [PR #67](https://github.com/CrispStrobe/crispbasic/pull/67) is saved
at `d8b3d04fb40d4ac763aed95e39ee4ed907f29c55`, tree
`c170cb8072a886f93152a733885be9f0726b9fa3`, on actual main base
`327213a483cbf32cc7450bca300b26ceae20a1de`. This evidence branch preserves
receipts without changing the candidate. Do not merge evidence independently.

The December 3 intake verified all 26 selected #66 jobs, including each initial
pinned checkout's exact synthetic merge. Candidate, executed merge and actual
#66 merge have the same tree. All 134 previously observed remote heads remain
unchanged; the deleted #66 source ref was restored to `7a369686`.

The continuation preserves context-dependent array lookup errors, type and
shape errors, subscript precedence, and continued first-index records. Failed
whole-array operand resolution releases staged values and the retained
destination. Numeric DATA errors occur at their evaluation point, with earlier
errors and owned operands preserved. The source suite contains 140 additional
fixed programs: 33 array runtime, 57 lookup/cursor, and 50 DATA syntax cases.
All three collections run through native/WASM references and the existing
portable suite selected by both Windows compiler jobs. The three dedicated
core suites retain sanitizer, allocation and target-boundary checks.

## Evidence status

This initial evidence checkpoint records implementation and independent local
review. Full current-candidate local suites and all 26 hosted jobs are running.
No pending or skipped hosted job is a qualification pass. `hold` remains on the
PR until its complete current-head/current-main gate is established.

The interim combined focus passed **818 tests, zero failures/skips** before
the final test-only additions. The separate lookup core passed **120 tests**
before four grouped-index companions were added. Those four programs were
then observed on both references and both generated profiles; their exact
sources and outputs are in `local-interim/grouped-index-probes.json`.
Do not relabel an earlier suite as a final-candidate full run.

## Independent review

The array review retains all 19 original #66 sources byte-for-byte. Of its
149 programs, 128 match both interpreters in both generated profiles, 13 retain
existing compile refusals, four retain left-null-dot mismatches, and four fault
in the native reference on a right-null-dot operand. Final emission comparison
verifies 256 unchanged generated files, 26 unchanged refusals and 16 changed
files that were recompiled and executed. No new regression was found.

Six whole-array allocation counterexamples were run in both profiles at one
and 25 repetitions under ASan/UBSan. All now retain **1 / 1** live allocations;
baseline pairs grow **4 / 76**, **5 / 101** or **9 / 201**. The 24 instrumented
programs are identical at the independently reviewed checkpoint.

DATA review passed **52 adversarial reference/sanitized-C executions** and
**24 non-DATA generation/source-map comparisons**. Its original unfinished
string counterexample remains unchanged: allocation growth **3 / 27** is
repaired. Nested structure-array call/DATA cleanup retains global text and
releases each pending node once. A distinct scalar-structure call such as
`PROCtake(s{},FNread)` retains the same **10 / 58** allocation growth in the
unchanged baseline and candidate; it is a separate existing staging gap.

These counts overlap. ASan diagnostics use the existing `detect_leaks=0`
convention; independent live-allocation counters check the exercised ownership
paths. The unchanged full-strength hosted sanitizer gate remains required.

## Remaining boundaries

- Present-null whole-array SWAP and left-null dot identities remain gaps.
- Right-null-dot native crashes are retained as evidence, never pass anchors.
- Numeric DATA bare `.`, incomplete `1E` / `1E+`, and unclosed array operands
  retain older parsing/first-error differences; whole-array DATA is refused.
- Continued SWAP, array-element FOR, compact C89 and indirection boundaries are
  unchanged. No source, expected byte, timeout or target capacity was relaxed.
- This work does not publish a release or advance downstream supplier pins.
  Local compiler differential runs execute generated host C against the pinned
  native and WASM references; they do not establish fresh generated-WASM,
  physical-device or signed-distribution qualification.

## Reproduction and identities

Check out the exact candidate and follow `.github/README.md` to build the pinned
native reference. The WASM oracle used locally is artifact `15666715088` from
run `46988856003`: archive SHA-256, CRC, upstream revision, local build inputs
and both output digests were verified. `source-and-oracle-identity.json` and
`oracles/` retain these identities. Interpreter sources/locks, compact C89 and
source preparation are unchanged.

Run the registered checks without modifying their assertions or budgets:

```sh
npm test
node --test .github/tests/*.test.mjs
npm run test:compiler
npm run test:compiler:parity
npm run test:compiler:wasm-parity
npm run audit:corpus
node .github/scripts/check-vendor-export.mjs
npm run verify:release -- --json --require-clean-git
```

Component and independent reports identify actual local commits; publication
mapping records connect those commits to identical remotely stored trees.
Historical ad hoc probe scripts retain their original working paths. Their
JSON records preserve the exact programs and outputs; the checked-in fixed
suites above provide the portable reproduction path.
