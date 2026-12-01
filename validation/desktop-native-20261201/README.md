# Hosted native SDL qualification — 1 December 2026

This archival branch preserves compact, independently checked native receipts
from [SDL workflow 46704214084](https://github.com/CrispStrobe/crispbasic/actions/runs/46704214084).
It must not be merged as implementation work.

The tested GitHub pull-request merge is
`6a7bfce21d9554b93d31516a55452018251fc5ea`, combining desktop PR #31 head
`5fb8ea98b6b8a21ecbe4375e7f61ae5c7c19a489` with base
`f835e719ca5ee2c7172282a8a498fa6426acf119`. This includes the previously merged
compiler PR #30 and allocation-test repair #35. The later compiler graphics
emitter #34 and graphics-host PR #32 are outside this exact execution snapshot.

## Independently verified native artifacts

| Actual hosted platform | Artifact ID | Direct cases | Relocated executions | Result |
| --- | ---: | ---: | ---: | --- |
| Windows ARM64 | 15518303716 | 10 | 20 | Passed |
| Windows x64 | 15523281686 | 10 | 20 | Passed |
| macOS x64 | 15522690370 | 10 | 20 | Passed |
| macOS ARM64 | 15526518283 | 10 | 20 | Passed |

Each platform uses the same ten scenarios: graphics/readback, sound queues,
native APIs, mixed integer/floating SYS arguments, binary VDU output, mouse,
ON ERROR, resources/caller working directory, explicit exit status, and inline
assembly. Every scenario runs directly once and from a relocated bundle twice.
The exit-code fixture intentionally returns 7; all other fixtures return 0.
All eighty retained relocated stderr streams are empty. Counts overlap the
hosted workflow and must not be added as another test suite.

`verification.json` binds each original archive to the GitHub-advertised SHA-256,
its artifact identifier and byte size. `verify-artifacts.py` verified archive
CRC integrity, all 94 recorded source fingerprints against the exact tested Git
commit, all 24 runtime files, the launcher, and the sample bundle. It also checked
every retained output/exit receipt. Windows checkout fingerprints contain CRLF;
macOS fingerprints contain LF. This difference is checked explicitly against
Git contents, rather than incorrectly reporting source drift.

The original `results.json` and `runtime.json` are retained unmodified, together
with every relocated stdout/stderr stream. The runtime receipts confirm native
hosts and `crossCompiled: false`. Binaries are available in the linked hosted
artifacts subject to their stated expiration dates; this compact evidence
branch intentionally retains receipts and exact output bytes rather than the
multi-megabyte runtime archives.

To repeat the independent archive inspection, download the named artifacts,
retain their exact original ZIP bytes under the filenames used by the verifier,
and run:

```sh
python3 validation/desktop-native-20261201/verify-artifacts.py --archives /path/to/archives
```

## Completed hosted gate and qualification boundary

The original `workflow-snapshot.json`, preserved at evidence commit `9228e2fc`,
records three completed native desktop artifacts while macOS ARM64 was queued.
The later `workflow-completion.json` records all eight SDL jobs succeeding,
including macOS ARM64 job `142845745127`. Its newly available artifact
`15526518283` was independently checked to the same standard as the first three:
archive digest and CRCs, all 94 source fingerprints, 24 runtime files, launcher,
sample bundle, ten native scenarios and twenty relocated executions. Its host
receipt confirms `darwin`/`arm64`, `crossCompiled: false`, and empty stderr.

This completion establishes all four desktop hosts, Linux x64 and ARM64,
ARMv7 through QEMU, and the three-engine offline/browser SDL job for the exact
tested merge `6a7bfce2`. The separate native/WASM runtime workflow and later
combined-source qualification have their own results and are not implied by
this SDL success. The implementation PR has not been advanced by these
archival evidence commits.

Both macOS CPUs establish the default ad-hoc resource seal and exported archive
verification exercised by the hosted verifier. No Developer ID credentials,
Apple notarization submission, physical audio output or human input device were
used or claimed by this qualification. Software rendering and dummy audio
exercise graphics/readback and sound queues.
