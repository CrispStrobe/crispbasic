# Continued block-IF execution recovery — 2026-12-04

This continuation starts at the exact saved PR #81 head
`d719fac81baf1fae9a06ed9562463e2ab8518062`. Main remains
`7d4e5a5e2db456eb9a9e294c439541b0afc4c173`; #80 is preserved in #81's
ancestry. Intake reread PLAN, the shared and IDE roadmaps, the workflow contract,
the recent PRs and all 169 remote branch heads. The 36 heads outside #81 are
34 evidence/qualification histories and the two preserved historical diagnostic
and superseded matrix-shape lanes. No competing implementation is pending.

## Hosted execution of the saved source

The original [hosted intake](hosted-intake/README.md) records 24/27 selected #81
jobs successful, with the original failing/cancelled logs and their hashes.
Those executions include the final block-header jump guard. The two Windows
compiler jobs expose an actual compact-host byte-stream defect: BASIC emits
CRLF, then the host's default text-mode output adds another CR. All 17 Windows
ARM64 failures and the corresponding Windows x64 failures have that cause.
Expected output bytes remain unchanged.

Intel macOS records a five-second timeout in the ASan/UBSan native-bbcsdl
`dim-string` array-error fixture. It also exceeds the 20-minute overall job
budget. Windows x64 reaches its 15-minute budget before finishing. These are
retained failures; they are not counted as successful qualification.

## Repair

The compact host adapter now checks binary-mode initialization for Windows
stdin, stdout and stderr. Its embedded compiler copy matches the C source.
A strict-C89 executable regression reads and writes every byte from 0 through
255 and checks raw stderr LF, including Ctrl-Z and CR/LF boundaries. This
test is in both existing Windows compiler jobs. The fixed block-IF expectations
still require exact bytes.

The Windows x64 job budget is 30 minutes and the macOS matrix budget is 40
minutes, allowing their growing core/reference suites and artifact upload to
finish. Test timeouts, sanitizer settings, selected checks and the trusted
integration policy are unchanged. The separate macOS test timeout requires
fresh execution; increasing a job budget cannot by itself clear it.

Local Linux checks on the repaired working tree:

- `node --test tests/compiler-windows.test.mjs`: 10 passed, zero skips.
- `node --test .github/tests/*.test.mjs`: 114 passed, zero skips.

The adjacent logs preserve these observations. They do not establish Windows
execution. Fresh native/WASM replay and the complete 27-job current-head and
current-main gate remain required for the repaired composition. The next
compiler slice is SDLIDE's continued inline IF at physical 1880:67;
whole-IDE independent compilation remains unsupported.
