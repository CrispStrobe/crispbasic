# SDLIDE's continued guard chain and procedure return

The unchanged SDLIDE source contains four IF guards at physical line 4270 and
three at 4271. The last statement is ENDPROC. The [audit](ide-audit.json)
verifies both upstream byte hashes. Every one of the 37 SDLIDE routes reaches
the first OS command, `*ESC OFF` at 14:1. Every one of the 37 TouchIDE routes
refuses its continued ON at 397:64. The two programs emit zero C.

## Execution evidence

| Check | Inputs and result |
| --- | --- |
| Seven guards | [Source and trace digests](guard-splits.json) cover all 128 truth combinations and six split positions. Both pinned interpreters and both generated C profiles produced the expected trace at each split. The recorded local commit `0d9f97e` and remote `421866ff` have the same Git tree. |
| Guard effects and ownership | [Fifteen independent programs](reference-observations.json) with byte output from native and WASM BBCSDL cover short-circuiting, outer block skips, LOCAL restoration, RETURN copyback and first-record jumps. |
| Guard error locations | [148 observations](error-locations.json) cover 37 expressions in four positions. The [numbered BASIC](error-locations.bas.gz) produces the [3,797 expected bytes](error-output.bin.gz) in both pinned interpreters and both UBSan-generated profiles. |
| Subroutine return | [Independent observations](subroutine-oracles.json) of 22 fixtures cover wrong-frame ENDPROC and FN results, error locations, handler selection and binding restoration. |
| Windows checkout on #82 | All [27 original jobs](pr82-original-jobs.json) identify test-merge `2de4b6aa`. Both Windows native C runs failed at source-file equality. The remaining 25 jobs succeeded. Commit `111c2feb` sets LF checkout for 14 compact C adapters. Fresh autocrlf checkouts verified the repair on Linux and exercised the 256-byte stream test. |

The guard truth and error-location matrices were first run at the guard
checkpoint. Further subroutine probes exposed an earlier defect shared with
ordinary inline IF. Both interpreters report error 13 at the actual ENDPROC
when a GOSUB in that invocation is still active. The implementation also
preserves error 7 for a completed FN result in the wrong frame, and the
original expression error when evaluation fails first. The generated-WASM
matrix includes an application that handles the error locally, then
successfully copies a RETURN parameter back to its caller.

The candidate includes #80, #81 and #82. Integration requires all 27
selected jobs on the current head and current main under the repository's
trusted policy.
