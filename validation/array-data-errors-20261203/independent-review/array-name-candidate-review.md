# Independent candidate review

## Result

No introduced regression was found among the independently reviewed accepted
programs at `6c9c5fc`. Exact commit identity and final counts are in
`array-name-final-summary.json`. The remaining null-dot semantic mismatches and
native reference crashes are explicit; this review does not claim complete
array-error parity.

## Executed comparison and final emission verification

The first candidate snapshot (index SHA-256
`71fb61dcf6e04402d9cb7453dcc3d82e89d4a02e81625dae71aa8d6682548250`, runtime
`f64be2004842312a70f0359a237e500104b542c0304f65826acf66829ff7828c`) was loaded
once and executed against 149 full programs in both generated profiles. Every
program was also rerun through both pinned native and WASM references. Source
files changed after the module was loaded; that initial run is not mislabeled
as a run of the subsequent commit.

The exact committed source at `6c9c5fc` was then exported separately. Fresh
emission of all 149 programs in both profiles established:

- 256 generated C files are byte-identical to those already executed.
- 26 compile refusals are exactly unchanged (13 programs in both profiles).
- All 16 changed C files (eight continued-array programs in both profiles)
  were recompiled and executed directly.
- No newly introduced compile error was observed.

The final program classification is 128 programs matching both completed
references, 13 preserved refusal programs, four preexisting left-null-dot
semantic mismatches, and four sources whose native reference crashes. The
continued null-copy inner-close discrepancy found in the initial candidate is
fixed in the exact final commit; both profiles now report error 14 at record 70.

All 19 original #66-review sources remain byte-identical. Nine original failing
programs now match; nine already matching accepted programs remain matching;
the original array-element FOR example retains its scalar-only refusal.

## Baseline classification

An isolated source export of exact qualified main
`327213a483cbf32cc7450bca300b26ceae20a1de` was used to replay all 19 originals
and every candidate mismatch or refusal: 40 programs, 54 actual compiled
executions and 26 preserved compile refusals. Each profile was checked
separately. No source that matched its completed reference on baseline became
mismatched on the candidate. The original candidate's five completed-reference
mismatches were already present on baseline; the final close-cursor correction
fixes one of those and improves the cursor of the separately retained null-dot
case without claiming its error identity is corrected.

## Ownership

The six preserved allocation counterexamples were run under ASan/UBSan in
both profiles at one and 25 repetitions (24 executable runs). Every run
completed with the expected output and no sanitizer diagnostic. All twelve
fixture/profile pairs now retain exactly one live allocation at both repetition
counts, compared with baseline growth from 4 to 76, 5 to 101 or 9 to 201.
LeakSanitizer is disabled in this diagnostic; independent allocation counts
establish the plateau.

All 24 generated translation units, excluding only the unchanged instrumentation
wrapper, were verified byte-identical when re-emitted from exact `6c9c5fc`.
There was therefore no need to rerun unchanged ownership binaries.

## Preserved boundaries

The twelve continued-SWAP examples and original array-element FOR example
remain compile refusals. A separate four-case whole-array-SWAP continuation
probe confirmed identical refusal diagnostics on baseline and candidate;
it does not justify expanding the supported continuation grammar.

Left-null dot expressions retain error 14 in compiled programs while both
references give 16. Right-null dot expressions remain outside qualified parity
because native faults while WASM gives error 6. Whole-array SWAP of present-null
bindings is a separate preserved compatibility gap. None of these is introduced
by the new unknown-name guards or cleanup.

## Evidence

- `array-name-candidate.json`: all initial candidate source/route records.
- `array-name-candidate-classified.json`: exact-baseline replay and categories.
- `array-name-final-6c9c5fc.json`: all 298 emission/refusal checks and changed runs.
- `array-name-final-summary.json`: final exact-commit classification.
- `array-name-ownership-candidate.json`: sanitizer and allocation observations.
- `array-name-ownership-6c9c5fc-identity.json`: 24 exact final emission identities.

This focused independent review supplements the repository and hosted gates.
No repository files or remote references were mutated by the reviewer.
