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
