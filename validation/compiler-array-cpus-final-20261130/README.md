# Final fixture revision: CPU and SDL qualification

This evidence qualifies final implementation
`48c8a0e5117b7349697ed3213b51f3cfe17cc398`, tree
`374d539471254dc7f59e156c9e7d89cfd58f4e7a`, for
[CrispBASIC PR #17](https://github.com/CrispStrobe/crispbasic/pull/17).
GitHub executed synthetic merge `e3499ec7b7b2563e32cb9c956b721f89a855bb50`.
The [saved merge object](merge-commit.json) confirms exactly the same tree as
the final implementation.

## Fresh final-revision executions

| Gate | Observed result | Run |
| --- | --- | --- |
| ARMv7 / Cortex-A7 | 87 runtime and 395 compiler differential tests passed; 351 generated guest ELF builds; zero skips | [46373668776](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668776) |
| ARM64 / Cortex-A53 | 87 runtime and 395 compiler differential tests passed; 351 generated guest ELF builds; zero skips | [46373668776](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668776) |
| Full SDL x64 | 12 executable and 10 CLI/package tests passed | [46373668674](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668674) |
| Full SDL ARM64 | 12 executable and 10 CLI/package tests passed | [46373668674](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668674) |
| Full SDL ARMv7 through QEMU | 12 executable tests passed | [46373668674](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668674) |
| Offline SDL browser | 15 packaging and 13 browser tests passed | [46373668674](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668674) |

All six final-revision jobs passed. [summary.json](summary.json) and
[metadata.json](metadata.json) record their exact identities and results.

## Retained compact qualification and exact input comparison

The required compact CPU run remains attached to the preceding implementation
`25da378c7b75328a7f11d128288b4f8cb46a6d9a`: **83/83 tests passed, zero skips,
all thirteen targets actually compiled and executed** in
[run 46370144176](https://github.com/CrispStrobe/crispbasic/actions/runs/46370144176).
The [original immutable evidence](https://github.com/CrispStrobe/crispbasic/blob/83d7389db62c622812420acdd2c0c9ae5413b7ad/validation/compiler-array-cpus-20261130/README.md)
remains preserved.

[input-equivalence.json](input-equivalence.json) records identical Git blob
identities and independently calculated SHA-256 values for **228** retained
qualification inputs: compiler/runtime sources, platform code, tests and
fixtures, compact build scripts, package locks and the compact workflow.
The complete tree comparison identifies exactly five changed paths:
the general CI workflow, MCU qualification documentation, the new arrays
fixture, the restored console fixture and the MCU verifier's fixture list.
Those changes do not modify the retained compact gate's inputs. The compact
result is therefore carried with this explicit comparison; it is not described
as a new execution at the final revision.

## Durable receipts and payload preservation

[receipts.tar.xz](receipts.tar.xz) contains the six complete final job logs and
two complete run records. [receipt-archive.json](receipt-archive.json) gives
the archive's exact size, SHA-256 and every member's identity.

All eight final Actions ZIPs were downloaded and their complete archive hashes
matched GitHub Actions. [retention-manifest.json](retention-manifest.json)
records their original identifiers, sizes and digests, and preserves every
member's exact bytes through two sources:

- Identical contents reuse the payloads already saved under
  `../compiler-array-cpus-20261130/artifacts/` in the immutable preceding commit.
- Changed contents are stored in deterministic `artifacts/*-changes.tar.xz`
  archives, with exact member manifests.

This preserves all final receipts, executables, notices and offline HTML
without duplicating unchanged binary payloads. The original ZIP container
digests remain recorded; the verifier checks the preserved member contents
independently of container compression and timestamps.

The eight downloaded final ZIPs total 8,685,552 bytes. Their 82 payload members
are retained exactly: 73 reuse the prior archives and 9 are saved in three new
delta archives totaling 1,082,596 bytes. The complete final logs and run records
occupy a separate 128,028-byte receipt archive.

Both ARM ledgers contain 351 correctly identified guest ELF builds. Their
test-log and ledger hashes match the final CPU receipts, and each preserved
interpreter binary matches both its build receipt and CPU receipt. All four
SDL executable/HTML payloads and every listed native runtime member match
their final packaging receipts.

## Verify the saved result

Keep this folder beside `compiler-array-cpus-20261130`, as in this repository,
then run:

```sh
python3 validation/compiler-array-cpus-final-20261130/verify.py
```

The verifier executes no preserved executable. It checks the final identities,
input comparison, [saved file and Git blob hashes](saved-files.json), both
retained and new archive sources, complete member contents, CPU ledgers and
SDL payloads. The file manifest excludes itself; its identity is anchored by
the evidence commit's Git tree.

## Boundaries

Counts overlap across suites. The compact targets retain their
portable-integer profile. CPU emulation does not establish physical hardware,
all peripherals or complete operating-system behavior; BK qualification does
not execute vendor EIS ROM. The SDL bundles use the pinned full BBCSDL host
and are separate from CrispBASIC's independent compiled-C artifacts. The MCU
fixture correction is qualified by the final general/board workflow and is
recorded in the parent verification aggregate. No hardware was flashed or
change merged as part of this evidence preservation.
