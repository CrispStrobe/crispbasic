#!/usr/bin/env python3
"""Verify local STM32 firmware and RP2040 SRAM loader outputs and manifests."""
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import zipfile

root = Path(__file__).resolve().parent
source = json.loads((root / "local-source-identity.json").read_text())
provenance = json.loads((root / "local-build-provenance.json").read_text())
assert source["compilerCommit"] == provenance["compilerCommit"] == "25da378c7b75328a7f11d128288b4f8cb46a6d9a"
spec = importlib.util.spec_from_file_location("sdk_build", root / "source-snapshot/scripts/build-sdk-target.py")
sdk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sdk)
targets, members = [], []
for target in ("stm32", "rp2040-sram"):
    directory = root / f"local-{target}"
    receipt = json.loads((directory / "receipt.json").read_text())
    assert receipt["target"] == target and receipt["status"] == "built"
    assert receipt["validation"] == {"status": "build-only", "simulator": "not-run", "hardware": "not-run"}
    for artifact in receipt["artifacts"]:
        data = (directory / Path(artifact["path"]).name).read_bytes()
        assert len(data) == artifact["bytes"]
        assert hashlib.sha256(data).hexdigest() == artifact["sha256"]
    result = {"target": target, "fixture": provenance["targets"][target]["fixture"],
              "receipt": f"local-{target}/receipt.json", "numericProfile": receipt["metadata"]["numericProfile"],
              "artifacts": [{k: v for k, v in a.items() if k != "path"} for a in receipt["artifacts"]],
              "validation": {"status": "build-and-package-verified", "simulator": "not-run", "hardware": "not-run"}}
    if target == "stm32":
        board = sdk.CONFIG["boards"][target]
        actual = sdk.inspect_elf((directory / "stm32.elf").read_bytes(), board)
        assert actual == receipt["resources"]
        with zipfile.ZipFile(directory / "stm32.zip") as package:
            manifest = json.loads(package.read("flash.json"))
            assert manifest["target"] == target and manifest["mcu"] == board["mcu"]
            assert len(manifest["images"]) == 1
            image = manifest["images"][0]
            data = package.read(image["file"])
            assert len(data) == image["bytes"] and hashlib.sha256(data).hexdigest() == image["sha256"]
        result.update(resources=actual, flashImages=manifest["images"])
    else:
        image = json.loads((directory / "portable.image.json").read_text())
        assert image["target"] == target and image["elfMachine"] == 40
        assert image["ramSize"] == 264 * 1024 and image["stackTop"] - image["stackBottom"] == 16 * 1024
        elf = (directory / "portable.elf").read_bytes()
        assert elf[:6] == b"\x7fELF\x01\x01" and struct.unpack_from("<H", elf, 18)[0] == 40
        assert struct.unpack_from("<I", elf, 24)[0] == image["entry"]
        populated = [(s["addr"], base64.b64decode(s["bytes"])) for s in image["segments"] if s["bytes"]]
        top = max(addr + len(data) for addr, data in populated)
        raw = bytearray(top - image["ramOrigin"])
        for addr, data in populated:
            raw[addr - image["ramOrigin"]:addr - image["ramOrigin"] + len(data)] = data
        assert bytes(raw) == (directory / "portable.bin").read_bytes()
        assert struct.unpack_from("<II", raw) == (image["stackTop"], image["entry"])
        assert all(s["addr"] >= image["ramOrigin"] and s["addr"] + s["memSize"] <= image["stackBottom"] for s in image["segments"])
        result["image"] = {k: v for k, v in image.items() if k != "segments"}
    targets.append(result)
    for path in sorted(directory.iterdir()):
        assert path.is_file(), path
        data = path.read_bytes()
        members.append({"path": str(path.relative_to(root)), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
record = {"schemaVersion": 1, "actualBuildCommit": source["compilerCommit"], "trackedSourceFilesVerified": source["trackedFilesVerified"],
          "scope": "Local real-toolchain builds using the exact source archive and already-downloaded ARM GCC/newlib; no execution or hardware test.",
          "targets": targets, "members": members}
(root / "local-qualification.json").write_text(json.dumps(record, indent=2) + "\n")
print(json.dumps({"targets": [t["target"] for t in targets], "artifactMembersVerified": len(members)}, indent=2))
