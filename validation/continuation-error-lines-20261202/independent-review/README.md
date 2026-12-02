# Independent continuation error-location review

## Result

All tested error locations match both pinned interpreter backends. Forty
independent programs were executed in native BBCSDL, WASM BBCSDL, native-profile
generated C and binary64-profile generated C. The original blank-record `DIV`
counterexample is preserved byte-for-byte, verified against the earlier #64
receipt.

The compiled source digest is
`b0055df9151a2f19614f3ce994ce18c33d76b42ff49ca1208f379933c91a8594`,
verified against local implementation commit
`b0833c8ff0ee62aff23d7cddfd791683746b2d0b`.
The initial candidate execution and invariance checks ran against that exact
compiler content before its commit; their recorded checkout heads retain the
actual historical parent identities.

| Check | Result |
| --- | --- |
| Native/WASM reference agreement | 40/40 complete outputs identical |
| Compiled executions | 80, all normal completion with empty stderr |
| Trapped error-line comparisons | 76/76 correct |
| Previously incorrect error-line observations corrected | 46, across 23 programs and two profiles |
| Complete compiled/reference output agreement | 62/80 |
| Retained preexisting error-code/message mismatches | 18 observations, nine programs, five classes |
| Existing nontrapping continuation generated C and source maps | 62/62 byte-identical |
| Debug hook sites and source maps | 80/80 identical |
| Source/runtime/compact/debug API inputs | 5/5 byte-identical |

The two programs with no trapped error are included in complete output checks;
they do not increase the ERL comparison count. Counts overlap and are not a
single summed test total.

## Scope and retained discrepancies

The probes cover expression lookahead, earlier-versus-later failures, three
continued records, numbered and unnumbered source, blank physical records,
caller return versus callee errors, string/array early argument validation,
assignment conversion, array initializer comma positions, whole-array shapes
and actual arguments, and DATA source attribution plus successful READ
restoration.

The unchanged full-output discrepancies are negative-square-root errors,
negative array bounds, excess array initializers, invalid DIM query axes, and
the lexical interpretation of a builtin-looking DATA value. For each such
observation, the old and new compiler error code/message are identical; its
error line now agrees with the interpreters. These cases are explicitly not
counted as full language parity. `review-summary.json` retains every exact
old, new and reference output.

No new mismatch was observed. This review establishes the exercised behavior
on local Linux x64 and the verified WASM reference; it does not replace the
repository's required hosted platform qualification.

## Reproducibility

`fixtures.mjs` contains all forty sources. `run-probes.mjs` accepts a candidate
checkout path and an output label. Its `--oracle-only` switch executes only
the interpreter backends; `--start=30` selects the ten additional fixed edge
programs. Set `CRISPBASIC_REVIEW_REFERENCE_ROOT` to a checkout containing the
verified `.build/crispbasic-native` and `.build/wasm/` assets when this evidence
directory is moved.

The baseline compilation is `6815a0ae957dc84b63a98ec187365305c2766445`.
`baseline.json` records the first thirty programs and `baseline-extra.json`
records the final ten. `candidate-initial.json` records both compiled profiles
for all forty. `final-oracles.json` contains the final native/WASM replays.
`invariants.mjs` accepts separate baseline and candidate checkout paths.
`summarize.mjs` recomputes the asserted classification from the saved JSON,
with optional `CRISPBASIC_REVIEW_CANDIDATE_ROOT` and
`CRISPBASIC_REVIEW_IMPLEMENTATION` for relocated checkouts.

Both references use locked upstream
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. The locally rebuilt native binary
SHA-256 is `e3215501bfe36c1817e0fbab8db6a3d1ae21f97d84c5bec618af33afb8285bcb`.
The WASM reference comes from artifact `15644084397`, with module digest
`0a6a56cde38da0287d677aaa2f0beddc7c6cd938a5a56b34683b88f6e7e81031`.
The parent continuation's reference receipt preserves the archive and all
build-input checks.

Intermediate `oracles`, `edge-oracles` and `review-summary-wasm` files retain
the actual earlier observations before the native build was available.
Generated C files and binaries in the working execution directories are
reproducible intermediates; the durable review comprises these scripts,
sources, JSON receipts and logs.
