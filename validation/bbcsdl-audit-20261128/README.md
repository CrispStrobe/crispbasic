# BBCSDL compatibility audit and branch reconciliation

This is an incremental audit receipt. The initial state is recorded in
`initial-state.json`; completion results will be added after combined-source
validation. Existing passing suites do not establish full BBCSDL compatibility.

## Scope

Review every initial remote branch and all three PRs. Exercise every tracked
BASIC program plus the exported compiler, interpreter and formatting fixtures
through source preparation, both actual interpreter backends where their host
contracts allow it, and all four independent compiler profiles. Distinguish
generated C, host executable execution, firmware execution, deliberate compiler
refusals and unavailable host facilities.

## Initial findings and reconciliation

- PRs #1 and #2 are already in initial main `15693cec`.
- PR #3's five-fixture CI assertion and its complete hosted evidence are
  incorporated through normal ancestry; all six existing PR/push workflows
  were independently checked as successful.
- The separate MCU evidence branch is incorporated, preserving its archive,
  manifest, firmware, generated C and raw receipts.
- `fix/thorough-audit-remediation` contains useful parser/output/library fixes
  mixed with compiler implementations superseded by the qualified DATA,
  formatting, storage and explicit native-file/continuation refusals. Its
  useful changes are reviewed and reconciled individually.
- `wip/native-file-records-20261128` records a known incompatible native file
  cache experiment. Its implementation must not replace the current explicit
  compiler refusal. Its history and negative evidence remain available.

## Baseline executions

The four initial local suites passed 528 tests with no failures or skips:
166 source/API checks, 55 compiler core checks, 188 restricted WASM checks,
and 119 compiler-versus-WASM differential checks. Complete logs are retained
under `logs/`. The WASM oracle is a downloaded successful hosted build whose
archive, binaries and all nine local build-source fingerprints were verified.
These are fresh test executions using that verified build, not a new local
WASM compilation. Native and composed-source results are recorded separately.

## Reproducibility and environment

Use a writable `TMPDIR` on hosts without `/tmp`. The initial SDK installation
exceeded the workspace capacity; only generated SDK files were removed after
ordinary sandbox execution recovered. The native interpreter builds locally
with NASM 2.16.01; new WASM builds and the complete cross-platform, SDL/browser
and MCU matrix run in hosted Actions. No physical hardware is claimed.

Native standard BASIC libraries now have explicit SHA-256 checks and an exact
census against the pinned upstream tree. Fonts, databases and documentation
continue to be extracted from that same immutable upstream commit, so adding
the library lock does not remove previously available resources.
