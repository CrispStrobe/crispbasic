# Final hosted snapshot

Read-only snapshot captured at **2026-12-03T11:55:09.459Z**. See [snapshot.json](snapshot.json) for all selected job identities and states.

- PR: [CrispBASIC #74](https://github.com/CrispStrobe/crispbasic/pull/74)
- Candidate: `06916c43c14a6f7cad9b49851004e494b53ff34f`, tree `fca09783f101906497b8fcba89bd6a2c485b688c`.
- Actual main: `929b813348cb180917da95a5babfbf533310119c`.
- Live PR test-merge ref: `1e41b452b80b876884bfa2871e79f726cde65558`.
- Labels remain `ci:compiler`, `ci:compact`, `hold`; no submitted reviews or review threads were returned.

## Selected gate

**0 of 27 required jobs have succeeded.** Sixteen are queued, two are in progress and nine dependent jobs have not been created. The running jobs are the macOS x64 full native SDL job and compact CPU qualification. The unselected Direct target workflow is skipped and supplies no qualification.

| Workflow | Run |
| --- | --- |
| CrispBASIC ARM CPU emulation | [47099157476](https://github.com/CrispStrobe/crispbasic/actions/runs/47099157476) |
| Windows WebAssembly toolchain qualification | [47099157410](https://github.com/CrispStrobe/crispbasic/actions/runs/47099157410) |
| CrispBASIC native and WASM runtimes | [47099157325](https://github.com/CrispStrobe/crispbasic/actions/runs/47099157325) |
| Full BBCSDL executable and offline page bundles | [47099157503](https://github.com/CrispStrobe/crispbasic/actions/runs/47099157503) |
| Compact CrispBASIC CPU qualification | [47099157347](https://github.com/CrispStrobe/crispbasic/actions/runs/47099157347) |

No successful executed checkout proof exists for this candidate. The PR API supplies the live test-merge SHA; its Git object was not present locally, and this snapshot does not claim independently verified merge parents or tree. Those checks and each successful job’s immutable initial checkout identity remain mandatory before integration.

The candidate is one Markdown-only commit after implementation checkpoint `483704f0ac3cfd107134344ca642bf0d91672c33`. Its source and test inputs retain the previously recorded implementation identity; prior local runs and previous-head hosted successes are not relabeled as qualification of this final merge.

The queries are a bounded snapshot rather than an atomic transaction. The first workflow listing preceded two jobs starting; the required-job map uses the later individual-job responses. No retries, label changes, merges or other GitHub mutations were performed. The PR remains held and unqualified.
