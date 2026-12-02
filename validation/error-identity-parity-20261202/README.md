# Error identity and DATA array-name continuation — 2026-12-02

## Candidate and scope

Implementation [PR #66](https://github.com/CrispStrobe/crispbasic/pull/66) has
published head `7a369686e543efa925f0a9147a6b313cd18fe38e` and tree
`3ae95815a12b6f384e51431b992cd7fefa95ec54`, based on qualified main
`c4a9d6aed5454428c9f341a3911ded52628bae3c`. Its current synthetic PR merge is
`1bdfaff60b9a7df23c5c8c0aea7734e57fa0d2ec`.

The candidate corrects five full error-identity classes from the preserved #65
review: negative SQR (21 / Negative root), negative array bounds (10 / Bad DIM
statement), excess initializers (16 / Syntax error), invalid DIM query axes
(15 / Bad subscript), and un-tokenized numeric DATA naming a never-created
array (26 / No such variable). All nine original programs are retained
byte-for-byte in the regression fixtures. Existing ERL-only fixtures remain.

The DATA repair applies the same read lookup to ordinary expressions. Reads
fail before evaluating indexes and do not create an unknown name. Creating
destinations and DIM retain a null name after failure; LOCAL, PRIVATE and
formal/RETURN binding preserve that distinction. Known null bindings continue
to report error 14. The candidate also releases rejected owned SQR arguments
and retained array-expression destinations before the demonstrated caught
failures abandon their generated C frame.

Production changes are original compiler code. Interpreter sources were not
used to implement them; pinned native/WASM executions supplied behavioral
observations. Compact C89, source preparation and interpreter build locks are
unchanged. No release, external corpus repin or Brickwright repin is included.

## Reconciled intake

PRs #63, #64 and #65 were already merged at intake. #65's complete 26-job gate
was independently verified: every successful selected job's immutable first
checkout identifies `bf803e876133d7b11eaa98be2b10c0d33418086b`, whose parents
and tree match actual merge `c4a9d6ae`. See `intake/README.md` and the adjacent
JSON receipt, including job identifiers, log excerpts and hashes.

No open PR remained when the continuation started. The existing
`fix/error-parity-followthrough-20261202` branch was the exact #65 head, not
another implementation. The deleted #65 source branch was restored to
`1f1702e0`. All 129 preexisting remote branch heads remained unchanged through
the published candidate; six refs were added, including the restored source
ref. `intake/ref-preservation.json` and both complete inventories preserve this
comparison. Do not separately merge the new component checkpoint branches.

## Local qualification

| Check | Result | Receipt |
| --- | --- | --- |
| Source/package | 402 passed, zero skips | `qualification/source.log` |
| Final exact consumer export | 882 Git blobs/modes verified; 402 tests passed, zero skips | `qualification/vendor-export-final.log` |
| Workflow policy contracts | 99 passed, zero skips | `qualification/workflow-policy.log` |
| Native compiler differential | 1,124 passed, zero skips | `qualification/native-parity.log` |
| WASM-reference compiler differential | 1,015 passed, zero skips | `qualification/wasm-parity.log` |
| Composed focused error/DATA/core suite | 392 passed, zero skips | `qualification/focused-composed.log` |
| DATA core | 5 passed, zero skips; 24 ASan/UBSan executions | `data-evidence/core-composed.log` |
| Portable fixed-anchor execution | 126 passed, zero skips | `runtime-evidence/portable.log` |
| Final complete compiler suite | 779 passed, 35 explicit local platform/tool skips, one preserved host failure | `qualification/compiler-final.log` |
| Repository corpus | 97 programs, 340 emissions, 48 reviewed refusals, 156 reference executions, 170 compiled executions, 154 exact comparisons, zero unexpected failures | `qualification/corpus.log` |

Counts overlap and must not be added as independent cases. The native/WASM
differential suites execute generated host C against the respective interpreter
reference; these local runs do not claim a fresh generated-WASM artifact build.
The 38 unavailable native pin references remain explicit in the corpus report.

The compiler failure is the existing full-strength debugger LeakSanitizer test:
the execution host reports `LeakSanitizer does not work under ptrace` before
debugger startup. Its source, sanitizer flags and required hosted gate are
unchanged. The full compiler run before the supplemental portable registration
is retained separately (653 passes, the same 35 skips and the same one failure).
Address/undefined-sanitizer diagnostics for the new cases disable leak detection
explicitly and pair with independent one-versus-25 live-allocation counts; they
are not labelled full LeakSanitizer qualification.

The new portable suite executes all 23 runtime and 40 DATA programs in both
numeric profiles, validates the host executable's architecture and is explicitly
selected in both Windows x64/ARM64 compiler jobs. Native ARM signed-zero anchors
use the reference target identity, not the x64 Node host running CPU emulation.
All 34 target boundaries are checked: 21 C99 emissions and 13 unchanged compact
refusals for the original trapping programs.

## Independent review and preserved residuals

`intake-review/independent-code-review.md` records a separate review of the
composed implementation. All nine original sources are preserved. Its 19
additional programs ran in 38 reference, 36 candidate and 36 unchanged-baseline
executions; the one FOR-array source remains refused in both generated profiles.
No previously matching observation became mismatched. Nine accepted sources
agree completely; nine retain older first-error discrepancies while their
subsequent DATA reads now agree.

The DATA lane's additional audit records 31 programs: 25 exact four-route
matches, four preserved older mismatches and two explicit refusals. These audit
matrices are not represented as all-passing qualification suites.

Residual boundaries include string-valued DIM bounds/query axes and present
array subscripts, changed-shape re-DIM, empty/invalid numeric DATA, unknown-array
SWAP/query/reduction/whole-array operands, and a continued undefined-array write
whose ERL remains 20 instead of 70. The previously observed unstable string
state after initializer overflow is retained without turning garbage bytes into
a fixed anchor. PLAN Priority 14 documents these follow-ups. This candidate
does not claim complete array-error parity.

## Reproduction and identities

Check out the implementation head above, provision the pinned native and WASM
references, then run:

```sh
npm test
node --test .github/tests/*.test.mjs
npm run test:compiler
npm run test:compiler:parity
npm run test:compiler:wasm-parity
npm run audit:corpus
node .github/scripts/check-vendor-export.mjs
```

The focused files are `tests/compiler-error-identity-core.test.mjs`,
`tests/compiler-data-error-core.test.mjs`,
`tests/compiler-error-identity-portable.test.mjs`, and the existing DATA/ON ERROR
native/WASM suites. The complete compiler command includes both new core files
and the portable suite. The source command and consumer export need no runtime.

`oracle-verification.json` verifies the reused native binary and WASM module/
binary against their receipts, all ten WASM local input hashes, and the common
pinned upstream commit. A CRLF-only build-input normalization is recorded
explicitly where applicable. No interpreter input was changed.

Raw experiment scripts preserve their actual historical relative worktree
paths; the registered tests above are the portable reproduction entry points.
Baseline failures, failed intermediate experiments, original sources and all
later outputs remain present. Historical local commit IDs in logs have not been
relabelled as published revisions. Authenticated Git Data API publication
produced different commit IDs while preserving exact trees and mapped ordered
parents. `publication-map.json` records those mappings and verified tree hashes;
`candidate-local-identity.json` records local equivalent `2a561616` and compiler
source fingerprints. Later documentation/test registration did not change the
reviewed compiler source blobs.

## Hosted integration gate

PR #66 is ready for review with `ci:compiler` and `hold`. All 26 selected jobs
must qualify the current head and actual main base. The final ready transition
scheduled CI run `46988856003`, CPU run `46988855923`, SDL run `46988855875` and
Windows WASM run `46988855909`. Initial status was 17 created selected jobs
queued and nine dependent jobs awaiting creation. A skipped pre-expansion
placeholder is not a successful selected job. Follow the newest saved hosted
receipt for subsequent status; do not infer fresh qualification from #65.

This evidence branch does not alter the implementation candidate. Its complete
hosted sanitizer, Windows, macOS, ARM CPU and SDL gates remain required before
integration. Source checkpoint branches and all earlier failure receipts should
remain reachable.

### Final saved hosted snapshot

At 2026-12-02 22:55:40 UTC, the unchanged candidate had 1 successful selected job, 1 running, 15 queued and 9 awaiting creation; there were no failed selected jobs. The successful Full SDL linux-arm64 job checks out the exact synthetic merge. See `hosted-final/README.md`, `hosted-final/summary.json` and the saved checkout verifier. Qualification is incomplete; the PR remains held and unmerged.
