# Array-initializer firmware and direct-target qualification

All **12 jobs** passed in [Direct target run 46370144111](https://github.com/CrispStrobe/crispbasic/actions/runs/46370144111):
seven SDK firmware builds, four Linux builds and exact executions under QEMU,
and one job that separately built and executed both standalone WASM targets.
Two additional local builds checked STM32 and the RP2040 SRAM loader route.
STM32 appears in both sets; these results cover 14 distinct target routes.

The complete generated C, firmware/application outputs, receipts and logs are
preserved in [direct-targets-46370144111.tar.xz](direct-targets-46370144111.tar.xz).
[archive.json](archive.json) records its exact length and SHA-256, and
[archive-members.json](archive-members.json) records the individual members.

## Exact source revisions

The hosted run and local builds used compiler
[`25da378c7b75328a7f11d128288b4f8cb46a6d9a`](https://github.com/CrispStrobe/crispbasic/commit/25da378c7b75328a7f11d128288b4f8cb46a6d9a).
The Actions logs identify the synthetic PR checkout
`bd6c527a9639062715e272054ffe17482803ca36`. Both commits have tree
`9a53938bfe77d7cdf111dda11db932afa6572a2d`, as recorded in
[head-merge-equivalence.json](head-merge-equivalence.json).

The final implementation is
[`48c8a0e5117b7349697ed3213b51f3cfe17cc398`](https://github.com/CrispStrobe/crispbasic/commit/48c8a0e5117b7349697ed3213b51f3cfe17cc398),
tree `374d539471254dc7f59e156c9e7d89cfd58f4e7a`.
Its five changed paths concern the Uno/Pico fixture allocation, fixture list,
verifier and documentation. The compiler, target runtimes, build scripts,
actual SDK/portable fixtures, direct workflow and WASM execution harness are
unchanged. [final-input-equivalence.json](final-input-equivalence.json) checks
87 relevant inputs and identifies every changed path. The complete comparison
finds 538 unchanged existing tracked blobs, including those 87 inputs.

The final source regenerated all **15 saved C outputs byte for byte**: thirteen
hosted target emissions and the two local emissions. That comparison is in
[final-emission-equivalence.json](final-emission-equivalence.json). This is an
explicit input/output equivalence argument; the original run metadata retains
the actual tested `25da378c` revision.

## Seven SDK firmware builds

Each target used PlatformIO 6.1.18 and its pinned platform/board profile. The
public `examples/compiler/targets/numeric.bas` fixture now uses scalar array
fill with a source continuation and a sequential initializer list, followed
by dynamic binary64 maths, string output and a function call. Console input
prevents the maths checks from being reduced to constants.

| Target | Board profile | Flash bytes | Static RAM bytes | Application flash limit |
| --- | --- | ---: | ---: | ---: |
| `microbit-v2` | BBC micro:bit v2 / nRF52833 | 41,020 | 640 | 524,288 |
| `esp8266` | NodeMCU ESP-12E, 4 MiB | 300,375 | 30,048 | 1,044,464 |
| `stm32` | Blue Pill STM32F103C8, 64 KiB | 62,056 | 3,648 | 65,536 |
| `pybadge` | Adafruit PyBadge M4 / SAMD51J19A | 49,816 | 3,052 | 507,904 |
| `esp32` | ESP32 Dev Module / WROOM-32 | 300,289 | 21,852 | 1,310,720 |
| `esp32-c3` | ESP32-C3-DevKitM-1 | 307,946 | 61,660 | 1,310,720 |
| `esp32-s3` | ESP32-S3-DevKitC-1-N8, no PSRAM | 296,437 | 57,064 | 3,342,336 |

All seven produced actual ELF, firmware ZIP, rebuildable project ZIP and
board JSON, alongside the generated C and receipt. The firmware ZIPs retain
all 16 required images across the seven boards. Each ESP32-family bundle has
the bootloader, partition table, boot-app image and application, with their
actual offsets, lengths, hashes and esptool arguments.

The STM32 fixture has 3,480 bytes remaining under its 64 KiB flash gate. The
same fixture independently built locally with the same 62,056-byte flash and
3,648-byte static-RAM result. These figures do not measure dynamic stack/heap
usage; the SDK static-RAM gates reserve an additional 4,096 bytes.

## Linux and standalone WASM execution

The four static ELF files have the validated target CPU, byte order and entry.
They ran under the named QEMU user-mode processes. Both WASM commands were
built through Clang/WASI and executed by the repository's Node WASI harness.

| Target | Execution route | Built executable bytes |
| --- | --- | ---: |
| `lx386` | `qemu-i386` | 720,512 |
| `lxthumb2` | `qemu-arm` | 442,792 |
| `lxppc` | `qemu-ppc` | 716,304 |
| `lx68k` | `qemu-m68k` | 512,500 |
| `wasm32-wasi` | Node WASI | 184,324 |
| `wasm32-brickwright` | Node WASI / CrispBASIC import harness | 184,324 |

Every execution exited successfully and produced the fixture's exact 57 stdout
bytes, including CRLF. The output SHA-256 is
`fdd7856140e24d565d6ce2a4b58fd9418149399a3a33ef683faa1cedce009027`.
This console fixture does not exercise the optional Brickwright GPIO imports.
Linux CPU/libc requirements remain those in the target guide; these are not
physical original-80386 or original-68000 hardware results.

## Local STM32 and RP2040 SRAM builds

While the hosted jobs waited for runners, an isolated PlatformIO installation
built the exact source archive. All 542 original tracked source files were
verified against their Git blobs. The saved provenance includes PlatformIO's
installed package manifests, Python dependencies, ARM GCC identity/hash and
the selected RP2040 libc, libm and libgcc hashes.

The already-downloaded xPack ARM GCC 12.3.1/newlib toolchain also satisfied the
existing `rp2040-sram` build route without changing its capability or memory
checks. The unchanged portable fixture produced:

| Output | Bytes |
| --- | ---: |
| RP2040 SRAM ELF | 83,516 |
| Raw BIN | 62,160 |
| Image JSON | 83,565 |

The image uses the documented Cortex-M0+ SRAM loader contract: 264 KiB SRAM,
16 KiB reserved stack, vector table/Thumb entry and completion mailbox. The
verification reconstructs the raw BIN from the recorded load segments and
checks the entry, vector and stack bounds. It remains a loader image, separate
from Pico flash-boot UF2. No local CPU emulation was run in this step.

Generic `riscv32` was **not rebuilt in this increment**: no compatible local
RISC-V compiler/libc was installed. The successful ESP32-C3 SDK build is a
different machine/runtime route and is not substituted for that missing
RV32IMAC console-machine check.

## Verification and archive contents

- [qualification.json](qualification.json) records all thirteen hosted target
  results, actual image maps, resources, ELF compiler identifiers, exact output
  digests and **70 verified artifact members**, totaling 28,811,737 bytes.
- [local-qualification.json](local-qualification.json) records the two local
  builds and their **11 verified output/receipt members**.
- All twelve raw job logs and complete Actions run/job/artifact metadata are
  retained. Every original downloaded Actions ZIP matched its published size
  and SHA-256 before extracting the saved outputs.
- The verification scripts recheck artifact lengths/hashes, actual ELF
  architecture/resource data, required flash-image completeness and offsets,
  and the six archived execution outputs. The local verifier additionally
  checks the loader BIN/vector/memory description.

The archive preserves extracted outputs; the original outer Actions archive
IDs and hashes remain in `artifacts.json`. To replay the hosted archive verifier,
download those original ZIPs into `archives/<artifact-id>.zip`, or verify the
preserved extracted files directly against the archive member manifest.
The self-contained archive check requires only Python's standard library:

```sh
python3 verify_archive.py
```

The seven SDK images and local RP2040 SRAM image were built and inspected,
not booted in an emulator or flashed onto physical hardware. Their raw build
receipts remain `build-only`; the extra artifact checks are recorded as
`build-and-package-verified`. Uno/Pico simulator checks, compact CPU suites and
private corpus qualification are separate evidence sets and their counts must
not be added to these figures as though they were disjoint tests.
