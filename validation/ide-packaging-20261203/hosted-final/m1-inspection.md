# Independent M1 delivery archive review

## Result and scope

**Passed.** The downloaded macOS ARM64 artifact and its contained IDE app archive match the exact frozen source and CI receipts. The prepared independent inspector passed on its first run. It used Python's standard ZIP, plist, hash and binary readers and immutable Git objects; it did not import the production package decoder or execute the delivered binaries. This review made no candidate-tree, source or remote changes.

Three evidence levels remain separate: independent inspection of the delivered bytes, native macOS execution and signing checks recorded by CI, and the full original-SDLIDE GUI workflow, which remains unqualified on macOS.

## Exact provenance

| Item | Identity |
| --- | --- |
| Source head | `4bc2457a0206d443a9162d075f424fe5dc2192d6` |
| Source tree | `8cd671dbfaceea604693a071b2de7c431dd8702b` |
| Base main | `8f705a6630ce8d3eb77e12cefaecfeae9452aefa` |
| Tested merge | `82c62fd565be5c3accc45264ffd7fe9252b2fd4f` |
| Workflow / attempt / job | `47161831180` / `2` / `144485247964` |
| Artifact | `15760470132` |
| Artifact created | `2026-12-03T18:29:45Z` |
| Artifact expires | **`2027-01-02T18:29:42Z`** |

The artifact is named `crispbasic-native-sdl-macos-arm64-82c62fd565be5c3accc45264ffd7fe9252b2fd4f`. Independently retrieved public artifact metadata agrees with the downloaded size, digest, run and source head. The first M1 job was cancelled before runner assignment; root retried that job only. The inspector's job/attempt labels were updated before inspection, with the source and package expectations unchanged.

[Delivered artifact](https://github.com/CrispStrobe/crispbasic/actions/runs/47161831180/artifacts/15760470132) · [Native M1 job](https://github.com/CrispStrobe/crispbasic/actions/runs/47161831180/job/144485247964)

## Independent archive and resource checks

| Archive | Bytes | Entries | SHA-256 |
| --- | ---: | ---: | --- |
| Actions artifact | 7,862,395 | 140 | `675d5f9d70b869452c33da10b2303105e53a77c6cb13ff840eb9cdbc432d8113` |
| `CrispBASIC-IDE-macos-arm64.app.zip` | 6,199,251 | 61 | `8111bc0d4ebfe788211600277bcbbe60143cbb827a77d9a29d835d4d40d619d7` |

The outer ZIP passed independent CRC, path and alias checks. The inner archive's exact byte count and SHA-256 match the package receipt. Its complete entry set matches the expected app layout, including POSIX entry types and modes, with no missing or extra entries, duplicates, case-fold/NFC aliases or escaping paths.

All **55 staged inventory files** match their delivered app counterparts byte-for-byte. The inspector additionally compared all **27 upstream resources** directly with immutable BBCSDL Git bytes at `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, and both embedded font notices with their locked text. Original `examples/tools/SDLIDE.bbc` is **137,727 bytes**, SHA-256 `9544c4d7e03d287c3c01914ec1b1404bff39eb5bdafdfc9892cddf92ddcb56dc`.

The exact 64-byte descriptor is retained in `inspection/entrypoint.txt`; its three newline-terminated lines are:

```text
CRISPBASIC-SDL-ENTRY-1
binary
runtime/examples/tools/SDLIDE.bbc
```

It is stored at `CrispBASIC.app/Contents/Resources/crispbasic/entrypoint`. The compatibility link `Contents/Resources/bbcsdl` is a POSIX symlink with mode `0120777` and the exact relative target `../MacOS/bbcsdl`. It resolves to the packaged runtime, and the same target is recorded in `CodeResources`. Runtime and launcher modes are `0100755`; other regular entries are `0100644`.

Both packaged executables are thin ARM64 Mach-O images with bounded load commands, one entrypoint and a nonempty bounded code-signature blob. `Info.plist` names `launcher` and bundle type `APPL`. Both binaries declare **minimum macOS 15.0.0**, built with SDK 15.5.0. Older-macOS compatibility is therefore not established for this delivered build. Blob presence and resource-plist contents are structural observations; this Linux inspection does not cryptographically verify Apple signatures.

## Native CI evidence and linkage to delivery

The exact native job passed **65 of 67 tests**, with **zero failures** and **two explicit Linux-subreaper topology skips**. Its three TAP blocks are 6/6, 46/48 with those two skips, and 13/13. Successful native checks include real ZIP extraction and app relocation, compatibility-link signing and seal-tamper rejection, resource-seal tests, and refusal of corrupt IDE stages while preserving an existing output. The job also generated the actual unchanged-SDLIDE package through the CLI.

The delivered package receipt records ad-hoc signing and native archive verification with `signatureVerified: true` and `payloadBytesVerified: true`; no stapled ticket or notarization is recorded. These are native CI signing results, separate from the offline inspection.

The delivered generic SDL execution receipt records native `darwin/arm64` execution at the exact tested merge: **10 direct runs plus 20 relocated runs** across ten cases. Its runtime receipt matches the delivered base receipt, and its executed runtime hash matches the `bbcsdl` inside the delivered IDE app. All **113 recorded source-input hashes** match the frozen head. This links the generic runtime execution to the shipped runtime; it does not establish execution of the original SDLIDE GUI.

The exact native log is already retained by qualification at `repaired-4bc2457/macos-arm64-success.log`: **168,740 bytes**, SHA-256 `280af858da877d42137fcc3487eea045a78c505334dfcfdbd454199fb4451814`. `inspection/native-job-proof.json` records its successful check lines and provenance.

## Limits and retained proof

No packaged SDLIDE startup, editing lifecycle, Finder launch, or Gatekeeper/quarantine installation was executed in this review or established by these macOS checks. Developer ID distribution, notarization and the complete M1 IDE GUI workflow remain separate qualification work. The native fixture tests do not establish native Intel execution merely by producing an x64-labelled fixture archive.

The inspector SHA-256 is `900c7aba188d08791537b371b34f7e76c265c029e364f3575ad6aabe725ee07b`. Prepared expectations and frozen source hashes are in `prepared-inputs-attempt2.json`; detailed independent results are in `inspection/inspection.json`. Exact raw receipts, descriptor, plist files, inventory, frozen manifests and native linkage proof are retained alongside them.

`publish-manifest.json` is the explicit small-file handoff list. Copy that manifest and only its listed files for publication. The original outer and inner ZIPs remain separately available in the inspection directory and are excluded from this evidence bundle. No signed transport URL, SAS, bearer token or download response is included; `artifact-metadata.json` contains only stable public GitHub API metadata.
