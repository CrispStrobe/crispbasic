# BASIC-line debugger continuation — 2026-12-02

## Final continuation state

Both changes are saved remotely and ready for their required hosted gates:

- PR #63 is now `5fa18dc08e538102ebafa10df3843505fd25343f`, which repairs
  the diagnosed native ARM error-profile mistake without changing the original
  fixtures, assertions or timeouts. The exact two-file repair and independent
  replay are in [review/repair5fa/README.md](review/repair5fa/README.md).
- PR #64 is now `6815a0ae957dc84b63a98ec187365305c2766445`, tree
  `0ab6e786c44249daae665c6c61de29dda53ea1fd`. Its merge parents preserve
  the debugger/documentation checkpoint `e3e550f` and repaired base `5fa18dc`.
  Relative to that base, its runtime change is still confined to the debugger.
  `repaired-base-invariance.json` verifies the ordinary/file-I/O runtime
  exports, compiler generators, package scripts and error-core test are
  identical to the repaired base.

The repair passed **11 error-core tests**, including the original sanitizer
fixture and six new storage/profile cases, **82 native/WASM error comparisons**,
and an independent **three-route** sanitizer replay on the exact published
commit. Preprocessed x64 C remains identical for both numeric profiles;
`repair/preprocessed-parity.json` records the comparison. These local
storage-branch checks do not claim actual ARM CPU execution.

The final combined debugger/CLI/error suites ran on exact `6815a0a`:
**127 passed, no skips, and one existing LeakSanitizer/ptrace host failure**.
The complete 128-test log and command/status receipt are preserved. An earlier
combined attempt lost its execution session before a completion summary; its
partial log remains separately identified and is not counted as a pass.

All 122 pre-existing branch names remain, and the original #63 head remains
in ancestry and on `work/compiler-followthrough-20261202`. At the final
branch snapshot, the only intentional advances from the initial 123-ref
snapshot (which already included the new debugger branch anchor) were #63
and the debugger branch; the repair and evidence branches bring the count to
125. Main remains `7039cfc`. `final-branch-preservation.json` retains the exact
identities and ancestor checks.

Both PRs are open, ready and labeled `ci:compiler`. At 19:11:15 CET, direct
current-head check queries showed only push baselines/queued checks and skipped
matrix placeholders; PR-run enumeration returned no matching runs. A repaired
native ARM hosted pass and the full current-head/current-main gate are still
required. The below broader results retain their actual earlier code identity
instead of being relabeled as runs on the later repaired candidate.

## Saved implementation and integration boundary

[PR #64](https://github.com/CrispStrobe/crispbasic/pull/64) adds BASIC-number
breakpoints to the native POSIX debugger. It starts from the existing combined
[PR #63](https://github.com/CrispStrobe/crispbasic/pull/63), preserving all earlier
component histories. The original component PRs #52 and #56–#62 remain held.
No release, consumer repin or main merge is established by this record.

| Checkpoint | Commit |
| --- | --- |
| Existing integration base | `a14829f56f073ea9e76ab1f2ed212e97365e050c` |
| Documented selector and compatibility | `6f01a61904823fadbdb3e2f8c5f66c0dbf39e3b0` |
| Native API, wire command and runtime selector | `f4d5eb47ce26f6ecd4b1205577dba0ab57c7efe5` |
| CLI and complete implementation under test | `6196591a359baf0f6bcb19517a852b800a8124af` |
| Documentation and preserved review finding | `e3e550f85bba1bc49763fa76ca6f64dfc993315c` |

The tested code tree is `1b9cf59abb66d8d4f0e563d36d4e76a755246f37`.
The documentation child has tree `513761fe50e07de5ac52b6215d6582591b1399ff`;
its only additional changes are the five Markdown files listed in
`qualification.json`. The original local implementation commits were
`518ff224d19c0f1ddffd32f220fa26479bc3a16f` and
`9243c96a58d7666ca95dfac3d35bb0e3aa5859e8`. Publication preserved their file
contents, and each remotely created tree was verified against its local tree.

## Resulting behavior

```js
session.setBreakpoints([3]); // Existing physical-line default and wire bytes.
session.setBreakpoints([200], {lineKind: 'basic'});
```

```sh
node bin/crispbasic.mjs debug numbered.bas --line-kind basic --break 200
```

Either selector replaces one set of at most 64 breakpoints. BASIC numbers use
the source loader's `1..65279` range; physical numbers retain the positive
signed-32 range. The new command is appended without renumbering termination,
and stopped events still report both coordinates. Statement hooks and stepping
granularity do not change. Listing markers use the compiler's source map.

An old executable continues to support physical commands from the new host,
and explicitly rejects the new BASIC command. Missing or non-executable source
locations do not silently select a nearby line. Windows, WASM and interpreter
debugging remain outside this native feature.

## Local qualification

| Gate | Result |
| --- | --- |
| Source tests | 402 passed, zero failures/skips |
| Workflow policy | 91 passed, zero failures/skips |
| Consumer export | 876 files verified; its 402 source tests passed |
| Native compiler parity | 1,019 passed, zero failures/skips |
| WASM compiler parity | 910 passed, zero failures/skips |
| Full compiler suite | 589 passed, 35 explicit platform/toolchain skips, one host LeakSanitizer failure |
| Repository corpus | 97 programs, 340 emissions, 170 compiled executions, 154 exact comparisons, zero unexpected failures |
| CLI debugger suite | 16 passed, zero failures/skips |
| Independent executable review | 17 passed; separate host/CLI review 24 passed |
| Separate address/UB diagnostic | 19 passed with leak detection disabled |
| Release source inventory | Passed; 898 entries, clean tree, lifecycle hooks disabled |

Counts overlap and must not be added. Native and WASM parity use every
package-listed test file; `run-gate.mjs` limits Node test-file concurrency to
two without altering fixtures, timeouts, outputs or compiler assertions.
An initial invocation tried putting that option in `NODE_OPTIONS`, which Node
rejected before running tests. That invocation is preserved separately in
`compiler-invalid-node-options.log`; the completed runs use direct Node flags.

The full compiler failure is the existing debugger sanitizer test: this host's
LeakSanitizer reports that it cannot operate under ptrace. The original
full-strength requirements remain enabled and the fixture now also exercises
BASIC coordinates. The separate diagnostic uses
`ASAN_OPTIONS=detect_leaks=0:abort_on_error=1` and
`UBSAN_OPTIONS=halt_on_error=1`. It does not establish leak qualification or
replace the required supported-host execution. All failures and skips remain
in the full raw logs.

`nondebug-invariance.json` verifies the ordinary and file-I/O runtime exports,
compiler generators and listed source/lock files are unchanged by the debugger
feature. The native oracle was rebuilt from the locked inputs. The reused WASM
archive passed its SHA-256, CRC, module/binary hash and all ten local-input
checks; `oracle-provenance.json` retains its actual earlier artifact identity.
Reusing that unchanged interpreter does not qualify newly generated WASM code.

## Independent review and open language finding

The exact harnesses, sources and results are in [review/README.md](review/README.md).
Review covers single-line FN entry, next/out, caught-error depth, multiple
statements on one BASIC line, actual physical line 65537, malformed/running
commands and compatibility with an old compiled executable.

A separate reduced continued-`DIV` program exposes a pre-existing compiler
error-line discrepancy: both pinned interpreters report `ERR=18, ERL=70`,
whereas both compiler profiles at the old and new revisions report `ERL=20`,
with debugging enabled or disabled. The debugger still stops at the handler's
BASIC line 80. The exact ten-route receipt and original provisional observation
remain preserved; this is recorded as a Priority 14 follow-up and is not
counted as a successful language-parity check.

## Hosted gate and newly observed base failure

At the earlier feature checkpoint, the source branch was ready and carried
`ci:compiler`. GitHub's run enumeration
returned no current-head PR runs, although direct check/job lookup exposed
push baselines and skipped matrix placeholders. The raw observations in
`github/` retain that limitation. None of those placeholders or local checks
satisfies the required complete current-head/current-main integration gate.

During final review, a real Native ARM64 failure appeared on original #63 head
`a14829f`: job `143652242968` in run `46934486801`. The run is a manual
`workflow_dispatch`, so even successful completion would not replace the
automatic PR qualification. It fails the existing `RESTORE ERROR` sanitizer
fixture at the fixed 1,000 ms budget. The job log and a local reproduction are
preserved under `review/hosted63/`.

The reproduction isolates a semantic-profile mistake: native ARM uses
binary64 numeric storage while retaining native fatal-error semantics, but
`cb_err_restore` selected behavior from the storage macro. This record keeps
the original failure and does not call it infrastructure instability or relax
its timeout. The final state above names the subsequently saved minimal repair
and its separate qualification; these original failure receipts remain intact.

## Reproduction

From a checkout of the tested implementation with the pinned native and WASM
references available:

```sh
npm test
node /path/to/evidence/run-gate.mjs test:compiler
node /path/to/evidence/run-gate.mjs test:compiler:parity
node /path/to/evidence/run-gate.mjs test:compiler:wasm-parity
node --test .github/tests/*.test.mjs
node .github/scripts/check-vendor-export.mjs
npm run audit:corpus
node scripts/verify-release.mjs --json --require-clean-git
```

The independent review's README gives its baseline/candidate comparison
commands. Preserve the actual source identities and distinguish the separate
address/UB diagnostic from the full-strength sanitizer gate.
