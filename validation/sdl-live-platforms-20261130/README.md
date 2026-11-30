# Shared live SDL and platform continuation

## Reconciled starting point

Work starts at PR #26, `ce539981c69a147c348d8301bbdaee75f105b8b9`,
which contains PR #25 and the prior scalar RETURN, shared SDL replay,
Windows/WASM, target qualification, and GPIO pin changes. All 55 observed
remote branch tips were compared before implementation. The eight remaining
divergent branches retain historical qualification evidence, not newer
implementation. Main was `73ba4b79b676aa1285d38446b62cadff8c2d8be7`.

No PLAN.md or ROADMAP.md exists at that revision. The outstanding work is
listed in PLATFORM-SUPPORT.md. This continuation preserves the separate
qualification of the existing PRs by using a new branch above PR #26.

## Intended increment

- Expose a live byte stream to the existing full SDL web renderer so compiled
  applications and other VDU producers can display output before they finish.
  Keep the actual BBCSDL decoder, and make buffering, lifecycle and the limits
  of a one-way graphics stream explicit.
- Use the existing shell-free toolchain resolver for the SDL web builder's
  Emscripten SDK commands and qualify full SDL in additional browser engines.
- Tighten Windows executable checks to require a real, file-backed executable
  entry point, with malformed-image rejection and valid-image tests.

Implementation and qualification results will be added in subsequent commits.
This planning checkpoint makes no new platform or graphics support claim.

## Existing integration state

At reconciliation, PR #25 had 31 of 37 required current-head jobs successful
and six queued, with no executed failure. PR #26 had eight unique required
jobs successful, with the remaining jobs queued or awaiting dependencies.
Native auto-merge is disabled in this repository. No merge is performed by
this checkpoint; queued, skipped, cancelled and older-head jobs do not qualify
the new implementation.

The 34 compiler targets, 14 flash/ROM firmware routes, and 18 logical board
profiles describe different contracts. Full BBC BASIC semantics, native SDL
packages on macOS/Windows, synchronous compiled graphics queries, general
board displays/peripherals and physical-device validation are not implied by
those counts.
