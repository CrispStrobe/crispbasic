# External main integration status

Read-only verification completed at 2026-11-30T08:52:25.189603+00:00. The external integration contains the qualified compiler change and three additional file changes. No source code, GitHub state or finalized workflow-family evidence was changed by this task; no tests or builds were rerun.

## Distinct revision identities

| Role | Commit | Tree |
| --- | --- | --- |
| Qualified implementation head | `6fe615c0269d7f1c3ed19d56efa94bbcadbf678f` | `4799ccae90adb664b348df63a1429c262b3ae999` |
| Actual checkout of the saved PR workflows | `0b4d2d67794135da4ecf978263c5157b18474416` | `4799ccae90adb664b348df63a1429c262b3ae999` |
| Observed integrated main | `8ce972a63b125c175e66ca22aa83a2cbced7300a` | `2fb856f0271002c5bc3434c339339925a9714df4` |

The qualified head and tested PR checkout have identical trees. Integrated main has a different tree. Its parents are `5a0019894b58a4c3b9b9195e767033fd116c77b1` and the qualified head `6fe615c0269d7f1c3ed19d56efa94bbcadbf678f`.

An independent [GitHub PR #18 API response](https://api.github.com/repos/CrispStrobe/crispbasic/pulls/18) reports the PR closed and merged at **2026-11-30T08:34:37Z**, with merged-by account **CrispStrobe** and merge commit `8ce972a63b125c175e66ca22aa83a2cbced7300a`. The reported PR base is `feat/compiler-array-initializers-20261130`. An independently fetched [main reference](https://api.github.com/repos/CrispStrobe/crispbasic/git/ref/heads/main) points to the same commit. The exact API responses are saved next to this report. This records observed integration; this monitoring task performed no merge.

## Complete content comparison

Both trees contain **550 tracked entries**. **547 are identical**, exactly **three are modified**, and there are no added or removed paths. All modes and Git blob identities were compared. `integration-status.json` lists all 547 unchanged entries and provides byte counts and SHA-256 values for the critical groups below.

| Critical group | Files | Verification |
| --- | ---: | --- |
| sharedParserGeneratorsAndGeneratedRuntime | 9 | Identical blobs and recorded SHA-256 |
| newArrayQueryTests | 4 | Identical blobs and recorded SHA-256 |
| compilerFixtures | 11 | Identical blobs and recorded SHA-256 |
| workflows | 5 | Identical blobs and recorded SHA-256 |
| nativeWasmAndSdlRuntimeInputs | 24 | Identical blobs and recorded SHA-256 |
| platformRuntimeSources | 44 | Identical blobs and recorded SHA-256 |
| scripts | 23 | Identical blobs and recorded SHA-256 |
| packageAndDependencyPins | 4 | Identical blobs and recorded SHA-256 |
| otherCompilerAdapters | 6 | Identical blobs and recorded SHA-256 |

In particular, `src/compiler/index.mjs` (shared parser and C99 generator), `src/compiler/runtime.mjs` and `src/compiler/compact.mjs` are byte-identical. All four newly introduced array-query test files, all eleven compiler fixtures (including the eight public MCU programs), and all five workflow files are unchanged.

## The three differences

1. **`src/compiler-targets.mjs`: native Darwin linker flag.** Inside the `native` target branch, Darwin now selects `-Wl,-dead_strip`; other platforms retain `-Wl,--gc-sections`. The compiler options, libraries, output naming and every other target branch are unchanged. This is the only production-file difference.

2. **`tests/compiler-decimal.test.mjs`: expected-value oracle.** The test now constructs the signed exact hexadecimal floating-point value and parses it with `strtod`. Previously it converted the 56-bit mantissa to `long double`, scaled with `ldexpl`, then cast to `double`. The change's stated reason is avoiding intermediate rounding where Darwin ARM64 `long double` has binary64 precision. The production packing/decimal implementation, test vectors and assertions are unchanged. This changes a test calculation on every platform, even though its motivation is Darwin compatibility.

3. **`tests/compiler-statement-conversions.test.mjs`: frozen test clock.** Darwin uses `cb_test_gettimeofday` through `-Dgettimeofday=cb_test_gettimeofday`. Other platforms retain `__wrap_gettimeofday` with GNU `--wrap`. Both return the same fixed clock values, and the program inputs and conversion assertions are unchanged. No production clock behavior is changed.

The complete diff is saved as `integration-qualified-to-main.diff` with SHA-256 `72f1c9e2a1f037edeb2731ce9727e1626863ca5254b394acd426d0486c611fc2`.

## What the existing receipts establish

The saved runs remain valid evidence for qualified head `6fe615c0269d7f1c3ed19d56efa94bbcadbf678f` and tested PR checkout `0b4d2d67794135da4ecf978263c5157b18474416`. They directly establish the reported outputs, counts and artifacts at those revisions. The unchanged compiler, runtime, fixtures and test inputs support carrying the array semantics and relevant existing firmware/CPU/WASM/SDL findings forward as **unchanged-input evidence**. Inspection also establishes that non-Darwin native linking and all non-native build branches retain their previous command behavior.

The saved runs do **not** establish that the complete `8ce972a63b125c175e66ca22aa83a2cbced7300a` tree has passed a fresh matrix. The new native Darwin linker branch, revised decimal oracle and new Darwin clock-substitution path need their own execution before being described as qualified at that revision. In particular, the existing **15 macOS portable CLI tests exercise the WASM CLI**; they do not test native Darwin C linking or these altered compiler-test mechanisms.

Evidence descriptions should retain the original tested commits and describe this integration comparison separately. The previous identical-tree proof applies to `6fe615c` and `0b4d2d6`; it must not be extended to `8ce972a`.
