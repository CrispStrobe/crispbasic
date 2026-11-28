# CrispBASIC

CrispBASIC is a BBC BASIC-compatible runtime built on the pinned
[BBCSDL](https://github.com/rtrussell/BBCSDL) interpreter by R. T. Russell. It
uses the original tokenizer and executor in two backends: a native Linux
process, and a restricted WebAssembly worker for browsers and Node. It also
provides a deterministic simulation bridge to logical pins and simulated time,
which [Brickwright](https://github.com/CrispStrobe/brickwright) uses to run
BASIC against its circuit simulator.

The package documentation starts at the [package README](../README.md).

> **Transition status (2026-11-28).** This repository was extracted, with its
> history, from Brickwright's `packages/crisp-basic/`. Until the switchover,
> Brickwright's copy remains the source of truth. The `brickwright-mirror`
> branch is the package history split out of Brickwright, and `main` is that
> mirror plus repository-only files (`.github/`, `tools/`). Make package changes
> in Brickwright, then bring them in with
> `node tools/sync-from-brickwright.mjs --brickwright <clone> --ref <ref> --merge`.
> CI's `mirror` job refuses package edits made directly here. See
> [Maintaining the mirror](#maintaining-the-mirror).

## Routes

These are summarised from [PORTABILITY.md](../PORTABILITY.md), which has the
details and the exact qualification runs.

| Route | Host | Build needs |
| --- | --- | --- |
| Native CLI and Node session API | Linux x86-64, ARM64, ARMv7 hard-float | Node 22+, Git, GCC/binutils, NASM (x64) |
| Cross-built ARM executables under QEMU ([CPU-EMULATION.md](../CPU-EMULATION.md)) | x86-64 Linux host, emulated Cortex-A7/A53 | cross GCC, sysroot, `qemu-user` |
| Restricted WASM in a browser worker | any modern browser | Emscripten 3.1.64 (build only) |
| Portable WASM CLI and Node worker | Linux, macOS, Windows | the built `.mjs`/`.wasm` only |
| Simulation bridge ([SIMULATION.md](../SIMULATION.md)) | WASM worker plus a host adapter | as for WASM |
| Brickwright Code tab and Circuit ([BRICKWRIGHT.md](../BRICKWRIGHT.md)) | Brickwright | Brickwright's build |

Native execution keeps host access and is for trusted local programs. The WASM
backend has no filesystem, process, network, native-call or arbitrary
JavaScript interface.

## Build and test

Run these from the repository root. The build scripts fetch the exact BBCSDL
commit recorded in `upstream.lock.json` and verify the SHA-256 of every input.

```sh
npm test                    # source, CLI options, simulation contract; no build needed
npm run build:native        # .build/crispbasic-native
npm run test:native
node bin/crispbasic.mjs examples/structured.bas --json

EMCC=/path/to/emcc npm run build:wasm   # Emscripten 3.1.64, the validated version
npm run test:wasm
npm run test:parity         # both backends against fixed expected bytes
npm ci --ignore-scripts && npx playwright install chromium
npm run test:browser        # real browser workers
```

`npm run test:brickwright` exists only inside Brickwright, because it imports
Brickwright's generator, GUI adapter and packaging code.

## CI

- [`ci.yml`](workflows/ci.yml): native x64 and ARM64 builds and tests, the
  Emscripten WASM build with WASM, parity and Chromium tests, and portable CLI
  qualification of the built WASM on Linux ARM64, macOS and Windows. It also
  runs the transition `mirror` guard. On a `v*` tag it publishes the qualified
  WASM runtime as release assets with a `SHA256SUMS` file.
- [`cpu-emulation.yml`](workflows/cpu-emulation.yml): ARMv7 and AArch64
  cross-builds whose real native test suite runs under QEMU.

The integration checks that stay in Brickwright cover the GUI packaging, the
generator round trips, the controller profiles, CAD physics and the production
editor build.

## Maintaining the mirror

`tools/sync-from-brickwright.mjs` derives each mirror commit from one
Brickwright commit by a pure function: the package subtree, the same author,
committer, dates and message, and parents rewritten to their own derived
commits. Re-running it on any Brickwright ref that contains the commits already
mirrored reproduces them with the same SHAs and appends only the new ones. It
refuses, without writing anything, when the ref does not extend the current
mirror or when the result's tree differs from `<ref>:packages/crisp-basic`.
A blobless Brickwright clone is enough. The script fetches only the package
blobs it needs and writes no refs there.

```sh
git clone --bare --filter=blob:none https://github.com/CrispStrobe/brickwright.git ../bw.git
node tools/sync-from-brickwright.mjs --brickwright ../bw.git --ref integ/followup-lanes-20261128 --merge
git push origin brickwright-mirror main
```

At the switchover, this repository becomes the source of truth. The `mirror`
job and this section are then removed, and Brickwright consumes a pinned commit
through its `scripts/sync-crispbasic.mjs`.

## Licence

CrispBASIC's own code is under the BSD 3-Clause licence ([LICENSE](../LICENSE)).
The interpreter is BBCSDL, under the zlib licence. Its unmodified notice is
[native/BBCSDL-LICENSE.txt](../native/BBCSDL-LICENSE.txt). The build patches
generated copies of the upstream source; these are marked as modified and
recorded in `native/patch-upstream.mjs` and `wasm/patch-upstream.mjs`. The
compiled WASM also contains Emscripten runtime and library code, whose notices
are kept in [wasm/licenses/](../wasm/licenses/). The full account is in
[THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).

References to BBC BASIC describe language compatibility. No endorsement by the
BBC or by the upstream author is claimed.
