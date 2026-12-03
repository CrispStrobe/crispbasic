# Hosted Linux x64 SDLIDE evidence inspection

The uploaded package from GitHub Actions run 47161831180, job 144451374196, artifact 15756077385 independently passes all 66 byte/provenance checks in this review. Its original GUI report records all 16 interaction checks passed. Candidate head is `4bc2457a0206d443a9162d075f424fe5dc2192d6`; actual checkout is test merge `82c62fd565be5c3accc45264ffd7fe9252b2fd4f`, tree `8cd671dbfaceea604693a071b2de7c431dd8702b`.

The downloaded original ZIP is 8,655,384 bytes, SHA-256 `49df2cecf851b4149b1cbd87a13e29ff6141117c90a7307519d72282e6a59568`, matching GitHub's artifact metadata. The unchanged raw job log, raw report, receipt bytes, event/child-exit logs, saved source bytes and original PPM pixels are preserved. No downloaded native binary was executed during inspection. Temporary download URLs or credentials are not retained here.

The hosted GCC 13.3 compiler on Ubuntu 24.04 produced a 5,413,946-byte package, SHA-256 `0cd9ac0d1be91612910d6d12cc7cfeaff289b3644feb88cb4242e240284709f6`. Its runtime SHA-256 is `e0b98576e8a4abd1bd9b28f7191256ad0edfdc5d04a3a529b13930f2f78b6fda`; this is the standard hosted build, distinct from the local diagnostic-prefix artifact. The original 137,727-byte SDLIDE remains exactly SHA-256 `9544c4d7e03d287c3c01914ec1b1404bff39eb5bdafdfc9892cddf92ddcb56dc`.

Independent parsing verifies all 49 embedded package entries, including 48 resources/runtime files, the exact binary entry descriptor and native launcher stub. Base/stage receipts, original resource inventory and all file lengths/hashes agree. Companion native receipts bind the same package and stage to the exact selected merge/tree; the installed test removed its input stage before running.

Saved source matches the independently authored 120-byte CRLF buffer. Editor PID 6589 alone receives events; generated child PID 6602 has a separate passive exit record with code 0. Both package invocations exit normally, both stdout streams contain the exact completion marker, and the final one-byte marker is `51` hexadecimal. The preference copy matches the runtime-written file. Hosted cleanup predicates passed and no extracted runtime appears in the upload; this offline inspection does not access the finished runner process table.

The three PNGs losslessly encode the uploaded PPM captures. The returned screenshot was visually inspected and shows the five edited statements and trailing blank line in SDLIDE after child execution.

Scope remains Linux x64 offscreen/software SDL, command-line open, keyboard edit/save/F9/run/return/normal quit/preferences and one uninstrumented reopen/run. Native window-manager behavior, file-picker/debugger/add-in interactions, other platforms and full release qualification remain separate. This does not claim independent BASIC-to-C compilation of SDLIDE.
