# Independent expression-ownership review

## Result

No new ownership, double-release or pending-chain lifetime defect was found in the reviewed binary-expression and multiargument-builtin repair. The frozen reviewed local checkpoint is `561481178dc394845c97de39e22a84e43b2157c9`, compared with baseline `922e49eda9bb80baedc3c45d9f947145b1ef601d`. `source-identities.json` binds the reviewed compiler files to the root working candidate by SHA-256; local checkpoint IDs must be mapped to the published source checkpoint in the final publication record.

The eight independently designed in-scope programs executed in both numeric profiles at one and 25 repetitions: **32 O2 ASan/UBSan executions**, all successful, with exact output/status matching the native/WASM BBCSDL references, **1/1 live allocation counts**, and an empty pending chain after completion. The one live allocation is the retained final error report. The probes cover replacing a global string while an earlier operand retains it, aliased comparison after rebinding, INSTR values surviving a later LOCAL handler, REPORT$ alias ownership during a rethrow, an already-completed numeric subexpression, three nested LOCAL recoveries, consumed concatenation aliases before another failure, and SQR's internally released rejected string beneath an outer guard.

## Source review

- Binary helpers reject owned string/type/length failures before consuming a string input. Numeric-only branches may release numeric values earlier, but those values own no string allocation.
- The guarded multiargument builtin set is LEFT$, RIGHT$, MID$, STRING$ and INSTR. Their catchable failures precede the common input releases. SQR's special early rejection release belongs to a singleargument helper and never registers the same rejected argument in this new builtin guard.
- Pending cleanup occurs before longjmp, while the registered automatic values are still alive. A nested LOCAL handler saves the caller's pending-chain checkpoint, preserving its operands until return or rethrow. Successful consumers unlink the guard without releasing already-consumed inputs.
- The numeric refinement skips binary guards only when both inferred result masks are exactly NUMBER_RESULT. Recursive/no-result mask 0 and mixed mask 3 remain guarded. The inference includes return expressions in error handlers and does not rely on an FN name's suffix.
- `numeric-stack-control.json` verifies unchanged generated C, after normalizing only the intentional caught-error mapping, and unchanged source maps for a compound numeric/FN program on native, wasm32-wasi and arduino-uno. No new expression guard is emitted. This establishes emission identity, not new Wasm or physical-board execution.

## Preserved remaining defects

Three extra probes were executed on both baseline and candidate, in both numeric profiles, at one and 25 repetitions: **24 additional sanitized executions**. All completed without ASan/UBSan memory-safety diagnostics and with an empty pending chain, but their independent counts preserve these older leaks:

| Original source operation | Baseline allocations, one/25 | Candidate allocations, one/25 | Interpretation |
| --- | --- | --- | --- |
| `LEN(STRING$(8,"a")+STR$(-STRING$(8,"b")))` | 3 / 51 | 2 / 26 | The repair releases the earlier outer operand; the unary consumer still retains its own rejected string. |
| `CHR$(STRING$(8,"b"))` | 2 / 26 | 2 / 26 | Singleargument conversion remains outside the new builtin staging. The candidate corrects error 255 / number required to reference error 6 / Type mismatch. |
| Numeric assignment from `FNtext$` returning `STRING$(8,"b")` | 2 / 26 | 2 / 26 | Assignment rejection still retains the returned string. |

These are not new failures introduced by the guard change, and they prevent any claim that all expression/consumer lifetime paths are leak-free. Exact original BASIC files and both baseline/candidate counts remain in the evidence.

## Evidence and reproduction

`results.json` contains all 11 programs, 22 interpreter reference results and 56 completed sanitized runs. `programs/*.bas` preserves every original program; generated C, build/stdout/stderr logs for the first five completed cases are below `programs/`, and resumed cases are in the task-specific `/tmp/crispbasic-expression-review-5c4d9f5f7de0` directory named in each run record. Do not copy compiled binaries as source evidence.

The runner is `probes.mjs`. It imports compiler snapshots from `baseline/` and `candidate/` and uses the root checkout's fingerprinted interpreter references. A normal invocation replays all cases; `REVIEW_RESUME=1` preserves completed records and continues unfinished cases. `probes-resume-executed.mjs` is the exact resumed runner used for the saved result.

The first attempt was interrupted by `ENOSPC` while writing a generated C file in the sixth case. The raw truncated trace and the five completed case records remain in `run-interrupted-enospc.log` and `results-before-enospc.json`. Only unfinished cases were retried, with generated files moved to task-specific `/tmp`; sources, compiler options and assertions were unchanged. Root's independent full-suite failures during this period need their own classification.

ASan/UBSan ran with `ASAN_OPTIONS=detect_leaks=0` because this executor has the already-recorded LeakSanitizer/ptrace limitation. Independent allocation counters measure retained allocations; these diagnostics do not replace the required unmodified full-strength hosted sanitizer gate or complete current-head/current-base qualification.
