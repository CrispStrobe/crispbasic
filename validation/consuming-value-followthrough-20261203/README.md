# Consuming-value and browser-catalog follow-through

## Snapshot status

This evidence records the December 3, 2026 continuation of CrispBASIC
[PR #74](https://github.com/CrispStrobe/crispbasic/pull/74). It preserves the
original hosted failure, separately reviewed repairs, independent regression
anchors, local execution results and remaining defects. **Final composed-head
qualification is pending in this snapshot.** Append later qualification
receipts with their actual source identities; do not relabel these component
runs as fresh executions of a later documentation or integration tree. The
final candidate saved during this continuation is
`06916c43c14a6f7cad9b49851004e494b53ff34f`, tree
`fca09783f101906497b8fcba89bd6a2c485b688c`.

The intake baseline is `589d3ceac6b5caa6605291a89ba2f05aac608029`, tree
`774c33cde4cd2d0d7e9cb741b6e75226e1ee0245`. Its ancestry already preserves
#68–#73, including the compact EM44 pilot. At intake, actual `main` was
`929b813348cb180917da95a5babfbf533310119c`. The full branch/PR inventory and
ancestry checks are retained in [intake/pr-intake.json](intake/pr-intake.json).

### Published and locally executed identities

The connected GitHub publication path creates different commit metadata from
the local commits. Each mapped pair below has an independently compared,
identical Git tree; these are not claims of identical commit objects.
Full IDs, parents and tree hashes are in
[source-identities.json](source-identities.json).

| Component | Locally executed commit | Published equivalent | Identical tree |
| --- | --- | --- | --- |
| Browser catalog correction | `29a40e7d6278761fd3655ab4bc12645d41aceab1` | [`dafe55fdd5220496d2fbc58bb77e1754ef3faf00`](https://github.com/CrispStrobe/crispbasic/commit/dafe55fdd5220496d2fbc58bb77e1754ef3faf00) | `e9d82b4f572370269140c9f2f5133f5c6e051fa4` |
| Runtime/consumer correction | `eb821300a02fff8135645b8f44ff349bfa05e030` | [`d07131ab157fa03d221e24bdea86a991031c76ce`](https://github.com/CrispStrobe/crispbasic/commit/d07131ab157fa03d221e24bdea86a991031c76ce) | `3ef5328ca3d56efb2dbd31352433b8973ace9bec` |
| Independent regressions | `a55d1427d0aafdf634ba362384882db34b625a23` | [`c84bc4bf8ff2f9f3ac8795300582eee447c94aca`](https://github.com/CrispStrobe/crispbasic/commit/c84bc4bf8ff2f9f3ac8795300582eee447c94aca) | `8f63cc5521aabebea8a3b27b3f4203c35e0891ca` |
| Integrated implementation and registration | `9f45886a7e4936f8405b2e40240d84837d9175d8` | [`483704f0ac3cfd107134344ca642bf0d91672c33`](https://github.com/CrispStrobe/crispbasic/commit/483704f0ac3cfd107134344ca642bf0d91672c33) | `18bf432945856f5dc45ed819878f610e5f1e4cbd` |
| Final documentation candidate | `03bbb0d3f63309f80b4ce7cbdad0b3129e23e781` | [`06916c43c14a6f7cad9b49851004e494b53ff34f`](https://github.com/CrispStrobe/crispbasic/commit/06916c43c14a6f7cad9b49851004e494b53ff34f) | `fca09783f101906497b8fcba89bd6a2c485b688c` |

The published implementation commit preserves the browser, runtime and test
histories as its ordered parents. It also registers the new cases in compiler,
native/WASM-reference and portable Windows suites. Four original sources are
selected unchanged for both actual compiled-WASM target routes. The final
candidate follows it with six Markdown-only documentation changes; production,
tests and workflows are unchanged. The independent final review verifies all
64 actual-WASM source-input hashes against this final candidate, plus all 38
artifact/source/generated-C identities. Its records and fresh hosted job map
are in [intake/final-integration-review.json](intake/final-integration-review.json).

## Original hosted failure and browser repair

The original current-head/current-main gate contained **27 required jobs**:
17 successful, one failed and nine dependent jobs missing/skipped. The failed
WASM job was
[`144166515126`](https://github.com/CrispStrobe/crispbasic/actions/runs/47081544546/job/144166515126)
in run
[`47081544546`](https://github.com/CrispStrobe/crispbasic/actions/runs/47081544546).
Its initial pinned checkout identifies merge
`bba6aaed3bf4c90d1b3ec4cee98be1d9571378f9`, with actual base `929b8133`
and candidate `589d3ce`. The repository checkout validator accepted that
identity. The original decoded log is preserved byte-for-byte, compressed,
in [intake/wasm-job-144166515126.log.gz](intake/wasm-job-144166515126.log.gz).

The actual failure was the browser compiler-catalog assertion expecting 34
canonical targets after EM44 had increased the catalog to 35. The thrown
assertion reports `35 !== 34`. The later missing browser receipt was a
consequence of that failed step. The preceding 1,288 WASM-reference parity
tests and earlier 18 worker/12 offline tests passed; those results do not
complete the failed gate.

The repair shares an independent expected-ID inventory between source and
real-browser catalog checks, preserving detection of missing, extra or
duplicated routes and explicit compact refusals. The six local browser-catalog
checks passed. The first hosted snapshot after publishing `dafe55f` records
zero required successes, 18 queued jobs and nine dependent jobs not yet created,
with merge `b44609ab0e8a29104737fb3acb2d585715293c9d`; see
[intake/catalog-fix-hosted-initial.json](intake/catalog-fix-hosted-initial.json).
That snapshot is historical scheduling evidence, not a final live status.

## Ownership correction and original counterexamples

The runtime correction releases a unary consumer's rejected string before the
existing type error. Potentially owning arguments to single-argument builtins
and assignment results use the existing pending-cleanup chain. Compound
assignment also protects its two operands while the binary operation may fail.
SQR keeps its existing consuming rejection and is deliberately excluded from
the new single-argument guard. Non-owning numeric inspectors and `cb_set` remain
unchanged, preserving ownership already managed by ordinary calls and RETURN
copyback.

The original four `.bas` files are retained unchanged in [originals](originals).
[originals/identities.json](originals/identities.json) binds their bytes to
preceding evidence commit `a57309d65ff7e30df46af04e85ffd8bb64811b7f`.
Only the loop repetition count is changed for the explicitly recorded
one-iteration companions; the original 25-iteration programs remain intact.

| Preserved original | Baseline allocations, one / 25 failures | Candidate allocations, one / 25 failures |
| --- | --- | --- |
| `ABS(STRING$(128,"x"))` | 2 / 26 | 1 / 1 |
| Nested unary string rejection | 2 / 26 | 1 / 1 |
| Owned FN string assigned to a numeric variable | 2 / 26 | 1 / 1 |
| `CHR$` string rejection | 2 / 26 | 1 / 1 |

These counts hold in both `native-bbcsdl` and `binary64`: 32 baseline/candidate
ASan/UBSan executions completed with unchanged stdout and an empty pending
chain. The one retained allocation is the current error report. Raw counts
are in [ownership/original-before-after.json](ownership/original-before-after.json).

The new pending records are fixed automatic C objects. They do not invoke an
allocator or another fallible operation between the completed assignment
expression and registration. The cleanup chain is removed after successful
consumption; catchable failures retain the existing LOCAL/RETURN boundaries.

## Independent regression and review snapshots

The new suite contains 36 fixed programs, including 28 repeated-allocation
probes. All **72 independent native/WASM reference runs** match the fixed
expected bytes. The candidate core suite passes **129 tests, zero skips**.
The original-only baseline control deliberately records **eight failed
allocation assertions** across four originals and two profiles, all showing
2-to-26 growth; its independent all-target boundary check passes. The failing
baseline log remains in [regressions/baseline-originals.log.gz](regressions/baseline-originals.log.gz).

The fixtures cover rejected builtin arguments; unary `+`, `-`, and `NOT`;
numeric variable, array-element, structure-member and TIME stores; compound
stores; shared aliases; SQR within outer guards; RETURN copyback; nested LOCAL
recovery/rethrow; successful consumption; and exact source/error coordinates.
The core test and fixtures are copied from the exact published test commit.
The historically executed `/tmp` runner differs only in relocated imports;
its original file and hash are preserved under [executed](executed).

The native/WASM oracle artifacts were reused only after checking their recorded
hashes against their build receipts. The interpreter upstream is
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`; the reused WASM reference was built
with pinned Emscripten 3.1.64. Those identities, build/source hashes and actual
reference results are in [regressions/reference-identities.json](regressions/reference-identities.json)
and [regressions/references.json](regressions/references.json).

A separate reviewer executed 14 additional programs: **28 interpreter runs
and 92 baseline/candidate ASan/UBSan executions**. All recorded stdout matches
its independent reference, pending chains are empty and candidate retained
allocations remain stable across one/25 repetitions. The review additionally
observes REPORT$-alias ownership, DATA unary evaluation, completed copybacks,
self-concatenation values and visible error coordinates. Its original 14
programs, both executed runners, raw logs, results and full identity summary
are retained under [independent-review](independent-review).

Existing expression-temporary and ordinary scalar-argument core suites passed
**252 tests, zero skips**. Four emission controls were compared across all
35 targets: **98 identical C outputs** after normalizing only the deliberate
three-line unary runtime change, plus **42 identical refusals**. Source maps
are identical. These tests cover proven-numeric trapping programs, ordinary
nontrapping string/numeric programs and the preexisting SQR rejection path.
The exact normalization and per-output hashes are in
[ownership/emission-controls.json](ownership/emission-controls.json).
These overlapping suites are separate observations and must not be added into
a distinct-program or target-execution total.

All local ASan/UBSan probes retain `ASAN_OPTIONS=detect_leaks=0`, with independent
allocation accounting, because of the recorded executor LeakSanitizer/ptrace
limitation. This does not qualify or replace the unchanged full-strength
hosted sanitizer gate.

## Actual local compiled-WASM artifacts and browser limit

Two distinct clean source snapshots were built and executed locally with
Emscripten **4.0.23** and Node **v24.22.3**. Their manifests, per-build metadata,
source/output hashes and result receipts remain separate:

| Source snapshot | Programs/modules | Direct/worker executions | Node WASI comparisons | Evidence |
| --- | ---: | ---: | ---: | --- |
| Browser fix `29a40e7` / published `dafe55f` | 30 | 120 | 12 | [browser-local](browser-local) |
| Integrated implementation `9f45886` / published `483704f` | 38 | 152 | 20 | [artifacts-integrated](artifacts-integrated) |

Both include 18 logical board profiles. That count represents the application
host contract and does not establish physical-board or MCU instruction
execution. Four original cleanup programs are included in both compiled-WASM
routes in the integrated snapshot. The exact top-level commands, working
directories and explicit environment options are recorded in
[executed/artifact-commands.json](executed/artifact-commands.json).

The initial catalog-fix Chromium attempt failed before executing a browser
fixture: `/usr/bin/chromium` is present, but its launcher cannot find
`/usr/lib/chromium/chromium`. The failed receipt explicitly records
`passed: false` and zero executions. Preserve the compressed raw browser log
and receipt; this is not browser qualification. The successful local Node
artifact executions with 4.0.23 do not qualify the separately required pinned
3.1.64 hosted build, browser engines, portable runners or final composed tree.

## Remaining defects preserved without changing the anchors

### Statement numeric consumer

Repeated caught `COLOUR STRING$(128,"x")` still retains **2 / 26 allocations**
on both baseline and candidate, in both numeric profiles. Native and WASM
references complete with `done\r\n`; all eight generated executions do too,
with empty pending chains and no ASan/UBSan diagnostic. The source and raw
results are under [residuals/colour](residuals/colour). This statement-level
numeric conversion is outside the repaired unary/builtin/assignment paths.
The current change does not establish leak-free behavior for every consumer.

### VAL overflow reference difference

The exploratory `VAL(STRING$(6000,"9"))` program completes without a caught
error in the native reference, while WASM reports error 20 / `Number too big`.
This older reference/profile difference remains preserved in
[residuals/val](residuals/val) and the original exploratory results. It was
excluded from the portable fixed-anchor suite; the successful reference set
was not manufactured by changing its expected bytes. No VAL semantic repair
is claimed here.

## First sealed local qualification snapshot

The completed broader checks below are bound to their actual checkouts in
[qualification-local/completed-snapshot.json](qualification-local/completed-snapshot.json).
Native parity, WASM-reference parity and corpus execution used clean
implementation checkout `9f45886` / published `483704f`. The source and workflow
checks used clean final documentation checkout `03bbb0d` / published `06916c4`.
Only six Markdown files differ between those trees.

| Check | Completed result |
| --- | --- |
| Native reference parity | 1,433 / 1,433, zero skips |
| WASM-reference parity | 1,324 / 1,324, zero skips; host C versus the WASM interpreter |
| Final source/package suite | 402 / 402, zero skips |
| Final workflow contracts | 107 / 107, zero skips |
| Repository corpus | 97 programs, 340 emissions, 48 expected refusals, 170 compiled executions, 154 exact comparisons, no unexpected failures |
| Final consumer export | 902 files verified against remote `06916c4`, exact tree `fca09783`; exported source suite 402 / 402 |
| Full compiler suite | 2,091 passed, 38 explicit skips and one unchanged LeakSanitizer/ptrace debugger failure; 2,130 tests total |

The full compiler run has now completed. Its only failure is the unchanged
LeakSanitizer/ptrace debugger test; it exited 1 and is not reported as a passing
suite. The raw completed log is retained separately in
[qualification-local/compiler-final.log.gz](qualification-local/compiler-final.log.gz),
with exact invocation, source, counts and hashes in
[qualification-local/compiler-final.json](qualification-local/compiler-final.json).
No sanitizer settings, assertion or budget was changed to mask that failure.
The original [partial progress record](qualification-local/compiler-progress-before-final.log.gz)
remains byte-identical and is verified to be an exact prefix of the completed
run. The first sealed evidence state remains available at
[`12f042ba`](https://github.com/CrispStrobe/crispbasic/tree/12f042ba0f8784cdd1153fb89268013b187bed9f/validation/consuming-value-followthrough-20261203).
The unchanged full-strength hosted gate is required for the final candidate.

The independent final hosted snapshot names candidate `06916c4`, actual main
`929b8133`, the current test merge, unchanged `hold`/qualification labels and
the required 27-job map. At that recorded instant, zero required jobs had
succeeded, 18 were queued and nine dependent jobs were not yet created.
There is no successful executed-checkout proof yet. All selected jobs and the
existing review/check policy remain required before integration.

The closing hosted observation at **11:55:09 UTC / 12:55:09 CET** is retained
separately in [hosted-final](hosted-final). It confirms the unchanged final
head `06916c4`, actual main `929b8133` and test merge
`1e41b452b80b876884bfa2871e79f726cde65558`: zero of 27 required jobs successful,
16 queued, two running and nine dependent jobs not yet created. No selected
job had failed, and no successful executed checkout proof existed yet. The
existing `hold`, selected labels and full integration policy remain in force.

## Replay and integrity

Use a checkout at baseline `589d3ce` and a runtime candidate checkout at
published `d07131a` (or its documented identical source within the integration).
The following portable replay runners accept explicit checkout paths and keep
their newly generated programs outside this evidence directory:

```sh
node replay/originals.mjs /path/to/baseline /path/to/candidate /tmp/ownership-replay
node replay/emission-controls.mjs /path/to/baseline /path/to/candidate /tmp/emission-replay.json
node replay/references.mjs /path/to/candidate /path/to/reference/.build /tmp/reference-replay.json
```

`originals.mjs` verifies the four corrected originals and the unchanged COLOUR
boundary, recording source/compiler/binary hashes and raw counts. It requires
a working GCC-compatible ASan/UBSan compiler. `references.mjs` executes the 36
immutable fixtures and records the artifacts actually supplied; compare those
hashes with the preserved oracle identity receipt before calling them the
same reference. The portable runners are reviewed adaptations of the exact
historically executed scripts, whose original absolute paths remain under
`executed/`. They do not overwrite the original result files.

In a candidate checkout containing the test registration, run:

```sh
node --test tests/compiler-consuming-value-core.test.mjs
node --test tests/compiler-expression-temporary-core.test.mjs tests/compiler-scalar-argument-core.test.mjs
EMCC=/path/to/emcc node scripts/verify-compiled-wasm.mjs --error-trapping
```

The integration's regular native/WASM-reference and portable suites carry
the same fixtures. Rebuilding with a different compiler/reference records a
new execution identity; it does not change the immutable historical records.

Large raw logs and receipts use deterministic gzip compression. Build receipt
archives contain only JSON metadata, without generated C or executables.
[preserved-inputs.json](preserved-inputs.json) records original file hashes
before compression; `SHA256SUMS` verifies every delivered evidence file.
After deliberately appending a final qualification snapshot, run
`python3 refresh-manifest.py` and verify `sha256sum -c SHA256SUMS` from this
directory. Final current-head/current-main hosted qualification, release and
downstream supplier adoption remain separate, uncompleted states here.
