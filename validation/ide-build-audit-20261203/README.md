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

## Follow-up verification

The production candidate advanced to `ec49f4bf516b163bdd87176fa7dba2d7b02853db`
only to receive C pointer results at the ARMv7 target width in the new test.
The original ARMv7 hosted job had passed; this removes an unspecified ABI
dependency without claiming an observed failure. See
[qualification-revision.json](qualification-revision.json) and
[followup-findings.tar.gz](followup-findings.tar.gz), which also retain the
unchanged chooser's pre-existing quoted-byte transport refusal and raw-runtime
comparison. The new candidate requires a fresh complete hosted gate.

[ide-output-observation.json](ide-output-observation.json) verifies that the
original Run probe's standalone child PRINT marker starts the captured stream;
the later editor-rendered source text is a separate occurrence.

[minimal-startup.json](minimal-startup.json) and
[minimal-startup-receipts.tar.gz](minimal-startup-receipts.tar.gz) replay the
guide using exactly six startup libraries, two fonts, three editor/toolbar
files and the keyword file in an isolated runtime. Editor startup/status
rendering succeeds without a BASIC/runtime error. The only stderr is npm's
inherited proxy-configuration warning. The six-second observation is stopped
by signal; it is not a normal-exit or full-GUI result. The archive excludes
runtime binaries, fonts, BASIC assets and preference files.

[sdlide-asset-inventory.tar.gz](sdlide-asset-inventory.tar.gz) maps 27 pinned
upstream files, direct/selected transitive references, optional features and
dynamic names. It is an audit inventory, not release/license clearance. The
optional Search helper assumes the runtime-relative examples/tools layout and
has a statically identified executable-prefix quoting risk. The source's old
packaging comments contain case-mismatched and missing files and cannot serve
as a release manifest. No helper execution or compiler implementation reading
is claimed by this inventory.

## Hosted qualification checkpoint — 14:12:21 UTC

[hosted-current-qualification.md](hosted-current-qualification.md) and its
[JSON receipt](hosted-current-qualification.json) record the exact final code
head `ec49f4bf516b163bdd87176fa7dba2d7b02853db`, base
`a46472e6835824469250a5584f7e8c3cb4f4f70a`, test merge
`f91463bd505f7230747bd09e74a6fd16388384fd`, and tree
`22fb7cd70b9c4acd673e60600a9b1891123195ac`.

At that snapshot, **10 of 26 selected jobs pass**, with all ten immutable
first-checkout proofs verified. Two jobs are running, five have no assigned
runner, and nine depend on WASM. There are no executed failures or review/status
vetoes. This is **incomplete qualification** and is not a merged-PR claim.

[hosted-qualification-receipts.tar.gz](hosted-qualification-receipts.tar.gz)
preserves the 103-file PR74/PR76 audit, including superseded attempts, exact
checkout excerpts, successful job logs, queue observations and the trusted
policy. No earlier-head success is substituted for the current gate.

Implementation and review are complete. The temporary manual hold was removed
and the proven trusted default-branch merge job was requested again. Its
second attempt was pending at this checkpoint. The unchanged repository policy
requires the entire current-head/current-base gate, applicable reviews/statuses
and a clean merge before integration. Future workflow completions invoke that
same policy; this receipt does not forecast their outcomes.

The evidence commit also preserves the final code head as an explicit parent,
so its source history remains reachable even if GitHub later deletes the PR
branch after integration.

## Later SDL/platform observation — 14:22:08 UTC

[latest-status.json](latest-status.json) records successful completion of all
eight SDL jobs on the final source head: Linux x64, ARM64 and ARMv7, macOS x64
and ARM64, Windows x64 and ARM64, and the offline HTML/browser target. These
are graphical host/bundle/regression results, not full IDE GUI qualification.

The last complete status-only job snapshot at 14:18:12 UTC reports 13 of 26
required jobs passed and 13 queued, with no failures. The broader PR gate is
still incomplete and PR76 remains open. The ten-proof archive above retains
its original timestamp and scope. The additional raw observation is preserved
as [hosted-post-freeze.json.gz](hosted-post-freeze.json.gz).

The requested trusted retry's second attempt was cancelled before any job
existed; no policy execution failed. New automatic invocations exist, and
integration remains subject to the unchanged complete gate. No later merge
or successful policy execution is claimed here.
