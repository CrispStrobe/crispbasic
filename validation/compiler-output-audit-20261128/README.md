# Compiler output audit checkpoint

Baseline: `15693cec5c790ee1b60370c19a817ddebc324536`.

This checkpoint records ongoing review, not completed qualification.

Review of the baseline and the unmerged `fix/thorough-audit-remediation`
branch identified these output paths requiring independent BBCSDL probes:

- `WIDTH` is parsed but generated as a discarded expression.
- Raw `VDU`, `PLOT`, `MOVE`, `DRAW` and `GCOL` output uses the text-output
  routine, affecting the column later used for PRINT comma alignment.
- `GCOL` accepts an unlimited argument list but generates at most two values.
- Empty VDU statements and missing or trailing comma separators are accepted.
- `GCOL` emits its command prefix before evaluating argument side effects.

Any corrections will be tested against the pinned native BBCSDL core and
binary64 WASM core, including byte output and runtime-error prefixes. The
unmerged compiler implementation is not being copied wholesale: current
qualified DATA, numeric formatting, storage conversions, and explicit native
file-I/O refusals must remain intact.

No completed test or semantic-equivalence result is claimed by this checkpoint.
