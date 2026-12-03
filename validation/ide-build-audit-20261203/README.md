# IDE build and compilation audit — 3 December 2026

This evidence records actual source/build/execution probes. It is separate
from the production branch so later CI receipts do not change the qualified
implementation head. Read [local-results.json](local-results.json) for exact
counts, identities and limitations.

## Observed results

- Fresh Linux x64 headless and full SDL runtimes build successfully.
- The unchanged pinned SDLIDE displays its editor and runs an authored BASIC
  program through its original `-r` path. [SDLIDE-fresh.png](SDLIDE-fresh.png)
  is an actual SDL framebuffer capture, converted losslessly from PPM.
- The child marker is observed. The editor remains open until an intentional
  eight-second timeout (status 124); no clean exit or complete GUI workflow is
  claimed. The runtime dependency prefix is a diagnostic combination of
  locked headers and authenticated prior CI shared libraries, with different
  SDL/TTF versions explicitly retained in its provenance.
- A real child-launch defect reloads the parent under inherited source/cwd
  overrides. The original failing probe, clear-environment control and repaired
  replay are all preserved. The fresh runtime passes all 21 combined SDL
  child/bundle/VDU tests.
- Source tests: 417/417; workflow contracts: 107/107; native compiler parity:
  1,433/1,433. No skips in those suites.
- Full compiler suite: 2,091 passes, 38 explicit toolchain/platform skips and one
  unchanged debug-session failure caused by LeakSanitizer's ptrace restriction.
  Sanitizers remain enabled; hosted qualification is required.
- Static corpus: 97 preparations, 340 emissions, 48 expected refusals and zero
  unexpected failures. No runtime execution is claimed by this static audit.
- [ide-compilation.json](ide-compilation.json) records two unchanged IDEs across
  35 catalog targets plus native binary64: 72 refusals and no emitted C. Both
  interpreter preparations pass. These are first compiler diagnostics, not a
  complete missing-feature inventory or a linked IDE build.

## Contents and provenance

[local-and-pr74-receipts.tar.gz](local-and-pr74-receipts.tar.gz) contains raw
logs, build/input identities, the initial configuration/build failure, actual
GUI probe/capture code, child-launch before/control/after sources and outputs,
and the independent #74 intake/merge review. `receipts/manifest.json` hashes
every included receipt before packaging. The archive contains no upstream
runtime binaries or general IDE/font distribution.

The prior #74 composition completed all 27 selected jobs with 27 exact immutable
checkout proofs, then merged as `a46472e6835824469250a5584f7e8c3cb4f4f70a` with
qualified tree `fca09783f101906497b8fcba89bd6a2c485b688c`. Six missing source refs
were restored at their original heads. API merger identity is `CrispStrobe`;
the merge mechanism is not independently established. These prior successes
do not qualify the changed IDE sources in #76.

[SHA256SUMS](SHA256SUMS) covers each top-level evidence payload. Logs retain
local paths and original failed attempts; successes are not substituted for
those failures. Full IDE assets, editing/file/menu interactions, normal exit,
installed relocation, every desktop IDE host, browser IDE behavior and durable
public releases remain outside this local result.
