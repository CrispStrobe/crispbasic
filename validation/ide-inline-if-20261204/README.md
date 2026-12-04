# Continued inline-IF conditions — 2026-12-04

This candidate builds on the exact PR #81 recovery checkpoint `9a610dc`,
preserving #80 and the original block-condition implementation. The prior
[intake](../ide-block-if-20261204/README.md) records the current main, all
169 remote heads and the original hosted failures. The trusted merge policy,
provider locks and original IDE files remain unchanged.

## Language contract

IF begins the logical record. Its condition consumes every paired join; the
complete nonempty simple body, optional THEN and any inline ELSE clauses stay
on the final physical record. Assignments, PRINT, DIM, TIME assignments and
PROC calls reuse existing lowering and numeric/target boundaries. Prefixes,
body continuations, empty true clauses, nested inline IF and control/event
bodies retain explicit refusals.

Static entry into every later physical record refuses with `unsupported-jump`.
Computed GOTO/GOSUB, ON jump tables and targeted RETURN reaching those records
terminate outside BASIC error trapping. Marker-only middle records are covered;
the first header record remains a valid entry. No partial-record execution is
inferred from successful complete-condition execution.

## Independent anchors and executable review

The [oracle record](oracles/README.md) preserves 84 independently authored
programs run on both locked references, including exploratory unsupported
forms. The exact former block-core inline refusal is additionally preserved
as an accepted fixture after two independent reference executions.

The checked-in inventory contains 62 accepted fixtures (38 compact candidates)
and 12 observed refusal fixtures. It covers both truth values, optional
THEN/ELSE, outer false-block skipping, argument order, array-reference FNsearch,
RETURN copyback, numeric members and exact error/caller/callee records.

Independent adversarial review adds 40 source shapes, 80 interpreter
executions, 70 native/binary64 generated-C executions with UBSan and ten
expected refusals, with no mismatches. These numbers overlap the fixture
families and must not be added as unique-program counts.

Local checkpoint evidence:

| Check | Result |
| --- | --- |
| Dedicated inline core suite | 257 passed, zero skips; C99 native/binary64 and strict compact C89, UBSan on Unix, executable architecture verified |
| First native/WASM inline reference suite | 146 passed, zero skips; before the additional preserved legacy fixture |
| Inherited block/continuation core | 146 passed, zero skips |
| Source suite | 465 passed, one explicit platform skip |
| Unchanged IDE audit | 74 refusals, zero emitted C |

The adjacent logs and `checkpoint-inputs.json` identify this source stage.
Complete compiler/native/WASM regression and actual generated-WASM/browser
execution remain in progress at this checkpoint. The actual-artifact scripts
now require 56 applications with error trapping, 40 without, retaining all
earlier fixtures and adding skipped-call, array/RETURN and copyback/error
inline anchors on both WASM targets.

## Unchanged IDE audit

The [audit](ide-audit-candidate.json) verifies both original tokenized byte
lengths and SHA-256 digests, detokenizes outside the compiler, and tries all
36 catalog targets plus native binary64 for each program.

| Program | Earlier first refusal | Current first refusal |
| --- | --- | --- |
| SDLIDE | Continued inline IF at 1880:67 | Chained inline IF at 4270:67 |
| TouchIDE | Continued ON at 397:64 | Unchanged |

SDLIDE's next logical record chains IF guards before and after the join and
ends with ENDPROC. Its skip/return semantics require a separate slice. These
are first diagnostics, not a complete missing-feature inventory. Whole-IDE
independent compilation remains unsupported; no linked or GUI IDE execution
is claimed by this audit.

Every changed composition still needs the complete existing 27-job
current-head/current-main qualification gate before integration. Earlier-head
successes and local receipts do not substitute for it.
