# Ordinary-call and RETURN ownership continuation — 2026-12-03

This record preserves the intake, original counterexamples, independent reviews,
local qualification and publication identities for [PR #72](https://github.com/CrispStrobe/crispbasic/pull/72).
The composed candidate is `922e49eda9bb80baedc3c45d9f947145b1ef601d`, with tree
`da7f6fbb104409e54c462ffaed2be13c8c2e5244`. It retains #68–#71 through merge
ancestry. Main at intake was `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`.
No release or downstream supplier pin was changed.

## Corrections and unchanged originals

| Reproducer / boundary | Before | After, both generated profiles |
| --- | --- | --- |
| `ordinary-scalar-argument-residual.bas`, one versus 25 caught failures | 4 / 76 live allocations | 1 / 1 |
| `return-copyback-failure-residual.bas`, one versus 25 caught failures | 2 / 26 live allocations after the entry-only repair | 2 / 2 |
| Callee LOCAL handler during RETURN copyback failure | Incorrectly handles the conversion failure | Caller handler runs; body LOCALs have restored, current formal values and completed destination writes remain |
| Error during FN result-expression evaluation | Callee LOCAL handler applies | Preserved |

The remaining allocations are live report/current bindings. Constant counts
establish that these repeated failure paths do not retain abandoned ownership;
they do not assert that every error-expression path in the compiler is leak-free.
The two allocation-growth reproducers in the table remain byte-identical in
`independent-review/` and the registered regressions. Twenty-four entry cases and seventeen RETURN cases
produce 41 fixed fixtures. Thirteen portable overflow companions are included
within those 41, using exact integer `4294967296`; the original `1E100` probes
remain unchanged in evidence. Actual ARMv7 qualification remains a hosted gate.

The production change uses existing pending ownership for all nonempty user
parameter lists, stages RETURN values and an optional FN result separately,
and removes callee handlers before copyback while retaining the call frame
for error cleanup. The shared runtime, compact compiler, source preparation,
interpreter lockfiles and build inputs remain unchanged.

## Independent review

`independent-review/README.md` and its `MANIFEST.json` preserve original sources,
reference identities, complete observations, reproduction scripts and final
source/registration review. Generated C and executable scratch directories are
excluded because they can be reproduced from the identified compiler and sources.

- Entry-only review: 52 sanitized generated executions with exact reference
  outputs. Focused call-entry probes retain constant ownership; adjacent
  copyback and expression-temporary residuals are recorded separately.
- Final copyback/handler review: 44 sanitized generated executions across
  sixteen original probes, plus 38 across thirteen portable companions.
- Eight representative sources across all 34 targets: 272 identical generated
  C/metadata or identical explicit refusals for unaffected paths.
- Final compiler source SHA-256:
  `262e1c40026cd08ed57cfb9063f4b181461f2fb494e49e906940d9d8a7cf0a76`.

These local sanitizer diagnostics use ASan/UBSan and independent allocation
counters, with LeakSanitizer disabled for those diagnostics only. They do not
replace the unchanged full-strength hosted sanitizer gate.

## Local qualification

| Check | Result |
| --- | --- |
| Focused call ownership, sanitizers and target boundaries | 123 passed, no skips |
| Source/API/package suite | 402 passed, no skips |
| Native BBCSDL semantic comparisons | 1,360 passed, no skips |
| WASM BBCSDL semantic comparisons | 1,251 passed, no skips |
| Full compiler suite | 1,676 passed; 37 explicit tool/platform skips; one unchanged LeakSanitizer/ptrace host failure |
| Complete workflow-policy suite | 107 passed, no skips |
| Complete repository corpus | 97 programs; 170 compiled executions; 154 exact comparisons; zero failures |
| Exact consumer export | 893 Git blobs/modes verified; exported source suite 402 passed |
| Source release inventory | Passed with clean Git and 915 inventory entries; no publication |

Counts overlap and must not be added. Native/WASM semantic suites compile host
C against their corresponding interpreter reference; they do not themselves
establish execution of every emitted WASM artifact. Complete commands, times,
exit codes and source identities are in `local/*.json` with matching logs.
The full compiler failure in `compiler.log` remains the execution host's
LeakSanitizer/ptrace incompatibility before debugger startup; no assertion,
sanitizer option in that required test, or runtime limit was relaxed.

The source/compiler/parity run used local `30911e1`, published as `bd3932f3`,
tree `571e3f1c`. The later merge of #71 changes only eight Markdown files,
including two narrow wording corrections; all executable/test/configuration
bytes are identical. Workflow/export/package checks execute the composed
`da7f6fbb` tree. `publication.json` maps local authored commits to their
remotely published commits with independently verified identical trees.
The final corpus audit also uses the composed tree: all 97 programs completed,
with 340 emitted outputs, 48 expected refusals, 156 interpreter executions,
170 compiled executions and 154 exact comparisons. Thirty-eight native pin
references were explicitly unavailable; they are recorded as such, with zero
unexpected failures. The complete per-fixture record is
`local/repository-corpus-audit.json`.

## Intake, documentation composition and hosted gates

The initial 150-head inventory is in `intake/`. #70 already preserved #68 and
#69; unrelated historical non-ancestor branches contained evidence or the
previously superseded #54 proposal. No old branch was deleted. New #71 adds
the approved shared SC/EM/W64 roadmap and refreshed README material. Its exact
head `74380c1` is preserved, while the two PLAN conflicts retain the newer #67
qualification, null-binding corrections and call/RETURN scope. All newly
scoped EM/64-bit implementation checkboxes remain open.

`intake/hosted-job-logs.tar.gz` retains the complete successful/failed intake
job logs; metadata and immutable checkout proofs are beside it. The original
#70 SDL failure is also retained in `sdl-review/`: embedded ON ERROR exited 1
with empty streams, while its direct process returned 0. Thirteen relevant
source inputs match the passing #68 job. The child-runtime cause is unknown;
no local SDL replay or speculative flaky classification is claimed.

The #72 gate must execute all 26 selected jobs against its current head and
current main, with immutable initial-checkout identities and the trusted merge
policy. Earlier #68/#70 successes, the original #72 scheduling head and local
checks do not qualify the new composition. Holds remain until that gate and
review complete. Hosted snapshots are observations, not a replay of every raw
API page and both complete integration preflights. No candidate merge policy
was used to qualify its own integration.

The final current-head snapshot in `hosted/final-current-head/` verifies
`922e49e` against main `d9d2bca` and test merge `9744f3b`: 17 selected jobs are
queued and nine dependent jobs have not yet been created. None has completed,
so this candidate has no initial-checkout log proof or successful hosted gate
yet. All five component/composition PRs remain held, and the 152-head inventory
retains all prior branches. This snapshot is pending qualification, not a
successful integration preflight.

## Remaining bounded follow-up

`independent-review/inside-argument-expression-residual.bas` retains a string
operand when a function inside that same argument expression fails. Entry
cleanup reduces growth from 3/51 to 2/26 allocations; the RETURN patch leaves
that program's generated C byte-identical. This general expression-temporary
lifetime task remains open in PLAN.md. Its original and exact baseline/final
observations are preserved rather than replaced with a passing example.
