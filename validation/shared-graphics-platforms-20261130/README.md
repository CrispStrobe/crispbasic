# Shared graphics and platform continuation — 2026-11-30

## Reconciled inputs

- Current `main`: `8af52a67524596802db824879ae67835430a4e64`, including merged
  array-reference work (#19) and the newer board catalog identity (#22).
- Pending scalar RETURN implementation (#20):
  `2de9f164755f9e283a6bef4bc0dbaef3fdca2905`, preserved as a merge parent.
- The public scalar RETURN evidence remains in #21 and its companion corpus
  in `CrispStrobe/bbcbasic` #7. Their integration order remains #20, corpus #7,
  then #21 after applicable checks pass. No frozen source head was rewritten.
- No separate open graphics/platform implementation PR existed in the initial
  48-branch inventory. This continuation is public PR #23.

## Implementation

- Compile `COLOUR`/`COLOR` text-colour and palette forms with source-order
  evaluation, conversions before emission and exact byte narrowing.
- Add `bundleVDU` and `render` for finite raw-byte replay through existing
  full native/web SDL hosts. Embedded stream/reader identity receipts and
  existing notices remain available. The compiler's original BASIC program
  is not rerun in the viewer.
- Repair Windows native executable staging, binary standard streams,
  monotonic `TIME` and produced-PE validation. Add actual Windows x64 compiler
  execution against the independent pinned WASM interpreter.
- Integrate the API, CLI, tests, example and explicit graphics/platform support
  documentation. Native macOS/Windows SDL ports and live compiler graphics
  queries remain separate work.

## Local execution checkpoints

The first colour checkpoint passed 31 focused tests against pinned native
and WASM interpreters. The combined colour/Windows unit execution passed
35 tests with zero failures or skips. The initial replay execution passed
six core/API/CLI tests and five actual native SDL tests.

The full SDL browser checkpoint passed 15 tests with zero failures or skips.
It compared 144 independently compiled output bytes to full interpreter
source execution and replayed them offline. All 640 × 512 RGBA pixels and
fixed black/red/green/blue anchors matched. The raster SHA-256 was
`b1113a1b0a01df2931e0653138c9669c25b2955153fed85306faa58006ab6b86`.
The hold test remained running after replay, accepted a key, and completed
without added output bytes.

The browser runtime was reused from an earlier saved full SDL bundle. All
19 runtime/notice files and all six current local build inputs matched the
original receipt; locked upstream source hashes also matched. This was a
fresh browser execution of a verified existing runtime, not a claimed fresh
runtime build. The full hosted SDL workflow rebuilds the selected source.

## Qualification and integration status

This is an incremental record. Complete local regression results, runtime
provenance and exact hosted workflow identities are added after final source
review. Actual Windows x64 execution is a required hosted gate; Linux tests
and source inspection do not establish that result.

The repository has `main` and no `master` branch. Its native GitHub auto-merge
setting was disabled at initial inspection. Integration must retain current
main, use the expected reviewed head and wait for all applicable checks.
Skipped conditional release jobs are not execution passes. Physical boards
and physical keyboard/mouse/speaker devices were not exercised here.
