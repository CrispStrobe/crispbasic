# Windows ARM64 SDL and optional macOS distribution hooks

This Priority 10.2 change starts at `f4307b7a44b7e0ec54f5dd2de6c245ded030c56c`
and is reviewed in [PR #31](https://github.com/CrispStrobe/crispbasic/pull/31).
It does not modify the compiler, `package.json`, `PLAN.md` or `COMPILER.md`.

Windows ARM64 has a full SDL target, matching PE validation and an actual
Windows ARM64 hosted execution gate. The source build retains the existing
immutable SDL/font/network dependency closure. LLVM tool selection and the
pinned interpreter's Windows ARM64 SYS argument-bank adaptation are checked
separately from executing the resulting applications.

macOS retains timestamp-free ad-hoc signing by default. Optional Developer ID
signing covers the nested runtime, launcher and completed resource-sealed app.
Runtime-only entitlements preserve MAP_JIT and Intel executable-memory use.
Optional notarization requires an accepted submission, a stapled/validated
ticket, final signature verification, and a metadata-preserving ZIP. The
separate manual workflow uses an ephemeral environment-scoped keychain and
never publishes a release. See [configuration](../../PLATFORM-SUPPORT.md).

## Local results

| Suite | Passed | Skipped | Failed |
| --- | ---: | ---: | ---: |
| `npm test` | 367 | 0 | 0 |
| `npm run test:compiler` | 263 | 36 | 0 |
| Native compiler differential parity | 562 | 0 | 0 |
| WASM compiler differential parity | 516 | 0 | 0 |
| Repository workflow contracts | 26 | 0 | 0 |
| Final signing/packaging focus | 22 | 0 | 0 |

The full repository corpus covers **97 programs**, **332 emissions**,
**56 reviewed refusals**, **156 interpreter executions**, **166 compiled
executions**, and **151 exact comparisons**, with **0 failures**. Its 38
unavailable native pin-reference results remain explicit. An initial run
stopped when the shared workspace filled; the complete successful rerun used
`--work-dir /tmp/crispbasic-desktop-corpus-20261201` and
`--output /tmp/crispbasic-desktop-corpus-20261201.json` with unchanged inputs.

[local-results.json](local-results.json) records the exact source SHA-256
values, compiler identity, interpreter reference hashes, test counts and
archive member digests. [local-evidence.tar.gz](local-evidence.tar.gz) retains
the logs, complete corpus report and reference build receipts. The reused
WASM module and binary hashes and every locked local WASM input were verified
against this branch before running parity; no interpreter rebuild is claimed.

## Remaining qualification

These are Linux-side source, packaging and differential results. They do not
establish native Windows ARM64 execution or native macOS signing execution.
The exact final PR head must pass its hosted SDL jobs, including native source
execution, mixed integer/double native API arguments, inline assembler and
two relocated runs per application. The skipped compiler tests require
separate cross/native-platform toolchains.

No Developer ID credential or Apple notarization submission was used for this
local qualification. Passing ordinary ad-hoc CI validates that default path;
the credentialed manual distribution workflow supplies separate evidence
when configured and explicitly run.
