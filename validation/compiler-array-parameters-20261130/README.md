# CrispBASIC array-reference parameters: public qualification evidence

**2026-11-30, Europe/Berlin.** This package preserves the public qualification
of PR [#19](https://github.com/CrispStrobe/crispbasic/pull/19), with final head
`a08c3e47e171bf14e8b120f5e9238ab7e2ab27bd`. All selected public gates completed
successfully: **12 executed main-CI jobs, three source-push jobs, and 20 selected
Direct/Compact/ARM-CPU/SDL jobs**. These are job counts, not a sum of independent
test cases; repeated suites and fixtures are kept separate below. Skipped
release and conditionally disabled jobs are not counted as passes.

The package retains complete published artifact ZIP bytes, all final selected
job logs, explicitly scoped historical logs, original run/job/artifact metadata,
per-ZIP integrity records, local
logs, reference provenance and source-equivalence receipts. Earlier failures
and the cancelled initial main-CI attempt remain in the archive with their
actual outcomes. Public evidence is the entire scope of this package.

## Readable companions

| Companion | Contents |
| --- | --- |
| [general-summary.json](general-summary.json) | Final main CI and source run, native/WASM/Darwin results, the public Pico and Uno fixtures, and initial-attempt history |
| [target-summary.json](target-summary.json) | Exact copy of the Direct, Compact, ARM CPU and SDL hosted report, with job/artifact identities and resource measurements |
| [local-summary.json](local-summary.json) | Local suite counts and their narrower native/WASM provenance |
| [revision-summary.json](revision-summary.json) | Head/merge identities, exact source equivalence and the two test-only corrections |
| [revision/source-equivalence.json](revision/source-equivalence.json) | Independent comparison of all tracked Git entries, saved source fingerprints and retained reference inputs |
| [revision/head-merge-tree-identities.json](revision/head-merge-tree-identities.json) | Original GitHub Git-commit responses proving both head/merge-tree identities |
| [archive.json](archive.json) | Whole archive identity and the ordered 512 KiB part identities |
| [archive-members.json](archive-members.json) | Every archived regular file, its byte length, SHA-256 and Git blob SHA-1 |
| [package-files.json](package-files.json) | Every other publication file, including the readable companions, reassembler and all parts |

Original path fields in copied receipts remain relative to their source
collection. After extraction, prefix hosted receipt paths with `hosted/` and
local receipt paths with `local/`. The archived `hosted/README.md` explains the
selected target gates; `local/README.md` explains the local suite provenance.

## What this increment implements

C99 `PROC` and `FN` definitions accept named whole-array reference parameters,
written with adjacent empty parentheses such as `values%()`. Scalars and
arrays can be mixed in a parameter list, and a scalar and an array of the same
spelling retain distinct bindings. Default numeric, `#`, `%`, `&`, `$` and
native-profile `%%` element types must match exactly. The binary64 profile
retains its existing refusal of `%%` storage.

Arguments share element storage, bounds and dimensions without copying the
elements. Aliases observe each other's writes. Element mutation and `SWAP`,
whole-array fills and initializer lists, `DIM` queries, `SUM`, `SUMLEN`, nested
forwarding, recursion and multidimensional arrays are covered by the focused
tests. All formal bindings are saved before actual arguments are evaluated.
Actuals are checked from left to right, their resolved array identities are
retained, and formal names are then bound in reverse parameter order.
Returning restores names while preserving writes to shared elements.

An existing undimensioned name is distinct from an absent name. `DIM` through
an undimensioned formal changes that formal binding; it does not dimension
the caller's binding. A LOCAL array belongs to the frame executing its first
`DIM`, including when that frame inherits the LOCAL name from an outer call.
Returned scalar strings preserve their own storage lifetime. Checked shared
references protect staged arguments and saved bindings during recursive and
argument-time allocation.

The supported actual is a plain named whole array. Array-valued expressions,
slices, extra parenthesized wrappers, scalar or element actuals for array
formals, `RETURN` parameters, duplicate formals in one binding namespace and
whole-array `SWAP` involving LOCAL/formal-array names remain explicit
boundaries. Compact C89 still excludes user `PROC`/`FN` definitions; its passing
fixtures demonstrate the existing portable-integer subset.

The implementation also preserves the pinned reference's native x87 arithmetic
normalization for real zero/subnormal results, while retaining the separately
observed behavior of literal values, unary operations, typed stores and
zero shortcuts. The arithmetic receipts record both native and binary64
expectations.

## Revisions and actual tested trees

| Scope | Branch head | Tested PR merge checkout | Exact tree |
| --- | --- | --- | --- |
| Implementation; selected Direct and Compact runs | `beca0cd9d554b34ad2e4fa5d5879f2c022a3b9fd` | `3c2a12a10ea9b1c3cafa4ad887e0dd086c550cb0` | `8a03682ccf3636aa6f1cdcde4afb06951ea202a4` |
| Final main CI, ARM CPU and SDL | `a08c3e47e171bf14e8b120f5e9238ab7e2ab27bd` | `add5bf7a03a3e6b740a6b2184c8927b4d658badc` | `215743b20a1b6db1173d3cf1d107ded3a3c34c66` |

Each tested merge tree is identical to its corresponding head tree. The base
is `8ce972a63b125c175e66ca22aa83a2cbced7300a`. Between the two heads, **558 of 560
tracked entries are identical** in path, mode, type and Git object identity.
Only `tests/compiler-decimal.test.mjs` and
`tests/compiler-array-parameter-cases.mjs` changed. Production sources,
platform implementations, build scripts, workflows, examples and firmware
fixtures are unchanged. Direct and Compact are label-triggered workflows;
neither changed test file is among their selected test inputs. Their earlier
head is therefore recorded explicitly, rather than relabelled as a rerun.

The exact patch is retained in
[revision/test-only-followup.patch](revision/test-only-followup.patch), and the
full 558-entry comparison is in
[revision/test-only-followup.json](revision/test-only-followup.json).

### The two test-only corrections

The hosted Ubuntu decimal harness exposed an incorrect host hexadecimal
`strtod` reference at a value just above half the minimum binary64 subnormal.
The packer correctly produced the minimum subnormal, while that oracle
produced zero. The test now constructs an exact decimal expansion using
JavaScript `BigInt`, converts that exact value once to binary64 with `Number`,
and supplies the resulting expected bits to the C harness. It retains **all
1,077 formatting/packing rows** and adds **ten fixed boundary anchors**. The
production packer was not changed to follow the faulty reference.

Two new continued-call `PROC`/`FN` fixtures originally used `1E300` to force
signed32 parameter-storage overflow. The pinned ARMv7 reference legitimately
converts that value to zero, so the initial ARMv7 oracle assertions failed
before compiled execution. Replacing it with exact integer **2147483648**
preserves the intended delayed-overflow diagnostic at the continued call's
closing line on the tested profiles. The original **497/499** ARMv7 result is
retained, followed by the final **499/499** result. Both corrections changed
test inputs/oracles only.

## Final hosted results

| Gate | Selected run | Result and scope |
| --- | --- | --- |
| Main CI | [46393197107](https://github.com/CrispStrobe/crispbasic/actions/runs/46393197107) | 12 executed jobs passed; release skipped |
| Source push | [46393185232](https://github.com/CrispStrobe/crispbasic/actions/runs/46393185232) | Three executed jobs passed; six conditionally disabled jobs skipped |
| Direct targets | [46391359215](https://github.com/CrispStrobe/crispbasic/actions/runs/46391359215) | 13 jobs; 14 retained application builds on 14 routes |
| Compact targets | [46391359201](https://github.com/CrispStrobe/crispbasic/actions/runs/46391359201) | 98/98 tests; required builds and CPU execution across 13 compact routes |
| ARM CPU | [46393197138](https://github.com/CrispStrobe/crispbasic/actions/runs/46393197138) | ARM64 and ARMv7 each pass 499 compiler comparisons and 87 guest runtime tests; 455 generated ELF identity records per target |
| Full SDL | [46393197044](https://github.com/CrispStrobe/crispbasic/actions/runs/46393197044) | Four jobs, 84 tests; native x64/ARM64, ARMv7 guest execution and isolated Chromium offline-page execution |

The main/source results retain each suite's own count:

| Scope | Observed tests or comparisons |
| --- | --- |
| Native Linux x64 and ARM64, each | Runtime 87/87; compiler core 201 passed with 34 conditional skips; compiler differential 499/499 |
| Native Darwin compiler | Compiler core 199 passed with 36 conditional skips; compiled-C/WASM differential 454/454 |
| Main WASM | Runtime 204/204; native/WASM parity 11/11; compiler differential 454/454; external corpus 14/14; browser 18/18; bundled browser 12/12 |
| Portable CLI | macOS 15/15; ARM64 15/15; Windows 14/14 |
| Source jobs | Source 230/230; workflow contracts 11/11; vendor-export source replay 230/230 |

The public repository corpus audit covers **83 programs**: 32 tracked BASIC
files and 51 reusable fixtures. It records 320 emissions, 12 expected refusals,
150 interpreter executions, 160 compiled executions, 145 exact comparisons and
zero failures. Sixteen unavailable native pin references remain explicitly
reported. Its Pico/Uno C emissions are separate from the actual firmware builds
and MCU execution below. Conditional compiler-core skips are not cross-build
passes; the Uno job's eight selected cross-build tests retain five nonselected
route skips.

The Direct builds comprise seven SDK firmware targets, four Linux guest ELF
targets, two WASM targets and RV32. Four Linux and two WASM executions match
their expected output. Two retained RV32 fresh cold boots print exactly
`1,1,12:abc!:4\r\n`, each using 20,228 instructions and 1,216 bytes of the
reserved 32 KiB stack. The seven SDK targets have build and image validation
evidence; physical boards were not exercised.

The ARM CPU jobs execute the pinned interpreter and compiled programs on the
configured Cortex-A53 and Cortex-A7 guest CPUs through QEMU. Their **910 total
generated ELF identity records** are retained. The workflows remove temporary
generated guest executables before upload; those unpublished executables are
not claimed as archived. The published interpreter binaries and complete
logs/manifests are retained. Compact has the same explicit distinction between
actual execution and retention of temporary binaries.

### Genuine Darwin compilation and execution

The macOS job runs on **macOS 15.8.2, Darwin ARM64**, using **Apple Clang 17.0.0**
and SDK **15.5**. Its provenance is recorded by the host itself. It builds a
**35,368-byte Mach-O 64 executable** from the array-parameter fixture and runs
it twice, comparing its 15 output bytes with the pinned BBCSDL WASM reference.
The original generated C, Mach-O, input source, output receipts, toolchain
provenance and test logs are retained in the complete macOS artifact ZIP.
This is native Apple compilation and execution, not a platform-label check.

### Public Pico and Uno MCU execution

Both public board jobs pass **nine complete public fixtures**, with **two fresh
cold boots per fixture: 18 per board, 36 in total**. The fixtures are pins,
console, decimal, overflow, formatted data, input, arrays, array queries and
array parameters. The MCU adapters execute the produced firmware and compare
UART bytes and the applicable GPIO traces. The deliberate overflow fixture
checks the exact prefix and runtime error; the other fixtures use exact UART
byte comparisons.

The new public array-parameter fixture uses **20,792 flash bytes and 822 static
RAM bytes on Uno**, within the unchanged **32,256-byte flash and 1,536-byte
static RAM limits**, with a separate 512-byte stack reservation. Its Pico image
has a **51,732-byte BIN** and **103,936-byte UF2**. These numbers describe the
tested public fixture. The adapters do not model circuit physics, and the
bounded quiet-window checks are not a proof of general CPU termination.

## Capacity margins that remain relevant

| Target/measurement | Observed use | Limit | Remaining capacity |
| --- | ---: | ---: | ---: |
| STM32 complete BIN extent | 63,952 bytes | 65,536 bytes | **1,584 bytes** |
| STM32 allocated sections | 63,944 bytes | 65,536 bytes | 1,592 bytes before the eight-byte image extent difference |
| STM32 static RAM | 3,704 bytes | 16,384 bytes after reserving 4,096 stack bytes | 12,680 bytes |
| STC89C52RC flash | 8,021 bytes | 8,192 bytes | **171 bytes** |

STM32's conservative flash margin uses the complete BIN, whose extent is
`[0x08000000, 0x0800F9D0)` within the region ending at `0x08010000`. SDK nested
flash ZIPs and their declared image byte lengths and hashes were checked.
None of these finite fixture measurements establishes memory fit for arbitrary
programs, dynamic arrays, strings or recursion.

## Local evidence and its limits

The archived local results include 230 source tests, 230 vendor-export source
tests, 11 workflow contracts, 87 native runtime/CLI tests, **201 compiler-core
passes with 34 explicit optional-tool skips**, 499 native compiler comparisons,
454 binary64/WASM compiler comparisons, 117 focused array-parameter tests,
ten arithmetic normalization tests and 12 additional exact arithmetic probes.
These selections overlap and must not be added together.

The complete local suites ran against the working implementation later saved
as `beca0cd9`. All **212 saved source fingerprints** match that commit. A
separate five-check follow-up covers the two corrected diagnostic fixtures on
native/WASM and the revised decimal harness. The original complete local runs
are not represented as new full runs at `a08c3e47`.

The local native reference was a fresh **core-only** build from pinned BBCSDL
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. The full builder ran out of filesystem
capacity while downloading a font; the retained scratch build preserved the
source checks, patches, compiler/link commands and binary validation while
omitting full font/library installation. Its metadata explicitly records
`standardLibrariesComplete: false`. The required public `aagfxlib.bbc` was
separately checked against its lock and is included. The local WASM reference
was a reused pinned artifact, verified against nine current local inputs and
its module/binary hashes.

Standard hosted native/WASM builds have their own normal workflow provenance
and full published artifacts; the local shortcut does not stand in for them.
Eight local focused executions used ASan and UBSan with
**`ASAN_OPTIONS=detect_leaks=0`**. Leak detection was disabled; this package makes
no LeakSanitizer or leak-freedom claim.

## Retention and earlier attempts

The complete hosted collection retains **37 published ZIPs containing
40,694,497 bytes** and **45 job logs**. The final main run contributes five ZIPs
totalling 4,107,450 bytes and all 12 executed-job logs; the final source-push
run contributes all three executed-job logs. Original advertised ZIP byte
lengths and SHA-256 identities were checked, and every ZIP member passed CRC
verification before selective text extraction. Full per-member manifests stay
beside each complete ZIP.

The first main run
[46391361590](https://github.com/CrispStrobe/crispbasic/actions/runs/46391361590)
retains its actual four successful jobs, two native failures, one skip and six
cancellations. The two failed native logs and original WASM log are included;
other old main-job logs are not complete. The original source run retains its
metadata and source-job log, without a claim that all three old source-job
logs were saved. Three original main artifact ZIPs total 7,295,424 bytes,
including the late **7,113,926-byte Pico ZIP from a cancelled job**. That ZIP is
partial historical build evidence, not a passing qualification.

The earlier ARMv7 failure and the original passing SDL attempt also retain
their receipts, logs and published ZIPs. No failed, cancelled or skipped
outcome is counted as a current qualification pass. Historical log coverage
is explicitly partial; final selected-run log coverage is complete.

## Reassemble and verify without executing artifacts

Keep this directory's readable companions and `parts/` together, then run:

```sh
python3 reassemble.py --output ../crispbasic-array-parameters-evidence-20261130.tar.xz
```

The destination must not already exist and must be outside this publication
directory. The script first checks the exact publication inventory, then each
part, the whole archive, and every archived file against byte lengths,
SHA-256 and Git blob SHA-1. It also checks the normalized archive metadata and
rejects missing, duplicate, unexpected or unsafe paths. It never executes a
retained binary.

To additionally extract into a new directory, use:

```sh
python3 reassemble.py --output ../crispbasic-array-parameters-evidence-20261130.tar.xz --extract ../crispbasic-array-parameters-evidence-20261130
```

The archive contains complete `hosted/` and `local/` regular-file payloads.
Its members are sorted lexically, with fixed zero timestamps/owner IDs, empty
owner names and mode `0644`, using POSIX PAX plus xz preset 6. Directory entries
are implicit; extraction creates parents as needed. Original file bytes are
unchanged. Complete ZIPs preserve every published source, binary and image,
even when only small text companions were extracted by the collectors.

The archive is distributed only as ordered **512 KiB parts**, except the final
short part; there is no duplicate complete archive in the publication payload.
`package-files.json` excludes itself to avoid a circular hash. The separate
publisher inventory hashes that manifest too and lists every actual upload
file. The repository commit supplies the outer identity for the published
inventory and files. A later, separately committed `publication-readback.json`
may record the publisher's byte-for-byte remote readback verification. It is
outside this frozen payload's original manifest; the reassembler permits that
one optional receipt without treating it as part of the archive or executing it.
