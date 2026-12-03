# Present-null array binding follow-through — 2026-12-03

## Preserved baseline

The repository intake starts from actual main
`d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`. PR #68 remains a separate candidate
at `66702a9752eaadaca0d5d6897bb91c6982ac85bc`, with its existing hosted gate in
progress. PR #69 independently addresses standalone Wasm error handlers.

This bounded continuation starts from #68 so its scalar-call cleanup is
preserved. The 29-program baseline in `fixtures.json` and
`baseline-results.json` replays the six safe original null-binding SWAP/dot
sources from #67's independent review, plus value/type/identity/continuation
companions. Both pinned reference interpreters complete all 29 programs with
matching output. The two generated profiles reproduce the documented gaps.
Three programs using `%%` retain the existing binary64 `target-precision`
refusal; they are evidence, not successful binary64 executions.

The originals are copied without source changes from
`validation/array-data-errors-20261203/independent-review/array-name-extra.json`
on the preserved #67 evidence branch. The right-null dot sources that crash
the native interpreter are deliberately outside the successful anchor set.

`reused-oracles.json` verifies the reused native executable digest, both WASM
module/binary digests, and all ten local WASM build input fingerprints against
the existing build receipt. No interpreter input or lockfile is changed.

To reproduce using a checkout with the corresponding native and WASM builds:

```sh
node probe.mjs /path/to/checkout fixtures.json /tmp/null-array-baseline
```

The script preserves sources and actual outputs, exits, refusals and errors.
Its generated translation units and executables are intermediate files; the
durable record contains the script, exact source corpus and execution results.
This initial baseline is not a qualification claim for new implementation.

## Reviewed integration checkpoint

[PR #70](https://github.com/CrispStrobe/crispbasic/pull/70) preserves #68 and
#69 with the null-binding correction at remote commit
`47be323222056a31318ad55e1043de703ad9e3d0`, tree
`1d199b5e3debb8d30513c80ffd6c553915d1d06e`. The corresponding local execution
commit `d48f70ae4df77c8e8032095d5f5dac97247afa36` has exactly that tree.
Remote checkpoints `2f872c8` and `9a2d36f` preserve the initial correction and
the independently reviewed marker restriction; `db2c80b` preserves the Wasm
follow-through with original #69 as its parent. All original source refs remain
separate. PR #70 remains on hold pending its complete hosted gate.

The implementation adds 39 fixed programs. The six safe original sources are
unchanged. Independent review caught the initial dot helper's overbroad
handling of bare LOCAL markers; the correction changes only present-null
bindings, preserving both the LOCAL marker's earlier error and left-close
cursor. PRIVATE-empty and RETURN-created bindings have separate successful
reference anchors. The native-crashing LOCAL probe in `extra-results.json` and
`array-review/null-kinds-results.json` remains diagnostic evidence.

The initial extended compact-target assertion expected the wrong refusal
precedence for two newly added programs. The unchanged programs actually fail
at their static negative bound or PROC definition during compact discovery.
The final assertion preserves those exact codes and source coordinates. The
failed `focused-final.log`, `focused-corrected.log` and `marker-target-tests.log`
are retained; `marker-target-tests-corrected.log` records the successful repair.
No earlier refusal assertion or BASIC source was weakened or replaced.

### Independent reviews and fresh Wasm execution

- `scalar-review/` reproduces #68's original 10-to-58 allocation growth and
  verifies its 8-to-8 plateau. It also retains the separate ordinary-scalar-call
  leak (4-to-76) on both parent and candidate, now explicitly recorded in PLAN.
- `array-review/` preserves independent type, value, alias, ownership and
  continuation probes, including the initial review finding and corrected
  marker replay. Its two binary64 `%%` refusals are recorded as refusals, not
  executions.
- `wasm-review/` preserves the original unsupported `env.invoke_v` baseline,
  reference output, initial production-host validation and failed local browser
  startup. Emscripten 4.0.23 is the local toolchain; 3.1.64 is not locally
  qualified.
- `combined-wasm/` records 30 fresh application builds on the exact combined
  tree, 120 production direct/worker executions, 12 independent Node-WASI runs,
  and all 18 logical board profiles. Source fingerprints remain unchanged
  throughout execution.

The sanitizer diagnostics use address/undefined checks plus independent live
allocation counters, with leak detection disabled where explicitly recorded.
They do not replace the unchanged full-strength hosted LeakSanitizer gate.

### Intake and #68 monitoring

`intake-and-pr68-monitor.tar.gz` preserves all 38 original intake/monitor files,
including the recursive SHA-256 manifest, 145 branch heads, full raw API
snapshots, the unchanged trusted-main qualification policy and nine immutable
checkout proofs. Extract with `tar -xzf intake-and-pr68-monitor.tar.gz` and
follow `intake/README.md` and `intake/monitor/README.md`; the top-level README
copies are provided for direct review.

At the last captured #68 observation (2026-12-03 06:39:20 UTC), nine of its
26 required jobs had passed, two were running, six queued and nine dependent
jobs not yet created. Native x64 and ARM64 both passed all 1,308 compiler tests
with the 35 existing platform/tool skips, 1,280 native parity checks without
skips, and the full-strength sanitizer test. No failure or independent veto
was observed; hold and incomplete qualification remained. This snapshot does
not establish later PR or merge status.
