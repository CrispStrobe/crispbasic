# Array runtime component

Local checkpoints `3e1e60d`, `ba67482`, `6784891`, `91ff988` preserve the
fixtures, exact separator mappings, runtime implementation and corrected new
target-boundary assertion. Final local source tree:
`fb61daaf544fca0f72c37739fe49e5a572f96265` (remote head `8f4c67ca`).

All 33 programs matched native and WASM interpreters and both compiled
profiles: 132 executions. The 12 additional rank probes agree on both
references. The core run passed 66 ASan/UBSan executions and 14 allocation
tests, with one failure in a newly added compact diagnostic-location assertion.
The existing compact compiler diagnoses a string DIM constant during discovery
at line 2, column 9; the new assertion was corrected to preserve that location.
The targeted replay passes. `core.log` retains the initial 80-pass/1-fail run;
`target-boundaries.log` retains the corrected target test. A final integrated
full-suite run is required separately.

Historical DIM-string/query-string source equality is recorded in
`original-preservation.json`. Rejected owned strings are released before type
errors; incompatible re-DIM preserves the live shape/values; extra subscripts
fail before their expression and missing subscripts after supplied expressions.
