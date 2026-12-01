# Desktop and graphics continuation qualification

This is a retained **validation branch**, not an integration into `main`.
It combines the independent desktop and graphics PR histories so their shared
package can be checked without modifying the active compiler work.

## First combined snapshot

| Input | Exact revision |
| --- | --- |
| Main | `f4307b7a44b7e0ec54f5dd2de6c245ded030c56c` |
| Desktop PR #31 | `2729aa223b93573189dcfa38771cd47a29907553` |
| Graphics PR #32 | `e4b287844b87578baa01738a19f2034b0e8650f9` |
| Saved combined candidate | `9c533569fa69dfb9800dc096eb9639bd7ac5b3b7` |
| Combined Git tree | `181295e0618ae91400a3927a9e83955ecb0ad12b` |

The two PRs merge without conflicts and have zero changed-path overlap.
`src/compiler/`, `package.json`, `PLAN.md`, and `COMPILER.md` remain identical
to the listed main revision. Draft compiler PR #30 is excluded. Its source
language emitter remains the prerequisite for completing the new graphics
queries as compiled BASIC expressions.

## Executed baseline

All commands ran on Linux x86-64 on 2026-12-01. The JSON manifest retains exact
log hashes, runtime hashes, tool versions, source identity, and skip boundaries.
The compressed archive retains full logs and the full corpus report.

| Command | Passed | Skipped | Failed |
| --- | ---: | ---: | ---: |
| `npm test` | 374 | 0 | 0 |
| `node --test .github/tests/*.test.mjs` | 26 | 0 | 0 |
| `npm run test:sdl-stream` | 24 | 0 | 0 |
| `npm run test:compiled-wasm` | 64 | 0 | 0 |
| `npm run test:compiler` | 265 | 34 | 0 |
| `npm run test:compiler:graphics` with required Emscripten 3.1.64 | 14 | 0 | 0 |
| `npm run test:compiler:parity` | 562 | 0 | 0 |
| `npm run test:compiler:wasm-parity` | 516 | 0 | 0 |

`npm run audit:corpus` prepared 97 programs, produced 332 C emissions, and
completed 151 exact comparisons with zero failures. The full report preserves
the 56 expected refusals and 38 unavailable native pin-reference results;
those are not silently counted as execution passes.

The initial graphics command had no WASI compiler on PATH and skipped eight
checks. A subsequent run explicitly selected the pinned Emscripten 3.1.64,
required the toolchain, and passed all 14 checks. Both logs are retained;
`compiler-graphics-emcc.log` is the actual generated-WASM execution result.
The compiler baseline's 34 skips are unavailable target/platform toolchains.

## Evidence

- [Machine-readable baseline](baseline-results.json)
- [Complete baseline logs and corpus report](baseline-evidence.tar.gz)
- [Desktop PR #31](https://github.com/CrispStrobe/crispbasic/pull/31)
- [Graphics PR #32](https://github.com/CrispStrobe/crispbasic/pull/32)

These results do not establish native Windows ARM64 execution, macOS Developer
ID signing/notarization, or SDL rendering in Chromium, Firefox, and WebKit.
Those remain distinct gates. In particular, generated-WASM host protocol
execution is not a screen/font differential test against the full SDL runtime.

Keep this receipt branch separate from `main`, as with the repository's other
qualification branches. The implementation remains in the reviewed PRs.
