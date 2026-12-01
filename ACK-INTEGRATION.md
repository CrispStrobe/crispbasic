# CrispBASIC and the ACK integration plan

Status: compact C89/ACK compilation implemented; the downstream dialect and
source-preservation boundary is qualified in
[Brickwright PR #2039](https://github.com/CrispStrobe/brickwright/pull/2039).
That consumer change is under review; supplier adoption and deployed-editor
availability remain separate results, 2026-12-01.
Standalone source inspected: `f4307b7a44b7e0ec54f5dd2de6c245ded030c56c`.
Qualified consumer candidate: `9008c9cf30657ef3f1e77eef6e1110e3d38125eb`.

The [Brickwright language plan](https://github.com/CrispStrobe/brickwright/blob/main/docs/ACK-LANGUAGE-PLAN.md)
adds an explicit retro-language route using the existing
[CrispStrobe/ack fork](https://github.com/CrispStrobe/ack). The
[fork plan](https://github.com/CrispStrobe/ack/blob/default/doc/BRICKWRIGHT-PLAN.md)
owns compiler work; no new repository is needed. These cross-repository plan
links name the intended default-branch destinations of coordinated changes that
may initially be under review.

## Preserve the two CrispBASIC routes

| Route | Existing contract | Relationship to ACK |
| --- | --- | --- |
| Interpret or bundle BBC BASIC | The pinned BBCSDL C interpreter runs in native processes or restricted WASM workers. Bundling includes the interpreter and program. | This remains the BBC-compatible language/runtime route. ACK BASIC is a different dialect and cannot silently replace it. |
| Compile the qualified BBC subset | The independent parser/generators emit C99 or bounded C89 and an original support runtime, then use the selected C toolchain for the [34 application targets](COMPILATION-TARGETS.md). | ACK's C frontend builds the explicit compact profile for CP/M 8080, DOS, UNIX V7 and BK. It is not a general backend for the broader C99 output, and ACK BASIC is never invoked. |

See [the compiler contract](COMPILER.md),
[board compilation](COMPILING-BOARDS.md), [bundling](BUNDLING.md), and
[Brickwright integration](BRICKWRIGHT.md) for the actual supported syntax,
toolchains and consumer boundaries. Keep those documents authoritative; an ACK
project or a BASIC filename does not broaden them.

Logical circuit profiles execute host-side BASIC and drive the declared
simulation interface. They do not imply that the BBCSDL interpreter runs on
each controller. Native MCU firmware generated through the C99 compiler is a
separate route with its own toolchain and execution evidence.

## Independent retro-language consumer integration

The linked Brickwright and ACK plans own the separate editor/service route
for ACK's languages. Their deployed status must be checked in those owning
repositories; implementing CrispBASIC's compact compiler does not complete
that consumer integration. Preserve these boundaries when adopting either
compiler in the editor:

- [x] Record the distinct language/runtime contracts and link the shared plan.
- [x] Keep the editor's BBC BASIC and ACK BASIC choices explicit when the ACK
  frontend is exposed. Preserve both authored drafts, including through edits,
  autosave and fresh restore, without translating source on a profile switch.
- [x] Report recognizable BBC-only syntax and runtime requirements at ACK
  admission: `PROC`/`ENDPROC`, VDU, multiline `FN`, and portable pin/timing
  calls. Retain ACK's valid single-expression `DEF FN` syntax.
- [x] Keep the existing C99, Pico SDK and AVR binary64 toolchain requirements
  for those profiles; compact targets select their own explicit C89 contract.
  Do not redirect a build merely because ACK accepts a file with a `.c` suffix.
- [x] Treat an ACK service response, a successful retro-machine run and an
  available deployed editor route as independent acceptance results.

These checked items describe the implementation and tests of the exact consumer
candidate above. They do not assert that its PR is merged or that a deployed
editor has adopted it. The owning
[consumer contract and reproduction commands](https://github.com/CrispStrobe/brickwright/blob/9008c9cf30657ef3f1e77eef6e1110e3d38125eb/docs/CRISPBASIC-ACK-BOUNDARY.md)
record the detailed scope.

### Qualified consumer behavior

The **BAS / CrispBASIC (in app)** and **ACK BAS / ACK BASIC** editors remain
separate. Their independent drafts use the existing persisted Code document
format. Editing a draft advances revision identity without replacing the
other dialect's source. Editing the primary source retains independent
authored drafts while invalidating generated views. Tests reproduce the
original source loss and then verify both starting dialects, repeated edits,
exact line endings and a fresh editor restored from autosave.

The shared ACK entry point checks requirements before loading a packaged
compiler or sending a hosted request. Diagnostics retain filename, physical
line and column, and the original BASIC line number. Strings, comments and
DATA are excluded from the dialect check; ordinary ACK syntax and type
diagnostics still belong to ACK. Neither admission nor switching rewrites the
authored source.

| Consumer source | Admitted build route |
| --- | --- |
| Authored BBC BASIC | The explicitly selected BBC/CrispBASIC interpreter or qualified standalone compiler profile |
| Authored ACK BASIC | The explicitly selected ACK BASIC frontend; its own runtime limits still apply |
| Generated CrispBASIC C99 | Its selected C99 toolchain and numeric profile; ACK admission refuses the generated C99 target header |
| Generated compact C89 for `cpm8080` | The existing explicit ACK C / `cpm` consumer handoff |
| Other generated compact C89 targets | Their standalone CrispBASIC startup/packaging adapters; the generic consumer ACK wrapper refuses mismatched targets |

The consumer's narrow CP/M handoff does not reduce the standalone compact
target catalog below. For example, standalone DOS MZ packaging and an editor
DOS COM wrapper have different startup contracts even if both use ACK C.

### Evidence and adoption

| Layer | Result for the qualified consumer candidate |
| --- | --- |
| Source policy, document persistence, editor methods, route lifetime, language choices and tracked mirrors | 86 focused checks passed after reconciling newer main; both edited BASIC drafts survive fresh restore |
| Packaged ACK BASIC and CP/M guest | Fixed string program prints exactly `ACK PROFILE\r\n`, exits 0 and has empty stderr |
| CrispBASIC compact output, ACK C and CP/M guest | `PRINT 42` prints exactly eight spaces followed by `42\r\n`, exits 0 and has empty stderr |
| Hosted service and deployed editor | Not exercised by these local compiler/guest checks; no deployment result is inferred |
| Adoption of the latest merged supplier | Existing [Brickwright PR #1974](https://github.com/CrispStrobe/brickwright/pull/1974) already pins `f4307b7a44b7e0ec54f5dd2de6c245ded030c56c`; separate restaging qualification is saved in [PR #2042](https://github.com/CrispStrobe/brickwright/pull/2042) |

The boundary candidate incorporates main `adced254ee84a6aae904e0ae2bec002f17b8738e`.
That final reconciliation adds only an adjacent lane-ownership note; the
boundary implementation and its previously qualified inputs are unchanged.

The additive restaging candidate
`7bb9391d4d06e3d9aabc3cf41a7a894edcb4878b` incorporates adoption PR #1974 at
`0f98f280ed4c047ebe459aab4d0c3404fe8ed5d3`. It verifies 680 unmodified
supplier files, 40 runtime payload assets plus their manifest, and 11 compiler
assets plus their manifest. Both `package:crispbasic:check` and
`package:crispbasic:compiler:check` pass again with identical manifests. The
candidate fixes the editor-test harness to extract the actual
`runCrispBasic(code, display = null)` method and
adds a raw-display/Circuit-isolation regression. The initial validation passed
148 runtime, packaging, electrical and CAD checks and 210 editor, host,
ownership and compiler checks. The latest reconciliation reran those 210
editor checks plus 11 firmware-route checks: **221 passed**, with no failures
or skips. The earlier 148 runtime/CAD results remain tied to source
`57e5e2400f412538588bd0de1975e5ad804d303a`; their supplier, package recipes,
test fixtures, dependency locks and shipped CAD assets are unchanged. They
are not presented as a second run. The
[complete staging and reconciliation records](https://github.com/CrispStrobe/brickwright/blob/7bb9391d4d06e3d9aabc3cf41a7a894edcb4878b/docs/CRISPBASIC-RESTAGING-20261201.md)
retain both snapshots and their logs. The adjacent rendering-harness lane
owns its separate JSX-boundary fix; this candidate does not duplicate it.

No duplicate supplier-pin change is needed: the existing adoption already
selects the latest merged supplier. PR #2042 remains stacked on that adoption;
its local results do not establish browser execution, a full production build
or deployment. The local browser process was refused by the environment's
socket restriction, so the declared hosted browser gate remains necessary.

The real compiler/execution test covers both positive anchors above. A separate
probe of the existing packaged ACK supplier
`68e4084addf1bed99f559ac32c9795af71c4927a` accepts
`DEF FNA(X)=X+1` with `PRINT FNA(41)`, but the CP/M runner prints `TRAP!\r\n`
despite exit 0. That case remains unqualified. Preserving valid ACK syntax is
not a claim of numeric runtime compatibility; exact expected output is
required in addition to compilation and exit status.

The upstream [CP/M platform](https://github.com/CrispStrobe/ack/blob/7afa32a0a0f13e865fa2e8104e442689005cd627/plat/cpm/README)
does not support floating point. This is particularly relevant to BASIC:
simple-looking expressions may still use floating-point runtime operations.
An ACK BASIC CP/M build must not be presented as a qualified execution route
until the actual guest has passed its declared numeric profile.

## Implemented compact C89/ACK route

The original deferred experiment is now implemented through
[`src/compiler/compact.mjs`](src/compiler/compact.mjs), the shared parser,
[`src/compiler/compact-platforms.mjs`](src/compiler/compact-platforms.mjs)
and [`src/compiler-compact-targets.mjs`](src/compiler-compact-targets.mjs).
The existing C99 emitter and its default numeric profiles remain separate.

| CrispBASIC target | ACK C backend / packaging | Declared contract |
| --- | --- | --- |
| `cpm8080` | ACK `cpm`, real COM image | CP/M 8080, load at `0100h` |
| `msdos` | ACK 8086 C plus CrispBASIC MZ writer | DOS 2+, real PSP-relative code/stack layout |
| `unixv7` | ACK `pdpv7` | PDP-11 UNIX V7 `a.out` |
| `bk10dx` | ACK PDP-11 plus original startup and packaging | BK DX-DOS console ABI; required EIS ROM contract |

These are four of the thirteen compact targets. The other compact routes
use their documented SDCC, cc65, FCC or 68000 C toolchains. None invoke
another BASIC frontend or link a Cowgol runtime.

The named **`portable-integer`** profile preserves checked signed-32 values,
bounded static arrays, supported control flow and console output even on
machines with 16-bit C `int`. It has explicit source diagnostics for real
arithmetic, dynamic strings, user PROC/FN, INPUT, DATA/READ and GPIO/timing
calls outside that profile. See the authoritative language and target limits
in [COMPILATION-TARGETS.md](COMPILATION-TARGETS.md).

Required compact qualification builds and executes the real machine images
through independent CPU/OS-call harnesses. The
[target expansion evidence](validation/target-expansion-20261129/README.md)
records the initial all-thirteen-target execution, and the current
[compact workflow](.github/workflows/compact-targets.yml) qualifies later
candidate revisions. That evidence does not establish physical-device
execution, vendor BK ROM execution or support for arbitrary BBC BASIC input.

## Further compatibility work

Broader C89/ACK coverage needs a concrete supported program and an explicit
runtime/memory contract for the new feature. Preserve existing compact and
C99 outcomes, compare actual guest execution with the matching interpreter
reference and independently expected results, and retain source/toolchain/
artifact identities. Allocation, floating point, richer strings, dynamic
scope and peripheral support must each be designed and qualified; a C
frontend accepting their generated syntax is insufficient.

If the intended semantics cannot fit a target, retain the refusal or define
a separately named profile. An ACK backend does not establish full BBC BASIC
compatibility, every logical board profile, or arbitrary MCU firmware.

## Repository responsibilities

`crispbasic` owns BBC semantics, its standalone interpreter/compiler and the
compact lowering/runtime adapters. `sb3-creator` owns the qualified
pseudocode/BBC generators and reverse-reader contracts. Brickwright owns editor
state, engine selection and integration. `stc-compiler` retains its existing
MCU toolchains; `ack` owns retro compiler changes; `brickwright-media-lab` and
`bw-board` retain sample and machine evidence. Coordinate exact source adoption
through the existing [repository process](.github/README.md).
