# Matrix-product destination correction: local proof

This evidence records [PR #53](https://github.com/CrispStrobe/crispbasic/pull/53)
at candidate `6c6b2921d5e7175fd5ea1d3d6cf42bb0fb9442fc`, tree
`ce9400d9578710b80895956d70e28199deff3509`, against base
`8353c95b4faad6765332f9aaf2a93e8ca8860235`. It does not change the candidate.
The full hosted 26-job qualification against the current main base remains a
separate merge requirement. Consumer and external-corpus pin advances remain
subject to that qualification.

## Initial hosted infrastructure failures

SDL ARMv7 job `143250841027` failed before building source: `apt-get update`
received a `noble-security` armhf package index of 530284 bytes where the
Ubuntu mirror metadata expected 531980 bytes, and exited 100. The original
[job log](logs/hosted-armv7-sdl-attempt1.log) and
[non-passing observation](hosted-observations.json) are retained. The mirror
reported a possible sync in progress. No source or workflow change was made.
A targeted retry was still pending when this observation was archived; this
attempt does not qualify as a passed gate.

Native ARM64 job `143250840427` in the CI workflow subsequently hit the same
package-index failure: 1345296 received bytes versus 1345984 expected bytes,
also exiting 100 before source build. Its [original log](logs/hosted-native-arm64-attempt1.log)
and the [combined failure inventory](hosted/infra-failures.json) preserve the
non-passing result. Only these diagnosed infrastructure failures are eligible
for targeted retry once their parent workflows finish.

Full hosted snapshots are preserved under [hosted/polls](hosted/polls) as
compressed JSON with separate uncompressed/compressed SHA256 records. Each
contains raw PR/head/base/labels, changed files, all workflow runs, every
eligible attempt's jobs and steps, check runs, statuses, reviews and the
synthetic merge commit. The `policyInput` member can be passed directly to
`evaluateEvidence` from the unchanged trusted base's
`.github/scripts/auto-merge.mjs`. [latest-gate.json](hosted/latest-gate.json)
records that evaluator's current reasons and the 26 required job identities;
it is an observed qualification state, not permission to merge.

## Observed contract and narrow change

Both qualified native and WASM interpreters accept an independently written
vector dot product whose one-element result is stored in a two-dimensional
array:

```basic
DIM left%(2),right%(2),out%(0,0)
left%()=2:right%()=3
out%()=left%().right%()
PRINT ;out%(0,0)
END
```

The exact output is `18\r\n`. The base compiler rejects the assignment with a
matrix type error. Further original probes establish that the destination
needs the correct total element count, while its rank, bounds and numeric
element type may differ. The complete dot sum is converted at the final
store: two `2.5*2.5` terms stored as an integer produce `12`, while two
`.75*.75` terms produce `1`. Byte stores retain their existing signed32 check
and low-byte conversion. Native int64 accumulation and cancellation remain
exact in the tested cases.

The runtime correction changes only destination validation. It checks the
result element count without overflowing `size_t`, then uses the existing
checked `cb_set` conversion. Source operand types must still match; operands
must have rank one or two and compatible inner dimensions. Strings, incorrect
destination counts and compact-profile dot products retain their boundaries.
Arithmetic, parsing and staging are unchanged.

Raw black-box observations, including the independent source strings, are in
[probes](probes). No third-party corpus source or interpreter implementation
was used in these public examples.

## Validation results

| Check | Result | Evidence |
| --- | --- | --- |
| Initial pre-fix selected regressions | 19 valid cases fail after their reference anchors pass | [Initial log](logs/before-fix-verified-anchors.log) |
| Clean committed reproduction at `af03762a` | 49 selected tests: 26 pass, 23 expected failures | [Committed reproduction](logs/reproducer-af03762.log) |
| Focused native/WASM/core run | 129 pass, 0 fail, 0 skip | [UBSan and parity log](logs/focused-ubsan.log) |
| Supplemental ASan bounds run | 11 pass, 0 fail, 0 skip; local leak detection disabled | [ASan bounds log](logs/core-asan-without-lsan.log) |
| `npm test` | 381 pass, 0 fail, 0 skip | [Source suite](logs/source-suite.log) |
| `npm run test:compiler` | 441 pass, 0 fail, 35 environment/platform skips | [Compiler suite](logs/compiler-suite.log) |
| Full native compiler parity | 893 pass, 0 fail, 0 skip | [Native parity](logs/compiler-native-parity.log) |
| Full WASM compiler parity | 798 pass, 0 fail, 0 skip | [WASM parity](logs/compiler-wasm-parity.log) |
| Repository corpus audit | 97 prepared, 340 emitted, 48 expected refusals, 170 compiled executions, 154 exact comparisons, 0 failures | [Audit log](logs/corpus-audit.log), [full compressed report](repository-corpus-audit.json.gz) |
| Target boundaries | 21 C99 emission routes and 13 source-mapped compact refusals | Focused/core tests above |

The committed reproduction's compiler source tree is exactly the base tree
`1ce35bbfada300573b363f3f5099461f73b8a7d5`. Its 23 expected failures consist of
19 rejected valid executions plus four overflow controls that receive an
incorrect type-mismatch diagnostic. This distinguishes final checked numeric
conversion from merely accepting a different destination type.

The 35 local compiler skips include missing cross toolchains/CPU oracles and
the Windows-only platform boundary. Their complete names and reasons are
preserved in [local-validation.json](local-validation.json). The corpus audit
also explicitly records 38 unavailable native pin references; these are not
counted as successful exact comparisons.

The initial optional ASan run failed four core tests because this container's
LeakSanitizer cannot operate under its tracing environment. Existing LOCAL
tests and the new matrix tests hit the same fatal runtime limitation; the
118 actual native/WASM parity cases passed. [That failed attempt is retained](logs/after-fix.log).
The separate successful ASan run uses `ASAN_OPTIONS=detect_leaks=0` and makes
no leak-detection claim. UBSan and the existing independent allocation-count
checks remain active. Hosted sanitizer settings are unchanged.

## Identities and independent review

The local toolchain was Node `v24.22.3` and GCC `14.2.0` on Linux x64. Both
reference engines came from authenticated runtime artifact `15572164013` of
[qualification run 46816138206](https://github.com/CrispStrobe/bbcbasic/actions/runs/46816138206),
using the unchanged BBCSDL commit `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`.

| Reference asset | SHA256 |
| --- | --- |
| Native executable | `11f95e1e52b8067ba3596ddfa2b576aff89d9879d7b4aea7d7dffca27f3ca38e` |
| WASM JavaScript module | `66bc29cf09a830d0b2731243d3345c4ee10a4030a6c0167ae0581b27cace5f92` |
| WASM binary | `0a6a56cde38da0287d677aaa2f0beddc7c6cd938a5a56b34683b88f6e7e81031` |

The actual asset hashes were checked against their native/WASM build receipts.
Every WASM local-source input digest also matches the frozen candidate.
[The machine-readable receipt](local-validation.json) records asset sizes,
build receipt hashes, source hashes for both compiler versions, every changed
candidate file, command summaries and hashes for the archived evidence.

A separate root agent reviewed base `8353c95b` through runtime checkpoint
`2e2479b6` and found no blocker. The review checked positive allocated extents
before `SIZE_MAX/cb`, overflow before indexing, preserved operand/staging
guards, final checked conversion, profile-specific int64 coverage, the 34
target boundaries and the original provenance of the regression examples.

The private original that exposed the defect was subsequently rebuilt against
the frozen candidate and compared with both references in two trials per
profile. Its source, generated C, binaries and execution bytes remain in
[private immutable evidence at `856927a1`](https://github.com/CrispStrobe/bbcbasic/blob/856927a1f61a49c574e1665358ef6c043b0e334d/qualification/results/compiler-math-anchors-20261202/vector-candidate-6c6b292/README.md).
Only that evidence link is included here.

## Replay

Use separate clean worktrees for the committed reproduction `af03762a` and
fixed candidate `6c6b2921`. Install the unchanged dependencies and stage the
authenticated reference executable at `.build/crispbasic-native` and the
matching module/binary at `.build/wasm/`. The command fields in
[local-validation.json](local-validation.json) reproduce each selected test
run; the reproduction is expected to exit 1 and the fixed baseline/parity
runs are expected to exit 0. Decompress `repository-corpus-audit.json.gz` and
verify its recorded uncompressed SHA256 before examining the full audit.
