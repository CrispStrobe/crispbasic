# Changelog

All notable changes to CrispBASIC are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project tracks qualified supplier revisions and explicit platform/target
evidence rather than unverified feature claims; see [PLATFORM-SUPPORT.md](PLATFORM-SUPPORT.md)
and [VALIDATION.md](VALIDATION.md) for the exact scope of each gate.

## [Unreleased]

### Added — Independent C99 & Compact C89 Compiler
- **`PRINT` tabulation and spacing**: `SPC(n)`, `TAB(x)`, and `TAB(x, y)` with
  exact column tracking, `WIDTH` wrapping, `COUNT`, and `~` hex-mode parity
  across native, binary64, and compact C89 profiles.
- **`PRIVATE` static-local variables**: persistent per-procedure scalar and
  array bindings inside `DEF PROC`/`DEF FN` with exact BBCSDL dynamic-scope
  save/restore and recursion semantics.
- **Single-line `DEF FN` placement**: pass-through execution for single-line
  `DEF FNname(...) = expr` definitions and unconditional `ERROR` termination,
  while preserving strict `definition-fallthrough` refusal for multiline `DEF`.
- **Intra-frame line control flow**: `GOTO`, `GOSUB`/`RETURN`, and computed
  `ON expr GOTO` / `GOSUB` / `PROC` (with `ELSE` fallback and exact `ERR 38` /
  `ERR 40` / `ERR 41` diagnostics) in C99 and static-target compact C89.
- **User-defined structures and structure arrays**: `DIM s{...}`, prototype
  `DIM inst{} = Proto{}`, inline/prototype 1D/ND structure arrays `items{(i)}`,
  nested sub-structures, array members, whole-structure copy/`SWAP`, `LOCAL` and
  `PRIVATE` structure bindings, whole structure-array parameters `s{()}`,
  `DIM(s{()})` / `DIM(s{()}, d)` queries, and `LOCAL s{()}` (while keeping raw
  `DIM(s{})` memory-layout queries strictly refused with `forbidden-feature`).
- **Whole-array expressions, matrix dot product, and `RETURN` arrays**: staged
  whole-array copies, element-wise arithmetic, compound assignments, `MOD(arr())`,
  matrix dot product `C() = A() . B()` (with element-count destination storage
  and post-sum conversion matching BBCSDL), and `DEF PROCp(RETURN arr())`.
- **Scoped error trapping**: `ON ERROR`, `ON ERROR LOCAL`, `ON ERROR OFF`,
  `RESTORE ERROR`, `ERR`, `ERL`, `REPORT`, and `REPORT$` with leak-free dynamic
  scope and `GOSUB` unwinding under ASan/UBSan.
- **Multi-segment `INPUT` prompts and continued `DIM` lines**: multiple embedded
  prompt strings and `'` newlines in `INPUT` / `INPUT LINE`, plus conventional
  paired backslash continuations (`\`) in `DIM` array and structure declarations.
- **Opt-in native byte-stream file I/O (`--allow-file-io`)**: explicit opt-in on
  `native` for `OPENIN`, `OPENOUT`, `OPENUP`, `CLOSE#`, `BGET#`, `BPUT#`,
  `GET$#`, `EOF#`, `EXT#`, and `PTR#` (preserving default `unsupported-file-io`
  refusal and keeping `PRINT#`/`INPUT#` refused).

### Added — Compiled Graphics, Desktop Packaging & CI Qualification
- **Compiled graphics ABI revision-2 queries**: `POS`, `VPOS`, `GET(x, y)`,
  `GET$(x, y)`, and `WIDTH(string$)` verified across Chromium, Firefox, and
  WebKit against full SDL BASIC for both `wasm32-wasi` and `wasm32-brickwright`.
- **Opt-in native compiled SDL graphics (`--allow-native-graphics`)**: C99 pipe
  bridge and pinned SDL host runner (`src/compiled-native-graphics-host.mjs`,
  `src/native-sdl-graphics.mjs`) qualified on Linux x64/ARM64 and macOS x64/ARM64
  (preserving default `unsupported-graphics-target` refusal).
- **Windows ARM64 SDL & optional macOS signing hooks**: native `windows-arm64`
  full SDL bundle build/PE-validation/execution route and opt-in macOS
  Developer ID signing/notarization configuration hooks (`scripts/build-sdl-desktop.mjs`,
  `.github/workflows/sdl-macos-distribution.yml`), keeping ad-hoc signing as the
  deterministic CI default.
- **Hardened automatic integration**: `.github/workflows/auto-merge.yml` and
  `.github/scripts/auto-merge.mjs` enforcing complete current-head qualification
  across selected CI tiers before merging to `main`.

### Qualification Milestone (`944b88cc` / `7039cfc`)
- All Priorities 1–10 in [PLAN.md](PLAN.md) completed and verified across all
  26 required hosted jobs (native x64/ARM64, WASM, Windows x64/ARM64, macOS
  x64/ARM64, ARM CPU emulation, Chromium/Firefox/WebKit SDL graphics, and
  portable/compact compiler suites).
- All 34 registered compiler targets covered by automated artifact-build gates
  (68 unchanged-original builds including Pico flash and all 7 SDK boards).
