# Live SDL and platform qualification — 2026-11-30

Local evidence status: **PASSED**. New-continuation hosted qualification is **not established by this archive**.

The archive captures public source, runtime/application artifacts, complete notices,
raw local logs and passing browser evidence. Git HEAD at packaging is `9e32d22ee2f118b744b0e7e77885d4be3579e6ba`;
the working tree is **clean**. `source-identities.json`
records actual working-tree bytes and does not invent an exact whole-suite tested
revision. Browser receipts independently identify their tested source and runtime.
`source-commit-proof.txt` preserves HEAD's Git tree and parents. The final vendor
export log records the 638-file public package export and its own source-suite run.

## Implemented increment

- Compiled WASM output can feed the existing BBCSDL graphics decoder while its
  producer runs, including output from a producer that has not terminated.
- Bounded asynchronous output delivery, binary snapshots, backpressure,
  cancellation and cleanup connect compiled application workers to the SDL stream.
- The production C byte ring is exercised across wrap, counter rollover, EOF and
  cancellation. Full SDL remains the shared VDU renderer.
- The SDL web builder resolves Emscripten tools without a command shell. Browser
  qualification covers full source applications, offline replay and live output.
- Native Windows artifact validation now requires a complete mapped executable
  entry and rejects malformed images before replacing an existing output.

These are implementation descriptions. The table below records which local
checks actually completed; the presence of code or a CI gate is not a passing run.

## Local checks

| Retained log | Passed | Explicit skips | Failures |
| --- | ---: | ---: | ---: |
| source-tests.log | 330 | 0 | 0 |
| compiler-tests.log | 268 | 31 | 0 |
| compiled-wasm-streaming-tests.log | 50 | 0 | 0 |
| sdl-contract-tests.log | 25 | 0 | 0 |
| sdl-workflow-final-tests.log | 22 | 0 | 0 |
| vendor-export-final.log | 330 | 0 | 0 |
| sdl-portability-contract-tests.log | 55 | 0 | 0 |
| sdl-page-contract-tests.log | 12 | 0 | 0 |
| focused-tests.log | 24 | 0 | 0 |

The compiler log used the locally installed pinned Emscripten 3.1.64 toolchain.
Its 31 optional skips concern unavailable cross-toolchains; both standalone WASM
routes actually compiled and executed. Counts overlap across suites.
The vendor export receipt binds its 638-file package and source-suite run to an
explicit Git tree. Other non-browser logs do not themselves bind every input to
one Git revision.

| Browser engine | Suite | Current evidence |
| --- | --- | --- |
| chromium | offline | Passed and retained |
| chromium | live | Passed and retained |
| firefox | offline | Passed and retained |
| firefox | live | Passed and retained |
| webkit | offline | Passed and retained |
| webkit | live | Passed and retained |

Each accepted offline suite requires all 15 tests, including nonzero PCM audio,
readback, actual offline execution, raw bytes and complete-canvas comparison.
Each accepted live suite requires all six tests, including both WASM targets,
rendering before producer completion, exact bytes, complete-canvas comparisons,
ring wrapping and lifecycle behavior. Each engine's custom-canvas screenshot is
also retained and checked against its complete RGBA receipt hash. Missing,
stale, failed and running suites
are omitted from the retained browser directory and remain incomplete.

All six local browser receipts passed and matched the retained inputs.

## Runtime and applications

`runtime/` includes the actual JavaScript/WASM/worker runtime, `build.json` and
all redistribution notices. Upstream BBCSDL is pinned at
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. The receipt records the actual compiler:
`emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 3.1.64 (a1fe3902bf73a3802eae0357d273d0e37ea79898)`.

`applications/` preserves all four original BASIC programs, generated C,
actual WASM commands, build commands, resource/ABI receipts and identity hashes.
The finite and nonterminating graphics fixtures each exist for `wasm32-wasi`
and `wasm32-brickwright`. Their screenshots are retained only alongside a final
passing browser receipt whose source/runtime/application identities agree.
Screenshot RGBA hashes are checked independently during packaging.

`pe/` preserves two original x86/x64 freestanding probes constructed with GCC,
objcopy and the GNU PE linker, plus build commands and hashes. Eight existing
setuptools x86/x64/ARM64 executables supplied independent structural checks;
only their receipts are retained. These checks do not claim Windows execution.

## Prior platform integration, separately qualified

PR #25 passed **all 37 required current-head jobs** at `9aee1da5a16a90a529a41c0752e44c011ae41474` and was integrated
as `319489e7342999bb2afad7742005f55435de5694`. Both trees are `01da6e6f5b5ba67957ae2e2a437d3f7d3b8f9789`. The complete job/step snapshot includes
successful source qualification and actual RP2040 SRAM compilation/execution.
Its intentionally excluded release job is skipped. `ci/` preserves this proof.
That success applies to PR #25; it does not qualify later continuation changes.

PR #26 hosted qualification is **PENDING** at `ce539981c69a147c348d8301bbdaee75f105b8b9`: **36/37** required jobs and **16/16** required named steps passed as observed at `2026-11-30T21:39:09.025Z`. `ci/pr26/` retains the exact-head job/step observations, acceptance evaluation and actual downloaded three-browser artifact. Each browser receipt has 30 passing tests and 112 executions, and every recorded source hash was compared with the PR head's Git blobs. The synthetic merge and tested-head trees agree; its earlier base parent has the same tree as current main. No reviews or review threads were visible. Classic branch protection is not readable by this integration (HTTP 403), so normal server-side review enforcement still applies. This snapshot does not claim that PR #26 was merged or that the new SDL continuation passed its own hosted gate.

The catalog remains **34 canonical compiler targets**: 21 C99 and 13 compact C89
routes. The 14 flash/ROM firmware routes and 18 logical board profiles describe
different contracts. Catalog presence is separate from build, CPU execution,
hosted execution, peripheral support and physical-device validation.

## Remaining boundaries

- Native full SDL packs/launchers remain Linux-specific. macOS and Windows use
  the graphical web pack; native desktop SDL packaging still needs work.
- The live compiled stream is one-way graphics output. Synchronous compiled
  `POINT`/`TINT` readback, interactive keyboard/mouse replies, original timing,
  and compiled `SOUND`/`ENVELOPE` remain separate host/compiler work. Full SDL
  interpreter facilities are not evidence of those compiler capabilities.
- Native Windows ARM64 compiler execution is still unqualified. Portable WASM
  on Windows ARM64 and PE structural checks are separate evidence.
- Linux Playwright WebKit is not a qualification of actual macOS Safari or iOS.
- Board displays/general peripherals and physical flashing/electrical behavior
  remain outside the console/digital-I/O/timing and emulator evidence.
- The new continuation must satisfy its actual current-head hosted gate before
  integration; earlier successful jobs cannot substitute for that gate.

## Verify and reproduce

Run `python3 verify-evidence.py` beside the archive. It verifies the complete
manifest and archive SHA-256 without extracting or executing artifact contents.

From the implementation checkout, regenerate the staged evidence after final
receipts exist:

```sh
python3 .build/stage-sdl-evidence.py --repo . --require-final
python3 .build/final-sdl-evidence-staging/verify-evidence.py
```

The retained `stage-evidence.py` is the same script and accepts `--repo PATH`
and `--output PATH`. It requires Python plus Pillow for pixel verification.
Without `--require-final`, it emits an explicitly incomplete snapshot. With
that flag, any missing, stale, incomplete or failed required browser/local gate
refuses final packaging. Fixed member ordering, zero tar timestamps/owners,
fixed modes and XZ settings make packaging deterministic for identical inputs.

The archive's `source/` snapshot contains build/test scripts and locks. See
`source/SDL-WEB.md`, `source/GRAPHICS.md` and the original commands in retained
build receipts to rebuild/retest. Firefox may require a running graphical/audio
test environment; it must still generate nonzero PCM rather than skip sound.
WebKit's offline policy blocks all HTTP(S)/WebSocket requests while allowing the
document's embedded blob/data resources. No browser assertion is relaxed by
the evidence builder.
