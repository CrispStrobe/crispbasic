# PR #60 current qualification review

Snapshot captured 2026-12-02. Read-only review; no remote mutations, merges or reruns.

## Current candidate
- PR: https://github.com/CrispStrobe/crispbasic/pull/60
- Head: 59f3079e7ed185534362fc4d0422b1f7f918d83b
- Main/base: 7039cfc71244b340274905fa7d93f06b7da0b8d7
- Test merge: d90567d5e761bb0fc20b703248e324b4f39ab23f
- Test merge tree: abed021216c68b5c15dcf224c4e740adf3bacee2
- Verified test merge parents: base then candidate.
- Ready, open, ci:compiler; no hold; no submitted reviews or issue comments.
- All check publishers observed are github-actions; commit statuses empty.

The trusted main auto-merge policy requires 26 actual successful jobs. At this snapshot no current required job has passed: 17 jobs are queued and nine dependent native-compiler/portable jobs are not created yet. Two unrelated target-family workflows are intentionally skipped and do not satisfy compiler qualification.

| Workflow | Current run | Required jobs | Current status |
| --- | --- | --- | --- |
| Native/WASM/general | 46912099545 | 15 | Six queued; nine dependent jobs not created |
| ARM CPU | 46912099740 | 2 | Both queued |
| SDL | 46912099575 | 8 | All queued |
| Windows WASM | 46912099605 | 1 | Queued |

## Changes after saved handoff 0bf50da9
- 875c79e08e52bb7fb7bc5d7225e898f10bb0c4d2 separates controlled TIME$ clock oracle from QEMU guest parity, retaining direct-native coverage and workflow regression.
- 59f3079e7ed185534362fc4d0422b1f7f918d83b retries exact full-frame SDL capture up to five captures, two animation frames each. Exact pixel comparison remains.

## Unresolved actionable historical failure
Previous candidate 875c79e had an actual Windows x64 failure, not an infrastructure setup failure:
- Run: https://github.com/CrispStrobe/crispbasic/actions/runs/46868384561
- Job: https://github.com/CrispStrobe/crispbasic/actions/runs/46868384561/job/143492641332
- Failing step: Require binary stream, host clock, PE identity and source preservation checks.
- Result: 91 passes, eight failures, one skip.
- Every failure is a generated program exiting 3221225477 (0xC0000005) instead of zero, in caught file-error paths. No native debugger stack was saved.
- Windows ARM64 passed the same list. Latest screenshot-only commit does not change any affected compiler/file test source.

Failures:
1. native-bbcsdl: repeated caught file errors release their owned temporaries
2. PRINT channel type conversion precedes expression effects (binary64)
3. empty PRINT string still writes its CR and validates the channel (native-bbcsdl)
4. PRINT performs numeric encoding before nonexistent-channel lookup (native-bbcsdl)
5. record overflow on a read-only channel writes no pending bytes (native-bbcsdl)
6. empty string writes on a read-only channel defer failure until close (native-bbcsdl)
7. caught record overflow flushes the earlier item on END: 2^128 (binary64)
8. caught record overflow flushes the earlier item on END: -2^128 (binary64)

Minimal existing fixture:
ON ERROR PRINT ;ERR;":";REPORT$:END
PRINT#5,""
END

Expected stdout 222:Invalid channel\r\n, exit zero. The native-bbcsdl Windows x64 build uses GCC -std=c99 -O1; actual runner image windows-2025-vs2026/20261123.321.1. Exact compiler header/version was not logged.

## Diagnostic hypothesis, not a proven local cause
All failures share setjmp/longjmp error handling. MinGW-w64 maintainers reported a recent x64 setjmp saved-frame regression which crashes longjmp, including GCC O0 and other frame-pointer layouts. Their source was fixed December 1:
- https://sourceforge.net/p/mingw-w64/mailman/message/59440558/
- https://sourceforge.net/p/mingw-w64/mailman/message/59441759/
- https://sourceforge.net/p/mingw-w64/mailman/message/59441796/
- Related cross-compiler reproducer: https://sourceforge.net/p/mingw-w64/mailman/message/59441437/
- Official current header inspected: https://github.com/mingw-w64/mingw-w64/blob/master/mingw-w64-headers/crt/setjmp.h

The supported __USE_MINGW_SETJMP_NON_SEH macro selects _setjmp(buffer,NULL) on x64, while normal longjmp restores the C state without Windows SEH unwinding. CrispBASIC already explicitly restores its own BASIC scopes/GOSUB/owned state. A narrowly guarded generated prelude for MinGW x64 trapping programs is a plausible repair; actual Windows execution remains required. Keep normal nontrapping source and other platforms unchanged. Preserve all original failing fixtures and qualify O0/O1/O2 frame layouts.

## Other previous-head outcomes
- SDL run 46868384355: seven passes, WebKit wasm32-wasi readback case failed in offline HTML job 143415724021; latest commit addresses delayed final canvas presentation but still awaits qualification.
- ARM CPU run 46868384786 passed.
- Windows WASM run 46868384402 passed.
- Main CI run 46868384561 was ultimately cancelled, with the Windows x64 failure above and two cancelled macOS siblings. Previous results cannot qualify the current head.

## Saved local raw evidence
snapshot.json contains PR, run, job and review metadata.
windows-x64-job-143492641332.log is the complete decoded Windows failure log.
sdl-browser-job-143415724021.log is the complete decoded SDL failure log.

