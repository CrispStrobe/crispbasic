# Inline assembly in CrispBASIC

## First release goal

Edit a BASIC operand, run both assembly passes inside a BASIC loop, step through
the generated 6502 routine, and read the result through both USR and shared RAM.
The acceptance program uses X=6, X=10 and X=0. With an addend of 7 it must
print 42, 70 and 0. Reassemble with 9 in the same run and expect 54, 90 and 0.
Check the immediate byte as well as the output. A precomputed answer or a
single build-time assembly pass cannot satisfy this test.

The December 2026 experiment used a fixed 32-byte buffer and a text protocol
over standard I/O. Treat its results as a baseline. Production integrations
must leave ordinary program output and input available to BASIC.

## Boundaries and ownership

- **CrispBASIC** owns BBC syntax and expression evaluation, allocation, register
  conventions, compiler lowering and conformance programs. Select the guest
  profile explicitly. Existing native assembly and restricted interpreter
  policies stay unchanged by default.
- **[bw-board](https://github.com/CrispStrobe/bw-board)** owns instruction
  forms, encoding, disassembly, CPU, bus and bounded stepping. Keep the
  encoder usable from a standalone ASM editor without loading BASIC.
- **[Brickwright](https://github.com/CrispStrobe/brickwright)** owns profile
  selection, offline packaging, the mixed editor and debugger. Pin tested
  supplier revisions and keep the existing board catalog pin coordinated.
- **ACK and CrispLib** join at the object and calling-convention milestones.
  Consider a separate library only after two consumers use the same API.
  Keep runtime suppliers MIT, BSD or Apache licensed. Record provenance and
  retain notices. Keep historical reference software out of shipped builds.

Use a 64 KiB guest address space for the initial NMOS profile. Reserve zero page,
the processor stack and low workspace. Start DIM blocks at &2000. A later
machine profile owns ROM, screen and device mapping. Only the trusted native
interpreter route may run native instructions. A guest address always refers
to guest memory, including when BASIC was compiled for a desktop.

## Execution order and definitions of done

Each row is a separately testable change. A phase is complete when all its
rows pass. Record exact commands, tested profiles and outstanding differences
below. Keep execution results separate from successful builds and source checks.

### P0 · Existing implementations and the first 6502 program

| ID | Owner and scope | Depends on | Definition of done |
| --- | --- | --- | --- |
| ASM-00a | CrispBASIC. Provide editable native x86-64 and AArch64, Z80 and Pico Thumb examples. | Existing runtimes | Document each entry convention and expected output. Exercise passes, labels, variable operands and memory writes across the set. Add automated checks and identify which hosts actually ran. |
| ASM-00b | CrispBASIC and Brickwright. Qualify each existing machine. | 00a | Execute the relevant fixtures on both native architectures, CPC, Z80 runner, full CP/M and emulated PicoBB. Record independent results for graphics or buffer writes and a changed operand. Report real boards separately. |
| ASM-01a | bw-board. Define a reusable instruction interface. | None | A client can enumerate forms, parse an operand without evaluating BASIC, encode a resolved value, and get a stable diagnostic code and source location for invalid input. |
| ASM-01b | CrispBASIC. Select the guest profile and map mixed source. | 01a | Explicit selection reaches the encoder. Preserve physical lines, BASIC line numbers and instruction positions in diagnostics and listings. Reject unknown profiles and preserve existing default behavior. |
| ASM-02a | bw-board. Encode documented NMOS 6502 instructions. | 01a | Independently check all 151 opcode forms and lengths. Cover every addressing mode, little endian words, zero-page boundaries, relative offsets −128 and +127 and both out-of-range neighbors. Reject CMOS-only forms. |
| ASM-02b | bw-board. Correct index-register disassembly. | None | DEX, DEY, INX and INY decode correctly in both CPU profiles. Check adjacent opcodes and run existing CPU and disassembler tests. |
| ASM-03a | CrispBASIC. Parse mixed blocks and emit code at run time. | 01b, 02a | Run a two-pass loop with P%, OPT 0/2, dot labels, forward and backward branches and BASIC expressions. Reassembly changes bytes. Test malformed blocks, missing symbols, width and range errors. |
| ASM-03b | CrispBASIC. Complete the dialect profile. | 03a | Check OPT 1/3 listings, offset assembly with O%, EQUB/EQUW/EQUD/EQUS, repeated blocks, procedure macros, deferred zero-page widths and phase errors. Document syntax differences by dialect. |
| ASM-04a | bw-board. Execute a guest subroutine. | 02b | On persistent 64 KiB RAM, exercise A/X/Y/carry entry, packed signed result, nested JSR/RTS, writes, changed code and single stepping. Bound runaway execution and reject invalid entry/return. |
| ASM-04b | CrispBASIC. Connect DIM, CALL and USR. | 03a, 04a | Execute the acceptance program above, two allocations and byte and word accesses. Check address and allocation limits, repeat calls, negative packed results and reset. No host pointers or console protocol. |
| ASM-04c | CrispBASIC. Add structured arguments. | 04b | Test strings, arrays and scalar parameter blocks in both directions. Check lengths, aliasing, lifetimes and rejected invalid descriptors against a reference. |
| ASM-05a | CrispBASIC. Compile the guest program for offline WASM. | 04b, 09a | In the WASM host, compare generated bytes, RAM and output against the CPU oracle for all 253 pairs of addends 1…253 and n+2. Verify normal console I/O, errors and isolation across runs. |
| ASM-05b | CrispBASIC. Add a restricted interpreter profile. | 05a | Run edited source offline in a worker. Verify cancellation, instruction limits, reset and fresh state. Retain refusal tests on the original restricted and SDL web profiles. |
| ASM-06a | Brickwright. Select a machine and edit a mixed listing. | 01b, 03a | Switch BASIC and assembler highlighting at brackets. Complete labels and valid mnemonics, show form and timing help, navigate diagnostics and listing rows, and reopen an edited project offline. |
| ASM-06b | Brickwright. Connect live debugging. | 04b, 05b, 06a | Pause in BASIC, enter USR, step through a loop, stop on a write, inspect registers, stack and RAM, then step out to the correct BASIC line. Exercise self-modification, cancellation and restart. |

### P0 and P1 · Compiler and additional processors

| ID | Owner and scope | Depends on | Definition of done |
| --- | --- | --- | --- |
| ASM-09a | CrispBASIC. Lower dynamic assembly in the independent compiler. | 03a, 04a | Run generated code with two operand values in one process. Check bytes, branching, errors, guest calls and return to BASIC. Ordinary compiler profiles retain their prior behavior. |
| ASM-08a | bw-board. Portable Z80 assembler. | 01a | Cover documented base, CB, ED, DD/FD and indexed CB forms with independent byte vectors. Reject invalid displacements, unsupported forms and undefined labels. |
| ASM-08b | CrispBASIC and Brickwright. BBCZ80 ABI and debugger. | 00b, 08a | Replay identical sources on CPC, CP/M and portable Z80. Verify both HL pairs, memory writes, forward branches and returning to BASIC in the debugger. |
| ASM-07 | bw-board and CrispBASIC. W65C02 profile. | 02a, 04b | Compare added instructions and address modes with the W65C02 core, run a CMOS-only fixture and prove the NMOS profile still rejects it. |
| ASM-09b | CrispBASIC and ACK. Static emission and firmware. | 09a | Distinguish constant and dynamic operands. Compare object bytes and relocation results, link and execute one firmware routine and report ROM/RAM cost. Reject unsupported runtime generation on static-only targets. |
| ASM-10a | CrispBASIC and bw-board. Thumb on RP2040. | 00b, 04b | Reproduce PicoBB register and buffer results, check Thumb alignment and out-of-range branches and step to the BASIC caller. |
| ASM-10b | CrispBASIC, bw-board and CrispLib. 8086 and RV32IM. | 04b | For each profile document its address model and registers. Compare a numeric result and buffer mutation with the existing local assembler and CPU. Verify mismatched profiles fail. |

### P2 and later · Machine compatibility

| ID | Owner and scope | Depends on | Definition of done |
| --- | --- | --- | --- |
| ASM-11a | CrispBASIC and bw-board. Independent BBC MOS calls. | 04b | Exercise OSWRCH, selected OSBYTE and OSWORD functions, register preservation and malformed parameter blocks. Publish a supported-function table and explicit unsupported calls. |
| ASM-11b | Brickwright and bw-board. Electron display and devices. | 11a | Check screen writes against known pixels. Test keyboard, sound, timers and interrupt entry/return with deterministic machine traces. Keep timing and binary compatibility claims specific to verified fixtures. |
| ASM-12 | Profile owners. Evaluate 8051, AVR, Thumb-2, independent native x86-64/AArch64, then 68000 and Xtensa. | 09b, 10b | For each architecture record licensing, tool and core availability, memory spaces and costs, then require a tested return value, shared write and error case before listing it as supported. |

## Evidence

Baseline at CrispBASIC `dccd5608` and bw-board `6cda6322`. The independent
compiler's [host routines](../src/compiler/host-routines.mjs) implement a
limited native OPT/NOP path. The [restricted WASM profile](../src/wasm-capabilities.mjs)
has separate rules. Neither baseline constitutes portable assembler support.

### First implementation and reproducible checks

- **ASM-00a** has [six lessons](../examples/assembler/EXISTING.md).
  The source census for that change passed [on GitHub](https://github.com/CrispStrobe/crispbasic/actions/runs/48617737281).
  **00b** remains partial. Both Z80 lessons ran with two operands on the
  standalone runner and a cold-booted CP/M machine. The CPC ROMs built.
  Native, CPC and PicoBB execution need separate results for these files.
- **ASM-01a, 02a, 02b and 04a** have [supplier code and focused tests](https://github.com/CrispStrobe/bw-board/pull/862).
  The encoder round-tripped 151 forms in V8. Eight guest test bodies
  passed, including 1,518 calls. The focused runs used an assertion adapter
  after a local build-host interruption. Check Node CI separately.
- **ASM-01b, 03a/b, 04b, 05a and 09a** have an opt-in
  [compiled guest path](../examples/assembler/README.md).
  `node --test tests/assembler.test.mjs tests/assembler-worker.test.mjs`
  checks the supplier snapshot, both target profiles, host bounds, source
  locations and worker isolation. All 151 instruction forms parsed through
  the mixed frontend and yielded the expected 321 bytes in a V8 host test.
  Run `npm run test:assembler:wasm` with a WASM C toolchain to check actual
  application execution. The GitHub WASM job runs this during the build
  portion of `npm run verify:compiled-wasm`. Keep the compiled milestones
  open until that suite passes. The profile detects a label moving across
  passes. It does not iterate layout until zero-page sizes converge.
- **ASM-04c, 05b and 06** remain open. The guest supplies synchronous
  instruction observations and a [terminal stepping example](../examples/assembler/README.md#step-from-basic-into-the-loop).
  A separate V8 replay of the parsed acceptance loop drove the actual
  guest host with 253 inputs and checked 1,518 results, stored bytes and
  the changing ADC operand. That replay exercised the AST and CPU without
  compiling WASM. The full WASM suite also checks a mixed debug session.
  The restricted interpreter profile and Brickwright editor integration
  require separate work. All subsequent processor and machine rows remain open.
