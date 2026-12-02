# Continued-expression error locations — 2026-12-02

## Candidate and scope

[PR #65](https://github.com/CrispStrobe/crispbasic/pull/65) corrects the
Priority 14 continued-expression `ERL` discrepancy preserved by #64. The saved
candidate is `bec83d63090b60c7fcab1f57d5997c3a336fcbd5`, with tree
`4fd5d2d2cd0a3214e0eb3de9528f9191248590e4`. Its exact parent work is #64 at
`6815a0ae957dc84b63a98ec187365305c2766445`, which retains #63 at
`5fa18dc08e538102ebafa10df3843505fd25343f`. The implementation and evidence are
separate branches. This evidence branch is not another implementation PR.

The original source is unchanged, including its blank physical record:

```basic
10 ON ERROR GOTO 80
20 x%=1 DIV\

70 \0
80 PRINT ;ERR;":";ERL
90 END
```

Both pinned interpreters print `18:70\r\n`. The previous compiled profiles
print `18:20\r\n`; the correction prints the reference bytes. The generator
now updates the BASIC record whenever its existing physical evaluation cursor
moves. DATA failures retain the DATA record; successful reads restore both
coordinates. No runtime, parser/source preparer, compact compiler, debugger
protocol or statement-hook implementation changes are included.

## Incremental publication

Every remote tree was compared with its actual local Git snapshot before the
branch moved. The publication uses ordinary forward updates with an expected
old head. No original branch was force-pushed, deleted or reset.

| Checkpoint | Remote commit | Corresponding local snapshot |
| --- | --- | --- |
| Exact reproducer | `15823719dded3e74bc10274db0a488a90e4afbd5` | `e2821afe9ca5a97560cce061c688c419c68448a0` / root cherry-pick `ed1502d` |
| Compiler correction | `30bacbd6aad3b521baa0ab734a28e2f8f93bd4c3` | `b0833c8ff0ee62aff23d7cddfd791683746b2d0b` / root cherry-pick `72533ee` |
| Target, DATA and debugger coverage | `fe29138d444dc3b14a0e762893d35bac76f1ad3b` | `5ca5e7703af874ed141fbfec652d439c68a18a78` / root cherry-pick `659c6ea` |
| Plan and compiler contract | `bec83d63090b60c7fcab1f57d5997c3a336fcbd5` | `1de4f01` |

The implementation file SHA-256 is
`b0055df9151a2f19614f3ce994ce18c33d76b42ff49ca1208f379933c91a8594`.
It is unchanged after the second checkpoint. Historical test logs retain their
actual local paths and source identities. They are not relabeled as fresh runs
on a later commit.

## Local qualification

| Gate | Result | Recorded inputs |
| --- | --- | --- |
| Final source suite | 402 passed, zero failures/skips | Exact published candidate |
| Workflow policy | 91 passed, zero failures/skips | Baseline checkpoint; workflow/policy inputs unchanged |
| Full native compiler parity | 1,044 passed, zero failures/skips | Implementation checkpoint with first 25 added cases |
| Full WASM compiler parity | 935 passed, zero failures/skips | Same implementation and first 25 added cases |
| Expanded focused native/WASM/core/debug checks | 80 passed, zero failures/skips | Test checkpoint; compiler unchanged |
| Complete final error/debug replay | 183 passed, one host LeakSanitizer failure, zero skips | Expanded tests |
| Full compiler suite | 599 passed, 35 explicit tool/platform skips, one host LeakSanitizer failure | Expanded tests; documentation follow-through changes only Markdown |
| Repository execution corpus | 97 programs; 170 compiled executions; 154 exact comparisons; zero unexpected failures | Exact published candidate |
| Exact consumer export | 877 Git blobs/modes verified; 402 exported source tests passed | Exact published tree |
| Source release inventory | Passed; 899 entries; clean tree; lifecycle hooks disabled | Exact published candidate |
| Separate address/UB debugger diagnostic | 12 passed with leak detection disabled | Exact published candidate; not leak qualification |

Counts overlap and must not be added as unique tests. The expansion after the
full parity runs adds 13 test cases, not further compiler changes. Its final
native/WASM error suites are replayed in `gates/final-error-debug.log`; the
80-test focused log is retained in `implementation-review/`.

The expanded fixed suite has 38 cases per interpreter: 30 complete-output
anchors, including the original source, and eight explicitly ERL-only probes.
The focused checks additionally cover all 34 compiler-target boundaries,
20 compiled executions under UBSan and live/direct debugger execution in both
numeric profiles. The handler still stops at physical line 5 / BASIC line 80;
BASIC line 70 does not acquire an executable statement hook.

### Sanitizer host limitation

The original full-strength debugger test fails at LeakSanitizer process exit
because this execution host uses ptrace. The exact unchanged #64 baseline test
and a minimal C malloc/free program fail with the same diagnostic. Those
failures, the minimal source, stdout/stderr and status are all preserved under
`gates/`. No existing fixture, expected bytes, time budget, sanitizer flag or
hosted requirement was weakened. The separate `detect_leaks=0` diagnostic
establishes only address/undefined-behavior execution; it does not establish
leak safety. Hosted full-strength sanitizer execution remains required.

## Independent review and remaining defects

`independent-review/` preserves 40 exact source programs and both interpreter
outputs, baseline/candidate generated outputs, runnable probe scripts and the
full summary. Both references agree on all 40 complete outputs. Both generated
profiles complete all 80 executions. All 76 trapped ERL observations match the
references, as do the two normal programs in both profiles. The correction
repairs 46 wrong-line observations across 23 programs.

There are 62/80 complete generated/reference output matches. Nine programs
retain five preexisting ERR/REPORT$ mismatch classes, producing the other
18 observations:

| Case | Existing compiler error | Both interpreter errors |
| --- | --- | --- |
| Negative square root | 255 | 21 |
| Negative array bound | 255 | 10 |
| Excess array initializers | 255 | 16 |
| Invalid DIM query axis | 255 | 15 |
| Builtin-looking numeric DATA text | 14 | 26 |

Each baseline and corrected compiler error identity is identical; only its
source location changes. Their complete failing outputs remain preserved.
The ERL-only fixtures do not substitute for those complete probes or claim
complete language parity. PLAN Priority 14 and COMPILER.md record the remaining
work explicitly.

Independent invariance checks pass 147 comparisons: 62 nontrapping generated-C
and source-map checks, 80 debugger hook/source-map checks, and five unchanged
runtime/source/protocol file checks. The review scripts accept explicit source
roots; historical defaults and absolute paths describe the original run.

## Reference provenance

The native interpreter was built from locked BBCSDL
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f` using GCC 14.2.0 and NASM 2.16.03.
The normal builder verified its locked source and library inputs. Binary hash:
`e3215501bfe36c1817e0fbab8db6a3d1ae21f97d84c5bec618af33afb8285bcb`.

The WASM reference is the actual #64 CI artifact `15644084397`, run
`46940272487`. ZIP digest
`74dd6bffd50b41830cb3ea7f96dfa5eed80f08052880eb7ba56f365506522839`
matches GitHub metadata. All ten local build inputs, the module/WASM digests,
six locked upstream inputs and five toolchain notices were checked. The WASM
binary digest is
`0a6a56cde38da0287d677aaa2f0beddc7c6cd938a5a56b34683b88f6e7e81031`.
The module was reused with verified inputs; no fresh local Emscripten build is
claimed. Receipts are in `gates/wasm-reference.json`,
`gates/wasm-upstream-notices.json` and `gates/native-reference.json`.

## Hosted integration status

The saved `ci-intake/` receipts distinguish current-head PR jobs, historical
attempts and draft skips. At the final intake observation, 20:31:22 UTC
(21:31:22 Europe/Berlin):

- Main remains `7039cfc71244b340274905fa7d93f06b7da0b8d7`.
- #63 has 25/26 required jobs passing. Its macOS ARM64 compiler job
  `143750930111` in run `46937175101` is queued without a runner or executed
  steps. GitHub attributes the prior unassigned cancellation to runner
  capacity. Actual native ARM64 and Windows jobs pass.
- #64 has 26/26 passing against its stacked #63 base. This does not qualify
  integration against a later main.
- #65 is ready, with actual PR qualification scheduled in runs `46964152458`
  (CI), `46964152381` (ARM CPU), `46964152323` (SDL), and `46964152465`
  (Windows WASM). Seventeen jobs are instantiated and queued; nine depend on
  the WASM prerequisite.

The unchanged trusted merge policy requires all selected current-head and
current-main jobs. It correctly refuses the pending #63 gate and the feature
bases of #64/#65. Complete #63 qualification, then retarget/requalify #64
against actual main, followed by this continuation. No main merge, release,
deployment or downstream supplier repin is represented by this report.

## Replay

Check out the implementation commit, build the locked native reference and
install or verify a matching WASM reference as described above. Run:

```sh
npm test
node --test .github/tests/*.test.mjs
npm run test:compiler
npm run test:compiler:parity
npm run test:compiler:wasm-parity
npm run audit:corpus -- --output /tmp/continuation-corpus.json
node .github/scripts/check-vendor-export.mjs
node scripts/verify-release.mjs --json --require-clean-git
```

For focused execution use the commands recorded in `commands.json` and the
independent review README. `SHA256SUMS` verifies every retained evidence file
relative to this directory. Generated executables and bulk scratch work are
reproducible intermediates and are not committed.
