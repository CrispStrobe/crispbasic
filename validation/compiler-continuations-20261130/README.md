# Paired continuation qualification

Implementation: [`4fce04bf55990ac15da949f78adba841b0375fc4`](https://github.com/CrispStrobe/crispbasic/commit/4fce04bf55990ac15da949f78adba841b0375fc4),
tree `e11ea5c4b6b8d9c2b15564aa3b937e4ab602f32d`.
The [compiler draft PR #16](https://github.com/CrispStrobe/crispbasic/pull/16)
is stacked on the existing target-expansion PR #15. The
[private corpus draft PR #3](https://github.com/CrispStrobe/bbcbasic/pull/3)
is stacked on its existing qualification PR #2. The earlier work is preserved;
these receipts do not claim that either stack has been merged.

## Implemented scope

CrispBASIC's shared parser accepts conventional paired continuations in
assignments, PRINT and PROC calls, including expression operands, array indices
and call arguments. The outgoing backslash must be the final character of its
physical record; the next record begins with a matching backslash after optional
indentation. Both independent C99 and compact C89 generators consume this
syntax within their existing language profiles.

Tokens retain their original physical line, BASIC line and column. Runtime
positions account for continuation-aware expression lookahead: an undefined
variable or failing builtin can fail before a join, whereas a later arithmetic
operation may fail after lookahead has crossed it. Completed FN calls restore
the caller's position after the continued arguments.

The [compiler guide](../../COMPILER.md) defines the boundaries. Control records,
DATA/REM, trailing text or spaces, unpaired markers, split compound operators,
incomplete exponents, and a name separated from its opening parenthesis remain
explicit refusals. LET must start its target on the same physical record.
Independent probes demonstrated that joining these forms as plain text can
change execution, including false-IF scanning and token recognition.

The review also corrected two compact-emitter issues: folding a unary constant
must retain its operand's source cursor, and array dimension state and each
bound must be checked before a later subscript is evaluated. A later division
error can no longer mask an earlier bounds failure.

## Clean local verification

[local-qualification.json](local-qualification.json) binds the exact clean
implementation commit/tree, 216 input hashes, compiler/Node versions, oracle
hashes and complete logs. The native interpreter was built from the locked
BBCSDL sources. The WASM oracle was restored from the previously qualified
public workflow artifact and checked against its SHA-256.

| Suite | Observed result |
| --- | --- |
| Source/package | 230 passed; zero failures or skips |
| Compiler, CLI and host target tests | 164 passed; 34 explicit optional cross-tool skips |
| Native compiler differential | 349 passed; zero failures or skips |
| Binary64 compiler versus WASM reference | 307 passed; zero failures or skips |
| Repository corpus audit | 80 programs, 308 emissions, 144 interpreter executions, 154 compiled executions and 139 exact comparisons; zero unexpected failures |

The new focused tests comprise 34 comparisons/refusal checks per independent
reference backend and 14 core checks, including sanitized C99/C89 execution and
all-34-target emission. These tests are already included in the broad suites;
their counts must not be added again. The
[repository receipt](repository-corpus.json) separately identifies 12 expected
refusals and the existing native pin-reference exclusions.

## Required compact CPU execution

[Run 46359247834](https://github.com/CrispStrobe/crispbasic/actions/runs/46359247834)
passed **75/75 tests with zero failures or skips**. The saved
[TAP output](compact-artifact/compact-proof/tests.tap),
[eight-target execution receipt](compact-artifact/compact-proof/compact.json), and
adjacent pinned toolchain/emulator manifests preserve the checks.

All thirteen compact targets actually compiled and executed: the eight
8080/Z80/6502/6303/8052 routes in the JSON receipt, plus MS-DOS, CP/M-68K,
Atari TOS, BK DX-DOS and UNIX V7 in the TAP cases. Their fixtures now include
paired continuations. The native C89 checks cover the error-position and early
array-bound regressions under undefined-behavior sanitization.

This remains CPU plus console/OS-adapter qualification. It does not establish
physical peripherals or BK vendor EIS-ROM execution.

## Original-source corpus replay

The clean private replay checks all 91 originals whose previous first refusal
was continuation syntax. Their sizes, SHA-256 values and Git blobs match the
saved corpus. Across four C99 profiles, 364 attempts produce eight emissions
for the same two originals and 356 explicit refusals. Four real builds execute
with byte-identical stdout, matching exit status and empty stderr against the
native/WASM references.

The gain in that group is **two complete programs per profile**, not 91. Most
other sources reveal further unsupported language forms after continuation is
handled. The private archive retains 22 generated artifacts and their complete
size/SHA-256 manifest; the 226,886-byte archive SHA-256 is
`24043f0e61d82c44ade8697ee91b4a4d684b4896f02d947ed50ced41da0afd33`.
Original corpus text, output and generated derivatives remain private.

## Full hosted corpus qualification

The [private five-job workflow](https://github.com/CrispStrobe/bbcbasic/actions/runs/46359282558)
passed at corpus head `dfa278c7d182ffd57850293409cf65f3230e7975`, pinned to the
exact compiler implementation above. The
[private evidence overview](https://github.com/CrispStrobe/bbcbasic/blob/ecb3074256884e854d81aebc49870755d529ca92/qualification/continuation-evidence-20261130/README.md)
preserves the complete audit and generated-artifact archives.

| Gate | Observed result |
| --- | --- |
| Census | 1,620 candidates; 1,040 UTF-8 text programs |
| Each of four C99 profiles | 192 accepted, 848 explicitly refused, 580 format exclusions |
| Successful emissions | 768 |
| Actual native/binary64 builds | 384 |
| Exact interpreter comparisons | 12 |
| Unexpected failures | 0 |
| Original-source target smoke | 68 emissions across all 34 targets; two native builds and exact executions |
| Private original-source MCU qualification | Six cold boots each on Uno and Pico; 12 total |

All 1,620 source sizes and SHA-256 values match the previous full audit. Only
two originals change acceptance, from refused to emitted in every C99 profile;
none of the 190 previously accepted programs regresses. The previous target
expansion's 52 cross-target builds are not reported as newly executed here.
The focused 91-source replay, complete census, target smoke and MCU checks
are separate gates with overlapping coverage.

## Public hosted qualification

[hosted-aggregate.json](hosted-aggregate.json) records the final observed results,
run metadata, downloaded artifact digests, and every referenced log or receipt.
The saved [tree comparison](head-merge-equivalence.json) proves that GitHub's
tested synthetic merge `fa4d1e5a26273bf06a5ff7fd3da42e93e2018dc7` has exactly
the implementation tree `e11ea5c4b6b8d9c2b15564aa3b937e4ab602f32d`.

| Workflow | Observed result |
| --- | --- |
| [General native/WASM](https://github.com/CrispStrobe/crispbasic/actions/runs/46359249920) | All ten executed jobs passed; the event intentionally skipped the source-only and release jobs |
| Native x64 and ARM64, each | 230 source/package, 87 runtime and 349 differential tests passed; compiler core 164 passed with 34 optional cross-tool skips |
| WASM | 204 runtime, 307 compiled-C differential, 11 native/WASM parity and 14 external-corpus tests passed |
| Browser execution | 18 worker and 12 offline-bundle tests passed |
| Portable CLI | 15 macOS, 15 ARM64 Linux and 14 Windows tests passed |
| [Required compact CPUs](https://github.com/CrispStrobe/crispbasic/actions/runs/46359247834) | 75/75 tests passed, zero skips; all 13 compact targets actually compiled and executed |
| [ARM CPU emulation](https://github.com/CrispStrobe/crispbasic/actions/runs/46359249908) | ARMv7 and ARM64 each passed 87 runtime and 349 differential tests; 308 guest ELF builds per architecture |
| [Full SDL](https://github.com/CrispStrobe/crispbasic/actions/runs/46359249966) | All four jobs passed: x64/ARM64 runtime and CLI, ARMv7 runtime, and offline web bundle/browser checks |
| Public compiler firmware fixtures | Six fixtures, twice each, on both Uno and Pico: 12 cold boots per target |

All source/package tests also ran within the native jobs despite the separately
conditioned source-only job being skipped. The host-only compiler suites'
optional skips do not replace the separate required compact CPU gate.
These suites overlap and must not be added into a single test count.

The downloaded-artifact manifests bind exact archive and member sizes/hashes.
Full compact and ARM compiler artifact members, firmware JSON receipts, and
raw job logs are preserved beside the aggregate. Firmware binaries are not
replicated in this evidence commit; their digests and original artifact links
are retained. All relative evidence paths named by the aggregate are present.

No physical hardware was flashed. The seven-board SDK firmware workflow was
not rerun for this continuation increment; its earlier qualification remains
attached to its earlier revision. Compact CPU checks do not establish every
peripheral or complete operating-system behavior, and BK vendor EIS-ROM
execution remains unqualified. The compact `portable-integer` restrictions,
remaining C99 language refusals and machine-specific prerequisites in the
[target guide](../../COMPILATION-TARGETS.md) still apply.
