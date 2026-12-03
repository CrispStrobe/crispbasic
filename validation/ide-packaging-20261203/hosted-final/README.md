# Hosted IDE packaging qualification and integration

PR [#79](https://github.com/CrispStrobe/crispbasic/pull/79) passed all **27 selected hosted jobs**, passed the unmodified trusted merge policy and an independent review of its actual read ledger, then merged at **7d4e5a5e2db456eb9a9e294c439541b0afc4c173**. GitHub also records PR [#78](https://github.com/CrispStrobe/crispbasic/pull/78) as merged through the preserved history.

This evidence directory was added separately after integration. It does not alter the qualified source tree. [qualification-summary.json](qualification-summary.json), [actual-integration.json](actual-integration.json), and [local-integration.json](local-integration.json) bind the outcome.

## Exact identity and merge result

| Item | Verified value |
| --- | --- |
| Frozen PR #79 head | 4bc2457a0206d443a9162d075f424fe5dc2192d6 |
| Actual base and trusted policy source | 8f705a6630ce8d3eb77e12cefaecfeae9452aefa |
| Tested merge checkout | 82c62fd565be5c3accc45264ffd7fe9252b2fd4f |
| Qualified and actual merged tree | 8cd671dbfaceea604693a071b2de7c431dd8702b |
| Actual merge commit | 7d4e5a5e2db456eb9a9e294c439541b0afc4c173 |
| Ordered actual parents | 8f705a66, then 4bc2457a |
| PR #79 merged | 2026-12-03 19:59:03 CET |
| PR #78 recorded merged | 2026-12-03 19:59:05 CET; exact head 9d802f3497dc347d0bfa4a6e320c2103281eda3b |

Local Git independently confirmed the ordered parents/tree, clean source worktree and preserved ancestry of 4bc2457a, 9d802f3, 8f705a66 and b02dd756. Human-readable merge times above use CET (UTC+1); raw receipts and other timestamps retain UTC.

## Unchanged trusted qualification

The policy was read from actual main 8f705a66 and retained unchanged: SHA-256 **bd1f12ececb983c0ba6057072a54fdd1c1037e06fb069b2af518ac2aacb384ac**, 24,468 bytes. Labels ci:compiler and ci:compact selected 27 jobs. The policy performed **77 fresh GETs**, including **35 immutable checkout-log reads** covering 27 latest selected jobs plus eight carried-forward successful siblings from the two narrow retries. Every checkout identity was exactly 82c62fd5.

Both full mutable snapshots and the final preflight passed. The local proof intercepted the exact head-leased PUT as request 78 and did not send it. An independent audit verified every request, dispatch ledger, reply/response hash, timestamp order, all 27 latest jobs, ordered integration parents/tree and the absence of a transported mutation. Root then performed a fresh final preflight and sent the head-leased merge. Original preflight, actual mutation receipt, remote post-merge verification and local ancestry verification are preserved.

The [trusted policy report](trusted-policy-report.json) has SHA-256 **e25197c2fc465da26075bfda33c62e577003b8bf00bcd97bb88b25d608ca1b77**. See [independent-proof-review.json](independent-proof-review.json) for the independently checked 27-job inventory and complete source/transport hash bindings.

## Verified tests and their scope

| Selected evidence | Observed result |
| --- | --- |
| Linux source suite and exact consumer export | 465 passed, one explicit native codesign/ditto Mac-only skip, zero failures |
| Final-tree consumer inventory | 1,276 files at tree 8cd671db; earlier local 1,274 count belongs to its earlier tested tree |
| Workflow contracts | 114 passed, zero skips |
| Native Linux x64 and ARM64 | 87 native tests each, zero failures/skips |
| Broader compiler on Linux x64 and ARM64 | 2,100 passed and 39 explicit skips each; zero failures |
| Native compiler parity on Linux x64 and ARM64 | 1,433 passed each, zero skips |
| Restricted WASM compiler parity | 1,324 passed, zero skips |
| Compact target selection | 139 passed, zero skips |
| Native SDL on Linux x64 and ARM64 | 39 passed on each host, zero skips |
| Packaged original SDLIDE Linux x64 GUI | All 16 workflow checks passed |
| Independent downloaded Linux artifact inspection | All 66 byte/provenance checks passed |
| macOS SDL on ARM64 and x64 | 65 passed and two explicit Linux-only skips each, zero failures |
| Windows SDL on ARM64 and x64 | 52 passed and five explicit platform skips each; all four Windows launcher lifetime tests passed |
| Cortex-A7 replacement | Native guest 87/87 and compiler CPU parity 1,430/1,430, zero skips |

[Selected-job test results](selected-job-test-results.json) preserve the original per-suite TAP totals, explicit skip reasons, raw log hashes and job links for all 27 selected jobs. These are repeated platform/suite executions, not a deduplicated global test total.

**This final evidence supersedes the pre-CI status language in the merged IDE guide for native macOS signing/archive gates and Windows lifetime gates: those selected native gates have now passed.** Full original SDLIDE GUI interaction on macOS and Windows remains open.

## Delivered Linux and M1 development artifacts

[artifacts.json](artifacts.json) retains stable GitHub metadata, complete digests and each exact expiry. Native package ZIPs are not committed into this evidence directory.

| Artifact | Exact scope and expiry |
| --- | --- |
| [Linux x64 artifact 15756077385](https://github.com/CrispStrobe/crispbasic/actions/runs/47161831180/artifacts/15756077385) | 8,655,384 bytes; SHA-256 49df2cecf851b4149b1cbd87a13e29ff6141117c90a7307519d72282e6a59568; expires 2026-12-17T17:46:53Z |
| [M1 artifact 15760470132](https://github.com/CrispStrobe/crispbasic/actions/runs/47161831180/artifacts/15760470132) | 7,862,395 bytes; SHA-256 675d5f9d70b869452c33da10b2303105e53a77c6cb13ff840eb9cdbc432d8113; expires 2027-01-02T18:29:42Z |

The [Linux inspection](linux-inspection.md) independently verifies the delivered package, runtime, locked original SDLIDE, resource inventory and all 16 original GUI checks. The workflow opens a filename containing spaces, edits/saves exact independently specified bytes, runs with F9, observes a separate child exit status zero, returns to the editor, quits normally, and reopens/runs in a second uninstrumented package invocation. Both extracted-runtime cleanup checks passed. This is Linux x64 offscreen/software SDL; native window-manager behavior and file-picker/debugger/add-in interactions remain outside this bounded workflow.

![Original SDLIDE after saving and running the edited program](linux-gui-returned.png)

The [M1 inspection](m1-inspection.md) uses independent standard Python ZIP/plist/Mach-O/hash parsing. It verifies the 6,199,251-byte inner IDE ZIP, all 55 staged files, 27 original upstream resources, two embedded font notices, original SDLIDE bytes, descriptor, receipts, executable modes and internal runtime link. Both executables declare **minimum macOS 15.0**, SDK 15.5. The app is **ad-hoc signed**, without Developer ID notarization or a stapled ticket. Its native execution receipt matches the delivered runtime and all 113 frozen source inputs, with 10 direct and 20 relocated generic application executions. Native signing/archive assertions ran on the real macOS host; this offline inspection did not claim to execute macOS signing tools on Linux.

These are CI development artifacts, not versioned releases. Complete original SDLIDE GUI operation on macOS/Windows, full browser IDE interaction, installation/release qualification, and independent BASIC-to-C compilation of the entire IDE remain separate work.

## Preserved failures and narrow retries

The earlier PR #79 head 7ace3583 failed the real Linux package test with “Invalid owned process identity.” The hosted log did not print the offending host record. An independent inert reproduction demonstrated rejection of valid unowned kernel group/session zero records; that parser behavior was repaired and covered by three regressions. The raw failure, first-checkout proof and reproduction are preserved separately from the repaired head. The original failure had 39 tests: 38 passed, one failed, zero skips. Root also shortened the GUI work path to stay inside the unchanged upstream command buffer and qualified the repaired head afresh.

On the repaired head, the original M1 job was cancelled before runner assignment: runner ID zero, no steps, no available job log. Its replacement passed in 2m25s. The original Cortex-A7 job spent 18m43s fetching 52.9 MB and was cancelled around its unchanged 20-minute limit as the cross-build step was finishing. The log printed a Built marker immediately before cancellation, but the build step did not complete; required guest/parity steps never ran. Its completed source/export checks had passed. The replacement fetched the same dependencies in one second and passed in 4m33s. No source, assertions, runner labels or timeout settings changed for those retries. All eight carried-forward sibling logs were verified byte-for-byte against their original job logs. [retry-diagnostics.json](retry-diagnostics.json) distinguishes observations, bounded inference and completed replacement results.

The earlier #78 old-base qualification and its correct live-main rejection remain in the already merged validation evidence. That historical result was not reused as qualification for the new composition.

## Complete original evidence

[complete-evidence.tar.xz](complete-evidence.tar.xz) contains **575 exact original files**, including all polling snapshots, original failures, complete job logs, unchanged trusted policy, broker/helpers, every request/transport/reply/response, the independent audit sources/results, root's actual merge receipts, and safe Linux/M1 inspection material. Raw BASIC and capture bytes remain inside this archive; the directory attributes preserve exact bytes across checkout platforms.

[archive-manifest.json](archive-manifest.json) records every member hash and the compressed/decompressed tar hashes. The archive was decompressed and **every entry hash was verified**. Its compressed size is **3,196,892 bytes**; SHA-256 **35177ba3645bb852c8d499b960d12909011973e1b4912f5d8f3ee7e3629e1414**. Temporary signed download references and native package ZIPs are excluded.

[publication-manifest.json](publication-manifest.json) binds all top-level deliverable bytes; it excludes only its own self-hash. This publication is intended for the separate evidence branch based on the actual merge, under validation/ide-packaging-20261203/hosted-final.
