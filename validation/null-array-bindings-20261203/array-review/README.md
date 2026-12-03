# Independent present-null array review — 2026-12-03

Initial candidate: `787ba38f0c585363ad9d73c3cda981bddf02f396`.
Parent: `66702a9752eaadaca0d5d6897bb91c6982ac85bc`.
Corrected generator reviewed from root's uncommitted worktree using the exact input hashes in `corrected-marker-results.json`:

- `src/compiler/index.mjs`: `f773998895099d4d4453366730c50e8b12c8b63e43a0f9f81a0cd5cb44cdd9ec`
- `src/compiler/runtime.mjs`: `4ff10390417c303bf96e780ec899e800fd317ea6bc9d43f2747794469fe4ce44`

## Result

The SWAP correction is consistent with the independent reference observations. Its declared-type comparison preserves mismatch errors even when the descriptor has a negative null marker. It exchanges existing descriptors without retaining, dropping or rebuilding their allocations. Unknown-name checks still precede the swap, and existing LOCAL/PRIVATE/formal/compact boundaries remain.

The initial left-dot correction was too broad: it selected `Syntax error` and the right operand's closing record for both a present-null binding (`kind == -2`) and a bare LOCAL marker (`kind == -1`). Root corrected this after review to select the new behavior only for `-2`. The corrected helper preserves the baseline `-1` error/cursor. **No remaining blocker was found in the corrected delta within this review's scope.** Full repository and hosted qualification remain separate requirements.

## Independent probes

`array-binding-results.json` records 18 independent source programs:

- Sixteen pass all four routes: native reference, WASM reference, native-bbcsdl generated C and binary64 generated C.
- Two `%%` programs pass both references and native-bbcsdl generated C. The binary64 compiler explicitly refuses them with its existing `target-precision` diagnostic. These are not binary64 execution passes. `int64-boundary-preserved.json` verifies the exact refusals against the unchanged parent as well.
- Thus this file contains 36 completed interpreter executions, 34 successful generated-C executions and two explicit compile refusals. The first script marks the two refusal cases as `MISMATCH` only because its generic four-route predicate expects an executable; the raw results remain unmodified and the exact boundary is classified here.

The independent programs cover both-null type mismatches, same-type null swaps, self swaps, strings and 64-bit integer storage boundaries, a global SWAP while an ordinary parameter retains an alias to the original array, destination values surviving a dot failure, unknown-name preservation following a dot error, failed-write/type-bound declaration existence, and continuation error ordering. Each generated executable used address/undefined-behavior sanitizers.

`swap-boundary-tests.log` records 59 selected existing test passes, without skips: array SWAP address/UB cases and the PRIVATE/formal/continued-SWAP refusal contracts. The 22 interpreter input/artifact identity checks are preserved in `oracle-input-check.json`.

## LOCAL marker finding and correction

`null-kinds-results.json` preserves four original programs across both references, parent compiler and initial candidate:

| Left dot binding | Native reference | WASM reference | Parent | Initial candidate | Corrected candidate |
| --- | --- | --- | --- | --- | --- |
| Bare LOCAL | SIGSEGV / host error | 6 / Type mismatch | 14 / Bad use of array | 16 / Syntax error | 14 / Bad use of array |
| LOCAL forwarded through ordinary formal | SIGSEGV / host error | 6 / Type mismatch | 14 / Bad use of array | 16 / Syntax error | 14 / Bad use of array |
| Empty PRIVATE | 16 / Syntax error | 16 / Syntax error | 14 / Bad use of array | 16 / Syntax error | 16 / Syntax error |
| RETURN-created null global | 16 / Syntax error | 16 / Syntax error | 14 / Bad use of array | 16 / Syntax error | 16 / Syntax error |

The two reference crashes are diagnostic evidence, never parity anchors or successful qualification. No attempt was made to repair or normalize reference behavior. The corrected compiler preserves its previous handling of these unqualified LOCAL cases.

`corrected-marker-results.json` adds a continued LOCAL source and records 20 successful before/after generated-C executions (five programs, two revisions, two numeric profiles), all under ASan/UBSan. The continued source produces `14:150:Bad use of array` on both parent and corrected compiler: BASIC record 150 is the left operand's closing record, while the right operand closes at 160. The PRIVATE and RETURN-created sources retain their reference-matching error 16.

The two additional safe sources for regression registration are `private-left-null-dot.bas` and `return-created-left-null-dot.bas`; their exact expected bytes are `16:Syntax error\r\n`.

## Execution limits and evidence

All address/UB runs use `ASAN_OPTIONS=detect_leaks=0`. They establish address/undefined-behavior behavior only; root owns the separate repeated-allocation checks and the hosted full-strength sanitizer gate. No production source, branch ref or PR metadata was modified by this review. Root's corrected source was imported read-only.

Scripts run from the detached `array-review` worktree:

```sh
node ../array-review-evidence/probe-array-bindings.mjs
node ../array-review-evidence/probe-null-kinds.mjs
node --test --test-name-pattern='SWAP|swap' tests/compiler-private-core.test.mjs tests/compiler-array-parameter-core.test.mjs tests/compiler-array-lookup-core.test.mjs
node ../array-review-evidence/review-marker-correction.mjs
```

The scripts import neighboring detached/root worktrees. Preserve `.md`, `.json`, `.mjs`, `.bas` and `.log` records; generated C/binaries are reproducible scratch outputs. The input hashes bind the correction review until root supplies its final committed identity.
