# Array initialization and complete firmware qualification

Implementation: `48c8a0e5117b7349697ed3213b51f3cfe17cc398`, tree
`374d539471254dc7f59e156c9e7d89cfd58f4e7a`, in draft
[CrispBASIC PR #17](https://github.com/CrispStrobe/crispbasic/pull/17), stacked
on the continuation work in #16. The private qualification is draft
[bbcbasic PR #4](https://github.com/CrispStrobe/bbcbasic/pull/4), stacked on #3.
Implementation, corpus qualification and evidence are saved separately. No PR
was merged and no physical board was flashed.

The final change after compiler qualification at `25da378c` is confined to five
MCU fixture, harness, workflow and documentation paths. The complete `src`,
`tests`, `compiler-platforms`, `native`, `wasm` and SDK target-fixture trees are
identical. [source-provenance.json](source-provenance.json) records every final
tracked source SHA-256, the complete five-path delta, and the identical component
tree IDs. GitHub's final synthetic merge `e3499ec7b7b2563e32cb9c956b721f89a855bb50`
has exactly the saved implementation tree, as recorded in
[head-merge-equivalence.json](head-merge-equivalence.json).

## Language increment

CrispBASIC's shared parser and C99/C89 generators now implement scalar whole-array
fills and comma-separated initialization. Fitting expressions and type conversions
complete before writes. Partial lists preserve the tail; overlong lists commit the
fitting prefix and fail at the excess comma without evaluating its expression.
The target array is captured before right-hand-side side effects. String ownership,
local and multidimensional arrays, and error locations have independent comparisons.
The compact profile uses scalar temporaries and retains its signed-32-bit restrictions.

The first initializer has a bounded primary-expression grammar. Initial scalar
arithmetic and user FN calls require parentheses; whole-array arithmetic, copies,
compound assignment and array-reference parameters remain explicit refusals.

A complete original program also exposed physical-line `THEN` behavior. The supported
top-level trailing-whitespace shape is preserved; nested shapes whose branch scanning
differs receive a source-position refusal. The native and WASM interpreters provide
independent observations for both accepted behavior and refusal boundaries.

## Corpus result

The complete private qualification retains all 1,620 original identities and format
classifications, including 1,040 UTF-8 text programs. Each of the four tested C99
profiles (native, binary64, Pico and Uno) now accepts **204** complete unchanged
originals, up from **192**, and explicitly refuses **836**.
There are **816 successful emissions**, **408 actual native/binary64 builds**, and
**32 exact comparisons** across sixteen originals. All prior accepted programs remain
accepted. The clean local build set uses undefined-behavior sanitization.

Original source text, expected outputs and generated derivatives remain private.
[The private verification overview](https://github.com/CrispStrobe/bbcbasic/blob/956378c31ec101a0caf9df0f4696c276018bca78/qualification/array-initializer-evidence-20261130/README.md)
preserves the complete clean local audit and [all five successful hosted jobs](https://github.com/CrispStrobe/bbcbasic/actions/runs/46373708541),
with qualification head `6ec14a03464694e28a468bbc0f149873c1149a24` pinned to this exact
final compiler. All 816 generated-C hashes and all 32 execution records also match
the preceding compiler-only qualification.

The format exclusions remain 537 Russell-tokenized, 37 Acorn-tokenized and six
invalid-UTF-8 candidates. These 580 exclusions are separate from the 836 language
refusals. The original-source target smoke establishes 68 emissions across 34 targets
and two native actual builds/executions. It does not repeat the previous 52
cross-target actual builds. The private MCU gate retains three originals per board,
twice each: six cold boots on Uno and six on Pico.

## Complete image routes

The catalog contains 34 canonical application targets. Fourteen produce complete
flash/ROM application images: `pico`, `arduino-uno`, `arduino-nano`, `arduino-mega`,
`atmega168p`, `microbit-v2`, `esp8266`, `stm32`, `pybadge`, `esp32`, `esp32-c3`,
`esp32-s3`, `stc89c52rc`, and `eater6502`. The first twelve use the C99 subset;
the last two use the compact integer subset. Board flash/RAM limits and startup
contracts apply to each program.

Two additional C99 routes produce bare-metal loader artifacts: `rp2040-sram` and
`riscv32`. The former was actually rebuilt in this increment. The generic RV32IMAC
console-machine route was not rebuilt; ESP32-C3 SDK success is a separate claim.
The other eighteen targets produce host/OS executables or WebAssembly commands.

The earlier missing seven-board SDK run was independently closed at continuation
revision `4fce04b`: [immutable earlier SDK evidence](https://github.com/CrispStrobe/crispbasic/blob/7f4186708b66e73c9477a31fa7418772265fac82/validation/compiler-sdk-20261130/README.md).
The new compiler's SDK/loader results and source-input equivalence are separate:
[The new firmware overview](https://github.com/CrispStrobe/crispbasic/blob/f17f5645c57c8fcabb6987e6d2779f96d55c3cba/validation/compiler-array-firmware-20261130/README.md)
preserves all twelve successful [Direct workflow jobs](https://github.com/CrispStrobe/crispbasic/actions/runs/46370144111):
seven SDK builds, four Linux executions and two WebAssembly executions, plus
independent local STM32 and RP2040-SRAM builds. Those builds ran at `25da378c`;
87 selected build inputs match the final head, and all fifteen generated-C files
exactly match fresh final-head emissions. STM32 uses 62,056 of 65,536 flash bytes
and 3,648 bytes of static RAM. Generic `riscv32` remains the sole canonical route
without a refreshed actual build in this increment; all other 33 routes are covered
by these firmware, general, compact and host gates.

## Public qualification

[Final general workflow 46373668786](https://github.com/CrispStrobe/crispbasic/actions/runs/46373668786)
passed all eleven executed jobs at the final implementation. The separately
conditioned release job was intentionally skipped; the source job ran successfully.

| Gate | Observed result |
| --- | --- |
| Source/package suite | 230 passed, no failures or skips |
| Host compiler core | 172 passed; 34 explicit optional cross-tool skips |
| Native x64 and ARM64 | Each: 87 runtime and 395 compiler differential tests passed |
| WASM | 204 runtime, 353 compiled-C differential, 11 native/WASM parity and 14 external-corpus tests passed |
| Browser workers and offline portable bundle | 18 worker and 12 bundle tests passed |
| Portable CLI | 15 macOS, 15 ARM64 Linux and 14 Windows tests passed |
| Public Uno/Pico firmware | Seven fixtures on each board, two cold boots each: 14 per board |
| Additional AVR firmware | Nano, Mega and ATmega168P actual binary64 ELF/HEX builds and capacity gates passed |
| Public repository audit | 81 programs, 312 emissions, 156 compiled executions, 141 exact comparisons, zero failures |

The AVR-only extension test invocation retains five unrelated optional WASM skips;
the separate Direct workflow actually builds and executes both WASM routes. Counts
in these suites overlap and must not be combined into one total.

[Final ARM/SDL and compact equivalence evidence](https://github.com/CrispStrobe/crispbasic/blob/fa59e466915ff3e27f5d04b3d9515ba1f7ddbe66/validation/compiler-array-cpus-final-20261130/README.md)
preserves all six successful final-head ARM/SDL jobs, 351 guest ELF builds for each
ARM architecture, and the 228 identical qualification inputs that carry the prior
compact result. The complete prior compact/ARM/SDL payloads remain available in the
[immutable initial CPU evidence](https://github.com/CrispStrobe/crispbasic/blob/83d7389db62c622812420acdd2c0c9ae5413b7ad/validation/compiler-array-cpus-20261130/README.md).

The required compact run actually compiled and executed all thirteen targets, with
83/83 tests passed and zero skips at `25da378c`. Its compiler, fixtures, target runtimes
and workflow inputs are byte-identical at the final head. The ARM and SDL evidence
records its own tested revisions and precise artifact identities. Suite counts overlap.

### MCU memory limit found and resolved

The first expanded console fixture linked on Uno but ran out of memory during
decimal formatting. Its extra static data and compiler-generated main stack frame
reduced the available SRAM even when the array statements were moved later in the
source. The complete failed workflow log and firmware remain in the archived earlier
run; the failure is not relabeled as a pass.

The final change restores the original console fixture and adds `arrays.bas` as a
separate seventh required fixture. Its output observes scalar fill, a partial numeric
list that leaves the tail intact, and both string-list values. No flash/SRAM gate,
UART assertion, input check, timer tolerance or simulator budget was relaxed.

All seven Uno fixtures passed fourteen local cold boots against independent WASM
output. The array image uses 27,906 of 32,256 permitted flash bytes and 878 of the
1,536-byte static-RAM budget. The original console uses 25,082 flash bytes and 610
static-RAM bytes. The total device SRAM is 2 KiB; static limits reserve stack space
but cannot bound arbitrary dynamic stack and heap demand.

The final hosted Uno and Pico gates each passed all seven fixtures and fourteen
cold boots. Generated C and actual HEX/ELF or UF2/ELF/BIN images are preserved for
every fixture. Every firmware/source/C hash, exact UART output, GPIO timing receipt,
input record and intended overflow diagnostic remains available in the archive.

## Preserved evidence

[summary.json](summary.json) records the exact outcomes and immutable companion
overviews. [qualification.tar.xz](qualification.tar.xz) retains complete local and
hosted logs, raw CI metadata, source/merge proofs, all downloaded original Actions
ZIPs, their extracted receipts and actual binaries, and the local seven-fixture Uno
outputs. It also retains the earlier failed console gate and the successful checks
from that same run. [archive-manifest.json](archive-manifest.json) pins every member
and every original ZIP member by size and SHA-256.

Run `python3 verify.py` in this evidence directory to verify the saved files, complete
archive membership, GitHub artifact digests, firmware/C/source hashes, ELF machine
types, MCU output receipts, WASM build inputs and repository corpus audit. The verifier
does not execute the retained binaries. `saved-files.json` pins every other top-level
file by SHA-256 and Git blob identity; its own identity is anchored by this Git tree.

## Remaining work

The next bounded corpus candidate is array dimension queries and `SUM`/`SUMLEN`.
A private nonexecuted syntax/generation probe found ten originals with no further
current refusal. That is prioritization evidence, not an implemented or measured gain.
Array-reference PROC/FN parameters are a larger subsequent increment. Structures,
dynamic libraries, error handlers, file/OS calls and graphics need additional language
semantics or target-specific host support. First-refusal counts do not predict complete
program gains.

The generic RISC-V loader build, prior 52 original-source cross-target actual builds,
additional unchanged-corpus MCU fixtures, and deliberate tokenized-input support remain
separate feasible work. Physical boards, peripheral behavior, complete OS behavior and
BK vendor EIS-ROM execution remain outside these compiler/CPU simulator receipts.
