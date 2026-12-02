# Independent BASIC breakpoint review

Reviewed the implementation from core checkpoint
`518ff224d19c0f1ddffd32f220fa26479bc3a16f` and CLI checkpoint
`9243c96a58d7666ca95dfac3d35bb0e3aa5859e8`, composed over
`a14829f56f073ea9e76ab1f2ed212e97365e050c`. The combined implementation and
debugger test files were verified identical to final candidate
`6196591a359baf0f6bcb19517a852b800a8124af`. The final independent executable
probe ran directly against that candidate.

## Result

No new-feature implementation blocker was found. The additive wire command
occupies runtime command 8; existing command IDs, including terminate at 7,
remain unchanged. Both commands replace the same bounded breakpoint set.
BASIC selection compares against the original statement hook's BASIC number.
Physical coordinates retain the signed-32 range; BASIC coordinates use the
source loader's actual range, 1..65279. Existing stop packets are unchanged.
The CLI uses the compiler's source map to mark physical listing rows in BASIC
mode and preserves default physical breakpoint behavior.

`independent-basic-lines-probe.json` records **17 passed independent checks**:

- Single-line FN breakpoints, step-out and step-over in both numeric profiles.
- A leading single-line FN definition stopping only when actually called.
- Handler breakpoints after a continued FN call, with the original ERL value,
  in both numeric profiles.
- Correct depth after a caught error unwinds a PROC.
- Separate stops for two statements sharing one BASIC line.
- An actual physical line 65537, selectable by either its physical position or
  BASIC line 20.
- Fail-closed handling of reordered fields, escaped command names, string line
  values and leading-zero raw numbers.
- Rejection of the new command while running.
- Acceptance of all 64 slots with the original termination command intact.
- Current controller with an original a148 debug executable: physical mode
  works and BASIC mode fails closed, without a silent physical fallback.

`host-cli-check.json` summarizes a separate **24/24 passing host and CLI test
run**, without failures, skips or cancellations. This file is explicitly an
observed-result summary, not a verbatim test log.

Reproduce the independent checks with a checkout of the candidate and a
checkout of the baseline:

```sh
node independent-basic-lines-probe.mjs /path/to/candidate /path/to/a148-baseline
```

The harness builds and executes actual C programs with GCC, then removes its
temporary build files. It does not modify either checkout.

## Separate pre-existing continuation/ERL divergence

An initial debugger review probe failed its expected stdout comparison. Its
handler breakpoint itself correctly stopped at physical line 5 / BASIC line
80, depth 0. Subsequent comparison establishes that the expected ERL value was
correct for both pinned interpreters, while the compiler divergence predates
this feature:

```basic
10 ON ERROR GOTO 80
20 x%=1 DIV\

70 \0
80 PRINT ;ERR;":";ERL
90 END
```

| Route | Output |
| --- | --- |
| Baseline a148, native-bbcsdl, debug false/true | `18:20\r\n` |
| Baseline a148, binary64, debug false/true | `18:20\r\n` |
| Candidate 6196591, native-bbcsdl, debug false/true | `18:20\r\n` |
| Candidate 6196591, binary64, debug false/true | `18:20\r\n` |
| Pinned native BBCSDL | `18:70\r\n` |
| Pinned WASM BBCSDL | `18:70\r\n` |

The full ten-execution receipt, exact source and generated C hashes are in
`continuation-erl-baseline.json`. Both non-debug generated C hashes are
unchanged between baseline and candidate. The original, narrower five-route
observation is retained in `provisional-erl-expectation.json`; it is not erased
or counted as a passing language-parity check.

```sh
node continuation-erl-baseline.mjs /path/to/a148-baseline /path/to/candidate
```

The candidate checkout must have the pinned native and WASM interpreter builds
available for this separate diagnostic harness. The result is a confirmed
pre-existing compiler divergence for the bounded Priority 14 follow-up; no
error-line implementation change was made during this debugger review.

## Limits

These are local Linux x64 executable checks. They do not replace the required
current-head/current-base hosted platform gate or establish sanitizer success.
No GitHub state or implementation files were changed by this review.
