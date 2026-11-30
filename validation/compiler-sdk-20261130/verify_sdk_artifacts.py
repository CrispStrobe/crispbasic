#!/usr/bin/env python3
"""Verify saved SDK Actions archives against receipt hashes and flash maps."""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path, PurePosixPath
import subprocess
import zipfile

PIN = "4fce04bf55990ac15da949f78adba841b0375fc4"
TARGETS = {"microbit-v2", "esp8266", "stm32", "pybadge", "esp32", "esp32-c3", "esp32-s3"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def members(data):
    result = {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for entry in archive.infolist():
            name = PurePosixPath(entry.filename)
            assert not name.is_absolute() and ".." not in name.parts, entry.filename
            assert entry.filename not in result, entry.filename
            if entry.is_dir():
                continue
            result[entry.filename] = archive.read(entry)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("compiler", type=Path)
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    root = args.directory.resolve()
    compiler = args.compiler.resolve()
    run = json.loads((root / "run-46368119226.json").read_text())
    assert run["head_sha"] == PIN and run["conclusion"] == "success"
    trees = json.loads((root / "head-merge-equivalence.json").read_text())
    assert trees["headCommit"]["sha"] == PIN
    assert trees["headCommit"]["tree"]["sha"] == trees["mergeCommit"]["tree"]["sha"]
    checkout = trees["mergeCommit"]["sha"]
    source_hashes = {}
    for name in ("scripts/build-sdk-target.py", "src/compiler/sdk-boards.json", "examples/compiler/targets/numeric.bas"):
        expected = subprocess.check_output(["git", "-C", str(compiler), "show", f"{PIN}:{name}"])
        actual = (compiler / name).read_bytes()
        assert expected == actual, f"Changed verifier input: {name}"
        source_hashes[name] = digest(expected)
    spec = importlib.util.spec_from_file_location("sdk_build", compiler / "scripts/build-sdk-target.py")
    sdk = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sdk)
    actions = json.loads((root / "artifacts.json").read_text())["artifacts"]
    boards = []
    member_manifest = []
    for artifact in actions:
        assert artifact["workflow_run"]["head_sha"] == PIN
        assert artifact["workflow_run"]["id"] == run["id"]
        assert artifact["name"].endswith(checkout)
        archive_path = root / "archives" / f"{artifact['id']}.zip"
        blob = archive_path.read_bytes()
        assert digest(blob) == artifact["digest"].removeprefix("sha256:"), archive_path
        assert len(blob) == artifact["size_in_bytes"], archive_path
        saved = members(blob)
        receipt_paths = [key for key in saved if PurePosixPath(key).name == "receipt.json"]
        assert len(receipt_paths) == 1, receipt_paths
        receipt = json.loads(saved[receipt_paths[0]])
        target = receipt["target"]
        assert target in TARGETS and receipt["status"] == "built", target
        assert checkout in (root / "logs" / f"{target}.log").read_text()
        assert receipt["validation"] == {"status": "build-only", "simulator": "not-run", "hardware": "not-run"}
        board = sdk.CONFIG["boards"][target]
        by_name = {PurePosixPath(name).name: data for name, data in saved.items()}
        assert len(by_name) == len(saved), "Colliding basenames"
        for item in receipt["artifacts"]:
            data = by_name[Path(item["path"]).name]
            assert len(data) == item["bytes"] and digest(data) == item["sha256"], item
        elf_item = next(item for item in receipt["artifacts"] if item["format"] == "elf")
        resources = sdk.inspect_elf(by_name[Path(elf_item["path"]).name], board)
        assert resources == receipt["resources"], target
        package_item = next(item for item in receipt["artifacts"] if item["format"] == "firmware-zip")
        package = members(by_name[Path(package_item["path"]).name])
        flash = json.loads(package["flash.json"])
        assert flash["target"] == target and flash["mcu"] == board["mcu"], target
        image_names = set()
        ranges = []
        for image in flash["images"]:
            data = package[image["file"]]
            assert len(data) == image["bytes"] and digest(data) == image["sha256"], image
            assert image["file"] not in image_names
            image_names.add(image["file"])
            if image["offset"] is not None:
                ranges.append((image["offset"], image["offset"] + len(data)))
        assert sum(image["role"] == "application" for image in flash["images"]) == 1
        ranges.sort()
        assert all(a[1] <= b[0] for a, b in zip(ranges, ranges[1:])), target
        if target.startswith("esp32"):
            assert image_names == {"bootloader.bin", "partitions.bin", "boot_app0.bin", "firmware.bin"}
            assert flash["upload"]["tool"] == "esptool"
        extracted = root / "artifacts" / target
        for name, data in saved.items():
            path = extracted / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            member_manifest.append({"path": str(path.relative_to(root)), "bytes": len(data), "sha256": digest(data)})
        boards.append({"target": target, "mcu": board["mcu"], "platform": board["platform"],
                       "sdkBoard": board["board"], "resources": resources,
                       "numericProfile": receipt["metadata"]["numericProfile"],
                       "generatedCSha256": digest(by_name[Path(receipt["c"]).name]),
                       "flashImages": flash["images"], "flashUpload": flash.get("upload"),
                       "artifacts": [{k: value for k, value in item.items() if k != "path"} for item in receipt["artifacts"]],
                       "githubArtifact": artifact,
                       "validation": {"status": "build-and-package-verified", "simulator": "not-run", "hardware": "not-run"}})
    assert {board["target"] for board in boards} == TARGETS
    assert len(boards) == 7
    result = {"schemaVersion": 1, "source": {"repository": "CrispStrobe/crispbasic", "headCommit": PIN,
              "checkoutCommit": checkout, "tree": trees["headCommit"]["tree"]["sha"],
              "sha256": source_hashes}, "runId": 46368119226,
              "scope": "Real SDK compile/link and package/resource verification. No emulator or physical board execution.",
              "boards": sorted(boards, key=lambda value: value["target"]), "members": member_manifest}
    (root / "qualification.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"sdkBuildsPassed": len(boards), "verifiedArtifactMembers": len(member_manifest),
                      "boards": [{"target": b["target"], **b["resources"]} for b in result["boards"]]}, indent=2))


if __name__ == "__main__":
    main()
