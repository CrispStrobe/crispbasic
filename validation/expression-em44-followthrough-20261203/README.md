# Expression ownership and EM44 follow-through — 2026-12-03

This initial evidence checkpoint records the preserved PR/branch intake, a
bounded expression-ownership correction, the separately reviewed EM44 image
and output-publication repair, and the completed local checks available at
capture. It does **not** establish complete hosted qualification, a merge to
main, a release, a downstream repin, or a deployed editor.

## Source and publication identities

The intake main is `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`. The expression
baseline is PR #72, `922e49eda9bb80baedc3c45d9f947145b1ef601d`. The intake
retains #68–#72 through their existing ancestry and composes the newer compact
EM44 pilot from #73 rather than independently recreating those changes.

| Local checkpoint | Published checkpoint | Scope |
| --- | --- | --- |
| `75beb12d` | `751d2c76` | Expression operand staging and caught integer-conversion type identity |
| `7f0e2b4e` | `e966b2d8` | Initial 33 expression fixtures and ownership checks |
| `56148117` | `127ba538` | Conservative numeric guard selection and four FN inference controls |
| `e6ff4984` | `87fb34f0` | EM44 complete-image validation and paired-output rollback |
| `5988a709` | `4ec63727` | Complete composed implementation and test registration |

[publication.json](publication.json) contains every full SHA and verifies equal
Git trees for each local/published pair. Git Data API publication changed the
commit identities, not their trees. The complete local qualification source
has tree `bec644b2c18a620e3fceaa6e222e18dc9525158c`.

The current implementation candidate is
`589d3ceac6b5caa6605291a89ba2f05aac608029`, tree
`774c33cde4cd2d0d7e9cb741b6e75226e1ee0245`. It merges actual main
`929b813348cb180917da95a5babfbf533310119c` into the previous reviewed candidate
`8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5`, preserving that exact content tree.
The ordered candidate parents are `[8d834b1, 929b8133]`; no source, test,
workflow, documentation or other file changes in this refresh. Its differences from
`4ec63727` are restricted to eight Markdown files, listed exactly in
`publication.json`; production, test and workflow bytes are unchanged.
The prior documentation checkpoint `25f888b`, tree `4230528c`, changed four
Markdown files. Six later Markdown files correct target-count documentation,
with two overlapping those first four. [The qualification input manifest](local/qualification-source.json)
binds the implementation and test bytes. The independent review separately
checks the final candidate's compiler hashes against its frozen expression
checkpoint in [source-identities.json](independent-review/source-identities.json).

## Exact expression counterexample and correction

[The original source](expression/inside-argument-expression-residual.bas) is
preserved byte-for-byte, with SHA-256
`fa4a83d323778f6f83d8b4477352c8c14c8723d4e65a559cc6d0159d69c24429`.
Its failing expression is `PROCtake(STRING$(128,"x")+FNfail$)` inside a repeated
LOCAL error handler. Both native and WASM BBCSDL complete with `done\r\n`.

| Generated profile | Baseline allocations, one / 25 failures | Final repair allocations, one / 25 |
| --- | ---: | ---: |
| `native-bbcsdl` | 2 / 26 | 1 / 1 |
| `binary64` | 2 / 26 | 1 / 1 |

[Baseline](expression/baseline.json) and
[final replay](expression/candidate-final.json) preserve source, output,
status and independent allocation counts. The remaining allocation is the
last error report. Earlier binary operands and multi-argument string-builtin
values now join the existing pending-cleanup chain until the operation
consumes them successfully. Nested LOCAL handlers preserve outer values;
outward errors and rethrows release the abandoned values. Successful calls
unlink their records without releasing the already-consumed inputs.

Existing FN result inference suppresses binary guards only when **both**
operands have the exact numeric result mask. Unknown/no-result and mixed
masks remain guarded. This preserves the numeric path's stack and emitted
body. All 37 final fixtures have independent native and WASM anchors:
**74 completed reference executions**, recorded in
[oracles.json](expression/oracles.json).

Adjacent original probes exposed an older integer-conversion diagnostic:
`number required` reached the generic error 255 mapping. The narrow mapping
correction produces BBC error **6 / Type mismatch**, preserving conversion
order, skipped later effects and continued BASIC error locations. Unhandled
runtime diagnostics are unchanged.

Raw generated C is **not globally byte-identical**: the shared trapped-error
mapping line intentionally changes. The 60 nontrapping corpus/profile
comparisons and eight trapping numeric controls have identical generated C
and source maps after normalizing only that recorded line. Their full hashes
and the exact normalization are retained in
[nontrapping-identity.json](expression/nontrapping-identity.json) and
[numeric-identity.json](expression/numeric-identity.json). The independent
numeric control also covers native, WASM and Arduino Uno emission; this is
emission evidence, not new device execution.

## Independent ownership review and remaining defects

[The independent review](independent-review/README.md) contains eight
additional in-scope programs, 32 O2 ASan/UBSan executions, exact reference
comparisons, 1/1 allocation counts and empty pending chains. Its three
additional residual probes contribute 24 sanitized baseline/candidate runs.
All original BASIC programs, both executed runner scripts, the interrupted
trace, resumed records and complete results are retained.

The review found no new double release or pending-chain lifetime defect in
the guarded paths. It also preserves older consumer leaks outside this
bounded correction:

- A single-argument `ABS(STRING$(128,"x"))` rejection retains 2 / 26
  allocations before and after the patch in both profiles. Its independent
  [original source](expression/single-builtin-argument-residual.bas),
  [baseline](expression/single-builtin-baseline.json) and
  [candidate](expression/single-builtin-candidate.json) remain intact.
- Unary rejection inside a larger expression improves from 3 / 51 to 2 / 26
  because the outer operand is released; the unary consumer still retains
  its own rejected string.
- Single-argument CHR$ conversion and numeric assignment of an owned FN
  string result retain their older 2 / 26 allocation growth.

These observations prevent a general claim that all expression or runtime
ownership paths are leak-free. No failed original was converted into a
successful ownership anchor by changing its source or expected outcome.

## EM44 repair and actual execution

The [original failing controls](em44/crispbasic-em44-original-failures.tap)
retain the accepted truncated image and output-preservation failures that
motivated hardening. The repair validates complete EM44 sections, unresolved
references, versions/reserved fields, text/procedure bounds and initializer
records; it bounds repeated data without allocating the expanded image.

Publication validates staged image and exported-EM companions before
replacing either old output. Direct, symbolic-link and hard-link aliases to
source files are refused before provider execution. Directory destinations,
provider/link failures, malformed images and a forced primary-image rename
failure preserve or restore the original pair and file modes.

[The repaired live run](em44/crispbasic-em44-repaired-live.tap) and
[the root composed replay](local/em44-final.tap) each pass **17 tests with no
skips**. Six unchanged programs execute through host compact C, exported EM
assembled/linked/run through `em_int`, and the same exported EM linked to
Linux386 and run under qemu-i386. Earlier tests without the installed provider
explicitly skipped the live case; those receipts are preserved separately and
are not counted as executions.

The exact ACK pin is `13eee468bcae3f8374efb3413ed8f4cd4b340a1b`.
[Reference preparation](references/README.md) and
[ACK build provenance](references/ack-em-build-provenance.json) preserve the
installed-file identities, prerequisite adjustments and all failed installer
attempts. This establishes the bounded local compact pilot, not rich BBC
BASIC EM support, EM22, browser delivery, native 64-bit support, physical
hardware qualification or the complete hosted platform gate.

## Completed local checks at this capture

Counts overlap; do not add them into a single total. The complete source
manifest names local `5988a709` / published `4ec63727`; final candidate
`589d3cea` differs only in the eight documented Markdown files. The
current-base merge preserves every byte of the preceding `8d834b1` tree. The vendor
export explicitly identifies the preceding documentation tree `4230528c`;
it is not relabeled as an exact-byte export of tree `774c33cd`.

| Check | Recorded result and scope |
| --- | --- |
| Final expression core registration | 129 tests, all 129 recorded successful inside the complete compiler log |
| Full compiler suite | 1,929 tests: **1,889 passed, 38 explicit skips, two failures**; complete original log retained |
| Debugger transcript targeted replay | The unchanged originally failing test passes **1/1**; no assertion or budget was changed |
| Native interpreter/compiler differential replay | **1,397 / 1,397**, zero skips |
| WASM-reference/compiler differential replay | **1,288 / 1,288**, zero skips; host-generated C compared with the WASM interpreter, not every generated WASM artifact |
| Source/package replay | **402 / 402**, zero skips |
| Workflow contracts | **107 / 107**, zero skips |
| Exact consumer export | **899 files** verified at tree `4230528c`; exported source suite **402 / 402** |
| EM44 local live gate | **17 / 17**, zero skips |
| Repository execution corpus | **97 programs**, 340 emissions, 48 reviewed refusals, 156 interpreter runs, **170 compiled runs / 154 exact comparisons**, zero unexpected failures; 38 unavailable native pin references remain explicit |

The two complete-compiler failures are the debugger transcript mismatch and
the unchanged full-strength LeakSanitizer failure under this execution host's
ptrace environment. The first now has a successful unchanged targeted
replay; the original failure remains preserved. The local LeakSanitizer
failure is not treated as qualification. The new ownership diagnostics use
ASan/UBSan with leak detection disabled plus independent allocation counting;
they do not replace the required unmodified hosted sanitizer gate.

The first source/native/WASM attempts are retained under `local/interrupted/`
as **incomplete original attempts**, not passing totals. Native terminated
with exit 7; WASM ended with exit 1 without a footer; the stalled source chain
was cancelled with exit 130. The independent review records a contemporaneous
shared `ENOSPC` failure. This does not establish an assertion diagnosis for
each truncated log. Completed unchanged retries have their own receipts.
The completed WASM replay and repository corpus receipts were added in the
follow-up checkpoint after their successful processes ended; their final
results appear separately in the table above.

The implementation lane also retains earlier focused/draft attempts and
intermediate fixture counts. `core-first.log.gz` includes draft probe issues;
`core-final.log` predates the appended alias/inference controls. These are
historical development records. The complete composed compiler log is the
source for all 129 final registered core successes.

## Historical intake and bounded hosted qualification checkpoints

[The read-only intake report](intake/README.md), raw job logs, full metadata,
[checkout proofs](intake/checkout-proofs.json) and remote head inventory are
preserved. At intake #72 had 14 of its 26 required jobs successful, with
immutable checkout evidence for test merge `9744f3b6`; other required jobs
were queued or absent. #73's compact lane did not substitute for the required
compiler qualification. Neither state qualifies this newly composed head.

The original PR #70 Linux SDL failure remains undiagnosed. The unchanged
fixture later passed in #72; that execution is retained without relabeling
it a diagnosis or claiming the earlier issue fixed. All required selected
jobs must qualify the exact current candidate and main base before merge.
### PR #74 checkpoint at 09:46:16 UTC

[The preserved hosted review](hosted-final/README.md) records **0 / 27 required
jobs successful** for frozen candidate
`8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5`. Eighteen required jobs were queued;
nine dependent jobs were not created. All five selected workflows were
queued, and the PR remained held. The selected scope is the 26 compiler jobs
plus the compact gate. No queued check is counted as executed qualification.

At that precise checkpoint, actual main was `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`
and raw test merge `2622bdf8aac2ea13b5a3b40421bfcb55265a1b71` had ordered
parents `[d9d2bca, 8d834b1]` and tree
`774c33cde4cd2d0d7e9cb741b6e75226e1ee0245`. Immutable Git objects establish
those identities independently of mutable PR/run base metadata. There were
**no successful job checkout proofs**; the preserved proof list is explicitly
empty. All 27 required states, all 37 Check Runs, nine workflow runs, review
and status responses, the trusted main policy, and raw identity receipts
remain in `hosted-final/`.

### Subsequent main advance at 09:51:44 UTC

[The separately timestamped supplement](hosted-final/SUPPLEMENT-20261203T095144Z.md)
records a real base change after the zero-success checkpoint. PR #73 merged
into main at 09:46:59 UTC, producing
`929b813348cb180917da95a5babfbf533310119c`. The candidate already contains the
exact #73 source history. The raw PR #74 test-merge ref therefore advanced to
`38df4b291804860af465a43b643849a035d70713`, with ordered parents
`[929b8133, 8d834b1]`; its content tree is still `774c33cd`.

The raw PR response still reported old `base.sha=d9d2bca` despite its new
merge SHA. Raw Git refs and immutable merge parents establish the actual
advance. The 09:46 gate snapshot is consequently **historical and does not
qualify the new base**. Identical content trees do not waive the repository's
exact current-parent and initial-checkout requirements. No workflow polling
was performed for this supplement, so it makes no newer job-success claim.

The original 59 hosted evidence files and their checksum index remain
unchanged. Seven supplemental identity files and their separate index are
preserved alongside them. The original source checksum index is stored as
`hosted-final/source-SHA256SUMS`; `SUPPLEMENT-SHA256SUMS` retains the separate
supplement inventory. The archive manifest verifies their original bytes
even where large raw JSON files are stored using deterministic gzip.

### Refreshed candidate checkpoint at 10:00:24 UTC

[The fresh-head snapshot](hosted-refreshed/README.md) records candidate
`589d3ceac6b5caa6605291a89ba2f05aac608029` against actual main
`929b813348cb180917da95a5babfbf533310119c`. Its normal two-parent merge
incorporates the concurrent main advance while preserving all candidate bytes.
Raw Git refs, raw PR metadata and immutable commit objects now agree. The
current test merge at this observation is
`bba6aaed3bf4c90d1b3ec4cee98be1d9571378f9`, with parents `[929b8133, 589d3cea]`
and unchanged tree `774c33cd`.

The supported `synchronize` event scheduled a fresh full 27-job selection.
At the bounded snapshot the gate remains **pending and held: 0 / 27 successes,
18 queued jobs and nine dependent jobs not created**. No selected success
exists to supply immutable initial-checkout evidence; the saved proof list
is explicitly empty. All nine workflow runs and 37 Check Runs for the new
head were collected, with no independent check publisher, commit status,
submitted review, inline review thread or completed failure present in that
snapshot. The queued/missing required jobs and hold still block integration.

| Selected workflow | Fresh PR run |
| --- | ---: |
| Native and WASM runtimes | 47081544546 |
| ARM CPU emulation | 47081544556 |
| Full SDL bundles | 47081544892 |
| Windows WebAssembly | 47081544746 |
| Compact CPUs | 47081544574 |

[The narrow trigger/policy review](refresh-policy/README.md) preserves the
exact trusted main policy, candidate policy, trigger excerpts and synthetic
verification. It explains why label-only refresh or rerunning the old event
cannot supply the complete fresh PR qualification, and why a same-head
transition could retain an unexecuted cancelled release placeholder as a veto
under actual main. The genuine main-integration commit instead changes the
head identity through the existing workflow trigger. Existing policy and
GitHub queries select the new head; old-head cancellation records do not
become its qualification or veto records. No candidate-policy exception,
label weakening or successful-check waiver was used.

The synthetic policy comparison is not hosted execution. The fresh-head
snapshot is a bounded observation, not an expectation that its queued jobs
will pass. All earlier head/base snapshots, empty proof sets and main-advance
receipts remain preserved under their original timestamps. No additional
workflow polling was performed during this archive append.

## Archive integrity and replay

[MANIFEST.json](MANIFEST.json) records every captured file's original path,
raw length/hash, storage encoding and stored length/hash. Large logs and the
large metadata snapshots use deterministic gzip with `mtime=0`; their
complete decompressed bytes are preserved without semantic truncation.
`SHA256SUMS` indexes every archive file except itself. Run:

```sh
python3 verify-evidence.py
sha256sum -c SHA256SUMS
```

Verification reads inert data and does not execute archived probes. Original
probe scripts are retained verbatim, including their recorded scratch paths.
For replay, create fresh checkouts of the recorded published references and
adapt a **copy** of the runner's paths to those checkouts and fingerprinted
BBCSDL/ACK builds. In particular, the independent runners expect baseline
and candidate compiler checkouts; their omitted source trees can be recreated
from `922e49e` and published `127ba538`. The final source hash comparison
establishes that these compiler inputs match the reviewed final candidate.

This compact archive deliberately excludes compiler/interpreter binaries,
full baseline/candidate source trees, generated-C directories, vendor trees
and installed toolchains. The independent review's original README describes
those original local locations; its references are not claims that those
large trees are embedded here. Existing repository tests and exact source
commits supply the reproducible implementation.
