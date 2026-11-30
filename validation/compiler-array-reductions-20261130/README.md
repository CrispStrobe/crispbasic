# Array queries, reductions and complete generic RV32 qualification

The saved compiler implements array dimension queries, numeric and string
`SUM`, and string-byte `SUMLEN`. All selected public qualification workflows
passed. Generic `riscv32` now has an actual compatible-toolchain build and
checked CPU execution, closing the remaining build gap in the canonical
target inventory.

The qualified implementation is
[`6fe615c0269d7f1c3ed19d56efa94bbcadbf678f`](https://github.com/CrispStrobe/crispbasic/commit/6fe615c0269d7f1c3ed19d56efa94bbcadbf678f),
tree `4799ccae90adb664b348df63a1429c262b3ae999`.
The PR workflows checked out `0b4d2d67794135da4ecf978263c5157b18474416`, which
has that identical tree. The source push and clean local replay used the saved
implementation head directly. See [tree equivalence](tree-equivalence.json).

## Repository integration observed during qualification

[Compiler PR #18](https://github.com/CrispStrobe/crispbasic/pull/18) was created
for this increment and subsequently reported merged by `CrispStrobe` at
09:34:37 CET on 30 November 2026. The observed `main` is integration commit
[`8ce972a63b125c175e66ca22aa83a2cbced7300a`](https://github.com/CrispStrobe/crispbasic/commit/8ce972a63b125c175e66ca22aa83a2cbced7300a).
This qualification work performed no merge and flashed no physical board.

Integrated main has 547 identical tracked entries and three modified files
relative to the qualified revision. The production difference selects Darwin's
native linker dead-strip option; the other two changes adjust decimal and
frozen-clock test harnesses for Darwin compatibility. The parser, generators,
runtime, new query tests, compiler fixtures and workflows are unchanged.

[The integration review](integration-status.md) and its [full identity
manifest](integration-status.json) preserve all differences and receipt limits.
The full matrices below qualify `6fe615c` / `0b4d2d6`. They are not a fresh
full-tree matrix for `8ce972a`. In particular, the macOS portable CLI suite
exercises WASM and does not qualify the additional native Darwin linker path.

## Implemented behavior

| Form | Result |
| --- | --- |
| `DIM(array())` | Array rank |
| `DIM(array(),axis)` | Declared inclusive upper bound of a one-based axis |
| `SUM array()` on numeric storage | Addition in storage order, last subscript fastest |
| `SUM array$()` | Independently owned concatenation of all string elements |
| `SUMLEN array$()` or `SUM LEN array$()` | Total string byte length without concatenating |

The parser preserves the bounded reference grammar, including immediate
comma placement in the axis form and expression-position continuation rules.
The runtime resolves the array before axis side effects and preserves its
shape across global swaps and temporary local bindings. String reductions
retain embedded NUL and Latin-1 bytes, lengths beyond 255 bytes, alias safety
and local/function-result ownership.

Native x87 reduction underflow is normalized after each addition, matching
the independent reference. Binary64 preserves subnormal running totals.
This reduction-specific rule was established by independent execution and
fixed without changing scalar addition. String totals above `INT32_MAX`
receive an explicit error, and concatenation also checks address-space and
allocation limits. Compact C89 implements rank, bounds and checked signed32
numeric sums within its existing static-array subset. Array references,
slices, whole-array arithmetic/copies and compact dynamic strings remain
outside this increment.

There are **107 new focused tests**: 48 native differential, 46 binary64/WASM
differential, and 13 core/UBSan/boundary checks. They cover grammar, dimensions,
evaluation order, storage order, errors and source locations, numeric
profiles, embedded bytes, string ownership, locals, compact overflow and
aggregate string-length limits. They are included in the larger suites below
and must not be added again as independent coverage.

## Hosted qualification

| Workflow | Successful executed jobs | Run |
| --- | ---: | --- |
| Source push | 3 | [46381271524](https://github.com/CrispStrobe/crispbasic/actions/runs/46381271524) |
| General native/WASM/browser/MCU/portable | 10 | [46381407571](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407571) |
| Compact CPUs | 1 | [46381405728](https://github.com/CrispStrobe/crispbasic/actions/runs/46381405728) |
| ARM CPU emulation | 2 | [46381407465](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407465) |
| Full SDL | 4 | [46381407494](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407494) |
| Direct SDK/Linux/WASM/RV32 | 13 | [46381405587](https://github.com/CrispStrobe/crispbasic/actions/runs/46381405587) |

Every executed job in these selected runs succeeded. General's source and
release jobs are intentionally skipped on the label event; the separate
source push supplies the source gate. Superseded or label-inapplicable runs
are retained as metadata where relevant and are not counted as failures.

| Area | Observed result |
| --- | --- |
| Source/package | 230 passes; 11 workflow-contract passes; 230 vendor-export passes |
| Native x64 and ARM64, each | 87 runtime and 443 compiler differential passes |
| Hosted compiler core | 185 passes, 34 explicit unavailable optional cross-tool skips, 219 tests |
| WASM | 204 runtime, 399 compiled-C differential, 11 parity and 14 external-corpus passes |
| Browser | 18 worker and 12 offline-bundle passes |
| Portable CLI | macOS 15, Linux ARM64 15, Windows 14 passes |
| Public MCU fixtures, each board | Eight fixtures, two cold boots each: 16 boots on Uno and 16 on Pico |
| Compact CPUs | 96 passes, zero skips; all 13 canonical compact targets compiled and executed |
| ARMv7 and ARM64 CPU, each | 87 runtime, 443 differential and 399 actual guest ELF builds, zero skips |
| SDL x64 and ARM64, each | 12 execution and 10 packaging passes |
| SDL ARMv7 | 12 execution passes |
| SDL web | 15 packaging and 13 isolated-browser passes |
| Repository-owned corpus audit | 82 programs, 316 emissions, 143 exact comparisons, zero failures |

These counts overlap. The clean local replay at the saved commit independently
passed all nine requested jobs, including 443 native and 399 binary64
comparisons. Its core suite passed 192 tests and explicitly skipped 27
optional cross-tool tests; local AVR and RV32 tools account for the difference
from the generic hosted core count. [Local summary](local-summary.json).

## Generic RV32: complete images and checked execution

The new installer verifies the official xPack RISC-V GCC/newlib 15.2.0-1
archive by SHA-256 and records the actual compiler and selected libraries.
The workflow requires all three existing build, execution and failure-contract
tests, with no skip permitted. It additionally retains the complete new array
query fixture and two cold executions.

| Property | Verified result |
| --- | --- |
| Machine | Pinned `RiscV32Machine`, RV32IMAC / ILP32, 4 MiB memory |
| Entry / reserved stack | `0x1000` / 32 KiB |
| Complete ELF | 88,112 bytes |
| Complete raw BIN | 72,384 bytes |
| Exact output, both boots | `1,1,7:abc:3\r\n` (13 bytes) |
| Instructions, each boot | 14,674, within the existing 50,000,000 budget |
| Observed stack, each boot | 1,056 bytes |

The verifier checks every load segment and BIN byte, entry and memory bounds,
stack range throughout execution, successful exit, output, unchanged
executable bytes and reserved low memory. The independent machine remains
pinned to `cda715c16d4b733ceb73f7720a236b5ea9e3f21d`.

This completes the previous generic RV32 build gap. Together with the
[previous qualification record](https://github.com/CrispStrobe/crispbasic/blob/f17f5645c57c8fcabb6987e6d2779f96d55c3cba/validation/compiler-array-firmware-20261130/README.md),
the canonical inventory now has actual-build evidence for all 34 routes.
That is cumulative inventory coverage; it is not a claim that every route or
every original corpus program was freshly built at this one revision. The
generic machine is distinct from the ESP32-C3 SDK board route and is a loader
image contract, not a newly qualified physical board.

## Firmware and application outputs

The Direct suite rebuilt all seven SDK board fixtures with the new queries and
reductions. Complete firmware ZIPs, ELF files, generated C, rebuild projects
and board metadata are retained. All **16 required flash images** were verified
by offset, byte count and SHA-256; the three ESP32-family bundles each retain
their bootloader, partition table, boot-app image and application.

| SDK board | Reported allocated flash bytes | Application flash limit | Static RAM bytes |
| --- | ---: | ---: | ---: |
| microbit-v2 | 42,372 | 524,288 | 664 |
| esp8266 | 301,791 | 1,044,464 | 30,184 |
| stm32 | 63,312 | 65,536 | 3,664 |
| pybadge | 51,192 | 507,904 | 3,076 |
| esp32 | 301,725 | 1,310,720 | 21,868 |
| esp32-c3 | 309,546 | 1,310,720 | 61,676 |
| esp32-s3 | 297,865 | 3,342,336 | 57,080 |

STM32's complete BIN occupies **63,320 bytes**, including eight alignment
bytes omitted from the allocated-section total. Its conservative image
headroom is therefore **2,216 bytes**; the section-accounting margin is 2,224.
[ELF and flash-extent proof](stm32-flash-extent.json). The compact STC fixture
uses **8,021 of 8,192 flash bytes**, leaving **171 bytes**.

Four Linux targets and both standalone WASM targets also built and produced
their complete exact output. The public Uno/Pico array-query fixture observes
all new operations in thirteen output bytes. Uno uses 18,260 flash bytes and
712 static RAM bytes for this fixture. The eight public fixtures retain the
existing input, output, timing, capacity and two-boot requirements.

SDK builds establish compilation and packaging. Uno/Pico and the compact/RV32
routes additionally have the recorded simulator/CPU executions. Static
resource figures do not establish arbitrary peak stack/heap fit, and no
physical hardware or peripheral behavior is qualified by these runs.

## Separate private corpus qualification

[Corpus PR #5](https://github.com/CrispStrobe/bbcbasic/pull/5) pins compiler
`6fe615c`. Its [five-job workflow](https://github.com/CrispStrobe/bbcbasic/actions/runs/46381481293)
passed the complete unchanged 1,620-candidate census. It accepts 214 of 1,040
text originals in each C99 profile, up from 204, with no acceptance
regressions. It builds 428 native/binary64 combinations and performs 50 exact
comparisons across 25 originals. All original identities/formats and all
previous exact executions are preserved. The 580 format exclusions remain.

The private MCU selection independently passes four originals twice per board,
eight boots each on Uno and Pico. Its added MCU original was already accepted
in the prior baseline and is not an eleventh language gain. The private target
smoke gate remains 68 emissions and two actual native builds/executions; it
does not refresh the earlier 52 original-source cross-target builds. Private
sources, expected outputs and derivatives remain in the private repository.

## Saved evidence and verification

The seven archives contain **521 files**, including the complete available
public firmware, host/WASM/RV32 outputs, runtime bundles, receipts, reference
anchors, job logs and provenance. Every original downloaded Actions archive
matched its advertised byte count and SHA-256, and all members passed CRC and
path checks. Original outer Actions ZIPs are omitted; their identities and
member checks remain in the archived metadata. Nested SDK firmware/project
ZIPs are retained as actual deliverables.

Compact's workflow publishes suite/provenance receipts and eight direct output
identities; its temporary guest binaries are deleted by that workflow. The
archive preserves all published evidence, and the passing execution suite
covers all thirteen compact routes.

| Archive family | Main contents |
| --- | --- |
| `local` | Clean saved-revision replay; full local Uno/RV32 outputs; independent semantic anchors |
| `source` | Exact-head source, workflow-contract and vendor-export logs |
| `general` | Native/WASM/browser/portable logs; all public MCU outputs and boots; repository corpus audit |
| `compact` | All 96 test results, target identities, emulator and toolchain provenance |
| `cpu` | ARM runtime/compiler receipts, guest-build identities and interpreter outputs |
| `sdl` | Complete native/web bundles, runtime manifests and all execution/packaging logs |
| `direct` | All seven SDK bundles, four Linux executables, two WASM commands and complete RV32 evidence |

[archives.json](archives.json) records each complete archive and its ordered
parts. Individual parts are at most 900,000 bytes. Each family manifest records
every member's byte count and SHA-256. All archives were reconstructed and every
member checked before publication. After obtaining the published files:

```sh
python3 verify-evidence.py
python3 verify-evidence.py --extract verified-evidence
```

Readable measured summaries are provided separately: [general](general-summary.json),
[Direct](direct-summary.json), [compact](compact-summary.json), [ARM CPU](cpu-summary.json),
[SDL](sdl-summary.json), and [local](local-summary.json).

Remaining work includes array-reference PROC/FN parameters, the earlier
original-source cross-target refresh, tokenized compiler input, and physical
board/peripheral qualification. Those are separate from the completed bounded
language and RV32 increment.
