# CrispBASIC read-only PR intake — 2026-12-03

Initial qualification snapshot completed at **07:14:27 UTC**. The source
repository was `CrispStrobe/crispbasic`, with actual main
`d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`. No branch, PR, label, workflow or
repository protection was modified by this audit.

| PR | Candidate | Selected successes | Other selected jobs | Current gate |
| --- | --- | ---: | --- | --- |
| #68 | `66702a9752eaadaca0d5d6897bb91c6982ac85bc` | 17 / 26 | 9 portable/native-C jobs queued | Incomplete, held |
| #70 | `47be323222056a31318ad55e1043de703ad9e3d0` | 6 / 26 | 10 queued, 1 running, 9 dependents not created | Incomplete, held |

No selected job had failed in this snapshot. Both PRs carried `ci:compiler`
and `hold`. Both had no submitted reviews or inline review threads. #69
remained held as a component included in #70. The open-PR search returned
only #68, #69 and #70; this is a point-in-time observation.

The 17 completed #68 jobs identify test merge
`3bf3f21c332d16c1d5e306a4e35cd84d0ad0106a`. The six completed #70 jobs identify
`520efb87382b5a491c1fd7aabb539c4152839666`. Every retained successful log
passes the **trusted main revision's** `checkoutShaFromLog` parser. No
candidate policy was used to qualify its own integration. These identities
establish the executed checkout for the selected successes; they do not
supply the missing jobs or a complete final merge preflight.

## Evidence

- `snapshot.json`: full connector-normalized runs, jobs, issue/PR metadata,
  reviews, threads and status snapshots; all selected success identities.
- `logs/`: complete decoded logs for the 23 successful selected jobs.
- `checkout-proof.json`: job names, run IDs, expected and parsed merges, and
  SHA-256/byte counts of every retained log.
- `trusted-auto-merge.mjs`: exact policy source from main `d9d2bca`.
- `branch-heads.tsv`: live Git inventory of 150 remote branch heads.
- `extra-metadata.json`: earlier cancelled-run jobs and normalized merge
  commit descriptions; normalized commit descriptions omit parent/tree data,
  so these are not independent parent/tree proof.

The connector normalizes several raw GitHub fields away. This audit therefore
does not claim to have replayed the entire automatic integration function,
every workflow attempt/page, or a full independent-check inventory. Complete
qualification must still use the repository's full two-preflight policy.

## Reconciliation implications

#70 preserves #68 and #69; keep their original refs and histories. Do not
import older checkpoint trees independently. Advancing main would require
fresh immutable-checkout qualification for any subsequent candidate.

The concurrent branch `docs/shared-em-64bit-roadmap-20261203` appeared at main
`d9d2bca` during this intake. Coordinate plan/README edits with that lane.

The trusted-main policy does **not** yet contain #68's narrow optional-release
placeholder exclusion. Earlier #70 CI run `47051777152` includes cancelled
`release` job `144066993555`; the normalized connector reports no executed
step list but omits enough raw metadata that it cannot establish the newer
policy's exception. Main's existing policy retains the cancellation veto.
Do not silently substitute the candidate's policy or weaken the required gate.

The recommended continuation is to preserve the composed #70 history and
implement the separately recorded ordinary-scalar-call leak while these hosted
jobs finish. Neither #68 nor #70 is eligible for integration in this snapshot.

## Follow-up at 07:16:25 UTC

`snapshot-071625.json` and `checkout-proof-071625.json` preserve the next
read-only observation. #68 progressed to **20 selected successes**, with two
native macOS compiler jobs running and four other jobs queued. #70 progressed
to **seven selected successes, one failure, two running, seven queued and nine
dependent jobs not yet created**. All 27 selected successes and the failure
have matching immutable checkout identities and their complete logs retained.

The failing #70 job is Linux x64 SDL job `144066990594` in run
`47052302485`. In `tests/bundle-sdl.test.mjs`, the unchanged program
`ON ERROR PRINT "CAUGHT=";ERR:END` followed by `ERROR 123,"expected"` passed
as direct SDL source but its embedded application exited 1 with empty stdout
and stderr. The suite reported 17 passes and one failure; the later steps did
not execute. The relevant SDL native source/build/launcher/bundle/test and
workflow files are unchanged between #68 and #70, and #68's Linux x64 SDL
job passed. **The failure cause remains undiagnosed.** No retry, assertion
change or runtime-limit change was made by this audit.
