#!/usr/bin/env python3
"""Check the saved direct-target outputs from compiler array-initializer CI."""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path, PurePosixPath
import struct
import zipfile

PIN = "25da378c7b75328a7f11d128288b4f8cb46a6d9a"
RUN = 46370144111
SDK = {"microbit-v2", "esp8266", "stm32", "pybadge", "esp32", "esp32-c3", "esp32-s3"}
LINUX = {"lx386": (3, "<"), "lxthumb2": (40, "<"), "lxppc": (20, ">"), "lx68k": (4, ">")}
WASM = {"wasm32-wasi", "wasm32-brickwright"}
EXPECTED = b"CrispBASIC target qualification\r\n        55\r\n      3.75\r\n"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def unpack(data):
    result = {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for entry in archive.infolist():
            name = PurePosixPath(entry.filename)
            assert not name.is_absolute() and ".." not in name.parts, entry.filename
            assert entry.filename not in result, entry.filename
            if not entry.is_dir():
                result[entry.filename] = archive.read(entry)
    return result


def linux_elf(data, target):
    machine, endian = LINUX[target]
    assert data[:5] == b"\x7fELF\x01"
    assert data[5] == (1 if endian == "<" else 2)
    kind, actual_machine = struct.unpack_from(endian + "HH", data, 16)
    assert kind == 2 and actual_machine == machine
    entry, phoff = struct.unpack_from(endian + "II", data, 24)
    phentsize, phnum = struct.unpack_from(endian + "HH", data, 42)
    assert phentsize >= 32 and phoff + phnum * phentsize <= len(data)
    headers = [struct.unpack_from(endian + "8I", data, phoff + i * phentsize) for i in range(phnum)]
    assert not any(header[0] == 3 for header in headers), "PT_INTERP in static ELF"
    assert any(h[0] == 1 and h[6] & 1 and h[2] <= entry < h[2] + h[5] for h in headers)
    return {"class": 32, "endian": "little" if endian == "<" else "big", "machine": machine,
            "entry": entry, "static": True, "loadableSegments": sum(h[0] == 1 for h in headers)}


def compiler_comments(data):
    endian = "<" if data[5] == 1 else ">"
    shoff = struct.unpack_from(endian + "I", data, 32)[0]
    entsize, count, names_index = struct.unpack_from(endian + "HHH", data, 46)
    rows = [struct.unpack_from(endian + "10I", data, shoff + i * entsize) for i in range(count)]
    names = rows[names_index]
    strings = data[names[4]:names[4] + names[5]]
    for section in rows:
        if strings[section[0]:].split(b"\0", 1)[0] == b".comment":
            values = data[section[4]:section[4] + section[5]].split(b"\0")
            return sorted({v.decode(errors="replace") for v in values if v.startswith(b"GCC:")})
    return []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    root = args.directory.resolve()
    run = json.loads((root / f"run-{RUN}.json").read_text())
    assert run["id"] == RUN and run["head_sha"] == PIN and run["conclusion"] == "success"
    proof = json.loads((root / "head-merge-equivalence.json").read_text())
    assert proof["headCommit"]["sha"] == PIN
    assert proof["headCommit"]["tree"]["sha"] == proof["mergeCommit"]["tree"]["sha"]
    checkout = proof["mergeCommit"]["sha"]
    jobs = json.loads((root / "jobs.json").read_text())["jobs"]
    assert len(jobs) == 12 and all(j["status"] == "completed" and j["conclusion"] == "success" for j in jobs)
    source = json.loads((root / "source-snapshot.json").read_text())
    assert source["commit"] == PIN
    for item in source["files"]:
        data = (root / "source-snapshot" / item["path"]).read_bytes()
        assert len(data) == item["bytes"] and digest(data) == item["sha256"]
    spec = importlib.util.spec_from_file_location("sdk_build", root / "source-snapshot/scripts/build-sdk-target.py")
    sdk = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sdk)
    actions = json.loads((root / "artifacts.json").read_text())["artifacts"]
    assert len(actions) == 12
    results, manifest = [], []
    for artifact in actions:
        assert artifact["workflow_run"]["head_sha"] == PIN and artifact["workflow_run"]["id"] == RUN
        assert artifact["name"].endswith(checkout)
        label = artifact["name"].removeprefix("crispbasic-").removesuffix("-" + checkout)
        assert checkout in (root / "logs" / f"{label}.log").read_text()
        blob = (root / "archives" / f"{artifact['id']}.zip").read_bytes()
        assert len(blob) == artifact["size_in_bytes"] and digest(blob) == artifact["digest"].removeprefix("sha256:")
        saved = unpack(blob)
        by_name = {PurePosixPath(name).name: data for name, data in saved.items()}
        assert len(by_name) == len(saved), "Colliding basenames"
        receipts = []
        for name, data in saved.items():
            if name.endswith(".json"):
                value = json.loads(data)
                if isinstance(value, dict) and "artifacts" in value and value.get("target") in SDK | LINUX.keys() | WASM:
                    receipts.append(value)
        assert len(receipts) == (2 if label == "wasm" else 1)
        for receipt in receipts:
            target = receipt["target"]
            assert receipt["status"] == "built" and receipt["metadata"]["numericProfile"] == "binary64"
            assert receipt["metadata"]["independentImplementation"] is True
            assert receipt["metadata"]["interpreterEmbedded"] is False
            for item in receipt["artifacts"]:
                data = by_name[Path(item["path"]).name]
                assert len(data) == item["bytes"] and digest(data) == item["sha256"], item
            row = {"target": target, "toolchain": receipt["toolchain"], "numericProfile": "binary64",
                   "generatedCSha256": digest(by_name[Path(receipt["c"]).name]),
                   "artifacts": [{k: value for k, value in item.items() if k != "path"} for item in receipt["artifacts"]],
                   "githubArtifactId": artifact["id"], "receiptPath": f"artifacts/{label}/" +
                   ("receipt.json" if target not in WASM else target + ".json")}
            if target in SDK:
                board = sdk.CONFIG["boards"][target]
                elf = next(i for i in receipt["artifacts"] if i["format"] == "elf")
                resources = sdk.inspect_elf(by_name[Path(elf["path"]).name], board)
                assert resources == receipt["resources"]
                row["compilerIdentifiersFromElf"] = compiler_comments(by_name[Path(elf["path"]).name])
                package_item = next(i for i in receipt["artifacts"] if i["format"] == "firmware-zip")
                package = unpack(by_name[Path(package_item["path"]).name])
                flash = json.loads(package["flash.json"])
                assert flash["target"] == target and flash["mcu"] == board["mcu"]
                ranges, names = [], set()
                for item in flash["images"]:
                    data = package[item["file"]]
                    assert len(data) == item["bytes"] and digest(data) == item["sha256"]
                    assert item["file"] not in names
                    names.add(item["file"])
                    if item["offset"] is not None:
                        ranges.append((item["offset"], item["offset"] + len(data)))
                assert sum(i["role"] == "application" for i in flash["images"]) == 1
                ranges.sort()
                assert all(a[1] <= b[0] for a, b in zip(ranges, ranges[1:]))
                if target.startswith("esp32"):
                    assert names == {"bootloader.bin", "partitions.bin", "boot_app0.bin", "firmware.bin"}
                    assert flash["upload"]["tool"] == "esptool"
                row.update(mcu=board["mcu"], platform=board["platform"], sdkBoard=board["board"],
                           resources=resources, flashImages=flash["images"], flashUpload=flash.get("upload"),
                           validation={"status": "build-and-package-verified", "simulator": "not-run", "hardware": "not-run"})
            else:
                stdout = by_name["stdout" if target in LINUX else target + ".stdout"]
                assert stdout == EXPECTED, target
                row["execution"] = {"status": "exact-output-passed", "exitStatus": 0,
                                    "stdoutBytes": len(stdout), "stdoutSha256": digest(stdout),
                                    "evidence": "Successful Actions job and saved exact stdout; command failures are fatal in workflow."}
                if target in LINUX:
                    elf = next(i for i in receipt["artifacts"] if i["format"] == "elf")
                    row["elf"] = linux_elf(by_name[Path(elf["path"]).name], target)
                    row["compilerIdentifiersFromElf"] = compiler_comments(by_name[Path(elf["path"]).name])
                    row["execution"]["runtime"] = {"lx386": "qemu-i386", "lxthumb2": "qemu-arm", "lxppc": "qemu-ppc", "lx68k": "qemu-m68k"}[target]
                else:
                    wasm = next(i for i in receipt["artifacts"] if i["format"] == "wasm")
                    assert by_name[Path(wasm["path"]).name][:8] == b"\x00asm\x01\x00\x00\x00"
                    row["resources"] = receipt["resources"]
                    row["abi"] = receipt["abi"]
                    row["execution"]["runtime"] = "Node WASI / CrispBASIC import harness"
            results.append(row)
        for name, data in saved.items():
            path = root / "artifacts" / label / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            manifest.append({"path": str(path.relative_to(root)), "bytes": len(data), "sha256": digest(data)})
    assert len(results) == 13 and {r["target"] for r in results} == SDK | LINUX.keys() | WASM
    result = {"schemaVersion": 1, "source": {"repository": "CrispStrobe/crispbasic", "headCommit": PIN,
              "checkoutCommit": checkout, "tree": proof["headCommit"]["tree"]["sha"]}, "runId": RUN,
              "scope": "Seven SDK compile/link/package checks; four Linux QEMU and two WASM exact-output executions. No physical hardware.",
              "targets": sorted(results, key=lambda r: r["target"]), "members": manifest}
    (root / "qualification.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"sdkBuildsPassed": 7, "linuxExecutionsPassed": 4, "wasmExecutionsPassed": 2,
                      "verifiedArtifactMembers": len(manifest), "artifactMemberBytes": sum(m["bytes"] for m in manifest),
                      "sdkResources": [{"target": r["target"], **r["resources"]} for r in result["targets"] if r["target"] in SDK]}, indent=2))


if __name__ == "__main__":
    main()
