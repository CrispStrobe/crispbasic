# Array-initializer CPU and SDL qualification

This immutable evidence set qualifies implementation
`25da378c7b75328a7f11d128288b4f8cb46a6d9a` (tree
`9a53938bfe77d7cdf111dda11db932afa6572a2d`) from
[CrispBASIC PR #17](https://github.com/CrispStrobe/crispbasic/pull/17).
GitHub tested synthetic merge `bd6c527a9639062715e272054ffe17482803ca36`.
The compiler implementation remains at its tested revision; this separate
validation branch adds evidence only. No merge or hardware flashing occurred.

## Completed qualification

| Gate | Observed result | Hosted run |
| --- | --- | --- |
| Required compact CPU qualification | 83/83 tests passed, zero skips; all thirteen compact targets compiled and executed | [46370144176](https://github.com/CrispStrobe/crispbasic/actions/runs/46370144176) |
| ARMv7 on Cortex-A7 | 87 runtime and 395 compiler differential tests passed; 351 generated guest ELF builds | [46370146676](https://github.com/CrispStrobe/crispbasic/actions/runs/46370146676) |
| ARM64 on Cortex-A53 | 87 runtime and 395 compiler differential tests passed; 351 generated guest ELF builds | [46370146676](https://github.com/CrispStrobe/crispbasic/actions/runs/46370146676) |
| Full SDL executables and offline page | All four jobs passed: x64, ARM64, ARMv7 CPU execution and offline browser | [46370146662](https://github.com/CrispStrobe/crispbasic/actions/runs/46370146662) |

The compact target list is `cpm8080`, `cpmz80`, `bbct`, `bbctiny`, `bbct6502`,
`eater6502`, `fuzix6303`, `stc89c52rc`, `amigacpm`, `ataritos`, `bk10dx`,
`unixv7` and `msdos`. The compact artifact contains eight detailed direct-C89
CPU receipts and the complete 83-test TAP report, including actual builds and
execution for the four legacy targets and direct 8086 MZ executable.

Each SDL native target passed twelve executable tests. x64 and ARM64 also
passed ten CLI/package tests. The browser job passed fifteen package tests
and thirteen browser tests. Counts overlap across suites and must not be added
as if they represented distinct programs.

## Preserved evidence

[summary.json](summary.json) is the verified result summary.
[metadata.json](metadata.json) contains all seven final job snapshots and the
GitHub artifact metadata. The ten-member [receipts.tar.xz](receipts.tar.xz)
preserves seven complete job logs and three complete run records:

- Bytes: **178,368**.
- SHA-256: `d7fb4245411f343a01b3403b8df894c2ce4d2da309b09e4a83feac5a16a7d8c4`.
- Member sizes and SHA-256 values: [receipt-archive.json](receipt-archive.json).

All nine original downloaded Actions ZIP archives are saved under `artifacts/`,
so their actual receipts, executables, offline HTML, notices and runtime files
survive Actions expiry. Their total size is **8,692,252 bytes**. Every archive
digest matches GitHub Actions, and every archive member was independently
hashed. The exact identifiers, archive sizes, SHA-256 values and complete
member inventories are in [artifact-manifest.json](artifact-manifest.json).

| Saved archive | Bytes |
| --- | ---: |
| [compact.zip](artifacts/compact.zip) | 6,728 |
| [armv7-compiler.zip](artifacts/armv7-compiler.zip) | 33,977 |
| [armv7-runtime.zip](artifacts/armv7-runtime.zip) | 79,889 |
| [arm64-compiler.zip](artifacts/arm64-compiler.zip) | 33,809 |
| [arm64-runtime.zip](artifacts/arm64-runtime.zip) | 107,085 |
| [sdl-linux-x64.zip](artifacts/sdl-linux-x64.zip) | 2,475,238 |
| [sdl-linux-arm64.zip](artifacts/sdl-linux-arm64.zip) | 2,481,466 |
| [sdl-linux-armv7.zip](artifacts/sdl-linux-armv7.zip) | 2,142,926 |
| [sdl-web.zip](artifacts/sdl-web.zip) | 1,331,134 |

Both ARM ledgers have 351 entries with the expected ELF class and machine.
The complete test-log and ledger hashes match their receipts; each preserved
interpreter binary matches both its build receipt and CPU receipt. The four
SDL executable/HTML payloads and every listed native runtime member match
their packaging receipts.

## Reproduce the evidence checks

With Python 3, run:

```sh
python3 verify.py
```

On a host without a writable default temporary directory, pass an existing
writable directory with `--work-dir`. The verifier executes no preserved
binary. It checks [saved-files.json](saved-files.json), all file SHA-256 and
Git blob identities, archive membership, CPU receipt/ledger hashes, and SDL
payload hashes, then reproduces the summary through [summarize.py](summarize.py).
`saved-files.json` lists every other file in this evidence directory; its own
Git blob identity is anchored by the commit tree.

## Qualification boundaries

The compact targets retain their portable-integer language profile. CPU
execution does not establish physical hardware, all peripherals, or complete
operating-system behavior. BK qualification does not execute vendor EIS ROM.
The SDL bundles contain the pinned full BBCSDL interpreter and host; they are
separate from CrispBASIC's independent compiled-C artifacts. Source-tree
equivalence of the implementation and synthetic merge is recorded in the parent
verification aggregate. Superseded-revision runs are excluded from this set.
