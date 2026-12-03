# PR #68 read-only CI follow-through

Monitoring ran from 06:29:26 UTC to the final snapshot at 06:39:20 UTC on
3 December 2026. The requested approximately ten-minute observation window
ended with qualification still pending. No remote metadata, branches,
workflow runs or code were changed.

## Latest observed state

| State | Required jobs |
| --- | ---: |
| Successful, with verified immutable initial checkout | 9 |
| Running | 2 |
| Queued | 6 |
| Dependent jobs not yet created | 9 |
| Failed | 0 |
| Total required | 26 |

Main remains `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`; the candidate remains
`66702a9752eaadaca0d5d6897bb91c6982ac85bc`. The current test merge remains
`3bf3f21c332d16c1d5e306a4e35cd84d0ad0106a`, with the exact ordered parents
recorded in the initial intake. PR #68 remains open and held.

The two running jobs are ARMv7/Cortex-A7 and AArch64/Cortex-A53 CPU emulation.
The nine absent jobs are five portable CLI matrix entries and four native
macOS/Windows compiler entries, all depending on the queued WASM prerequisite.
This is not a passing integration gate.

## Newly completed execution

Native x64 and ARM64 both passed their complete selected hosted jobs, including:

- 402 source tests and 106 workflow-policy tests, with no failures or skips.
- 87 native runtime/CLI tests, with no failures or skips.
- The compiler suite: 1,308 passes, zero failures, 35 existing platform/tool skips.
- Native compiler/reference parity: 1,280 passes, zero failures or skips.

Both logs explicitly record a pass for the compiled-debug-session ASan/UBSan
test that had failed locally under the ptrace environment. Its original test
and sanitizer settings were unchanged. Native execution summaries preserve
the original timestamped test-result lines; these are overlapping suite
counts and must not be added as independent cases.

Additional completed jobs during monitoring were ARMv7 SDL and Linux ARM64
SDL. Together with the five previously successful jobs this gives nine
verified successes. New exact decoded initial-checkout prefixes are preserved
under `checkouts/`; the earlier five remain in the initial intake. All nine
parse to the current test merge using the policy extracted from trusted main.

## Evidence and policy evaluation

`snapshot-01.json` through `snapshot-06.json` preserve successive complete
metadata reads: PR identity, live main ref, all runs at the candidate head,
all current PR-run attempts/jobs, checks, statuses, reviews and changed files.
Each snapshot has start/end timestamps. The initial snapshots remain intact.
All observed run attempts are attempt 1; there is no hidden failed retry.

The trusted-main read-only policy evaluator finds only pending/missing
qualification. There are no independent check/status or review vetoes, and
the PR hold remains an independent eligibility veto. `policy-06.json` contains
the latest evaluation and all nine parsed checkout identities. `policy-01`
retains its original transient missing-checkout result before the first new
successful job log was fetched; later evaluations include that proof.

The replay helper `../summarize-monitor.mjs` imports only the saved trusted
main policy and calls its inventory, checkout parser, evidence evaluator and
eligibility functions. It does not call the merge orchestrator or make network
requests. For example, `node summarize-monitor.mjs 06` from the intake root
recreates the final policy receipt from the saved inert metadata and logs.

The observed selected run IDs remain CI `47047060007`, ARM CPU `47047060038`,
SDL `47047059969` and Windows WASM `47047060040`. Recheck those live runs and
current main/head/test-merge identities before integration. No earlier
snapshot or successful sibling qualifies a different candidate or base.
