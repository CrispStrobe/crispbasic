# Browser and compiled-WASM platform continuation

## Reconciled starting point

This work starts at `9aee1da5a16a90a529a41c0752e44c011ae41474`, the latest
combined PR #25 candidate, including its Windows notice-byte repair. It
preserves the scalar RETURN, shared graphics, platform validation and CI
changes from PRs #20, #21, #23 and #24. The initial fetch and branch ancestry
are recorded in `initial-branches.json`: 46 of 54 remote tips are ancestors;
the eight other tips add only historical files under `validation/`.
Those evidence branches remain intact. There is no `master` branch.

The existing conditional integration task continues to qualify PR #25.
Its pending jobs are not treated as passing results. This continuation uses
a separate descendant branch so that qualification of the preceding work
can finish independently.

## Concrete gaps addressed by this continuation

- Share compiler target metadata with browser callers and expose the existing
  BASIC-to-C compiler for all 34 canonical application routes.
- Supply a production, browser-safe host for generated `wasm32-wasi` and
  `wasm32-brickwright` applications, retaining Node WASI as an independent
  execution reference.
- Execute compiled applications in disposable browser and Node workers so
  deadlines and cancellation also terminate loops without host calls.
- Exercise every one of the 18 logical board profiles in actual WASM, with
  independently anchored pin IDs, byte output and digital/timing traces.
- Require real generated applications and browser execution in the selected
  qualification workflows, and preserve the results and reproduction commands.

All 34 pinned application targets already have compiler routes. Browser C
generation does not provide in-browser GCC, SDK, ACK, SDCC, cc65 or FCC builds.
Final MCU and historical-system artifacts still use their documented tools.
Logical GPIO execution does not constitute CPU emulation, circuit physics or
physical-board testing. Existing language profiles and resource limits apply.

## Qualification status

Implementation and new qualification are in progress. This checkpoint makes
no claim that new application-host tests or the preceding full platform
workflows have passed. Final evidence will identify tested source revisions,
actual build/execution results, and remaining hosted gates.
