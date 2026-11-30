#!/usr/bin/env python3
"""Verify preserved general-CI evidence without executing retained binaries."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import tarfile
import zipfile


def sha(data):
    return hashlib.sha256(data).hexdigest()


def identity(data):
    return {"bytes": len(data), "sha256": sha(data)}


def verify_archive(root, spec):
    data = (root / spec["path"]).read_bytes()
    assert identity(data) == {k: spec[k] for k in ("bytes", "sha256")}, spec["path"]
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:xz") as archive:
        entries = [m for m in archive.getmembers() if m.isfile()]
        assert len(entries) == len(spec["members"])
        assert {m.name for m in entries} == {m["path"] for m in spec["members"]}
        expected = {m["path"]: m for m in spec["members"]}
        result = {}
        for item in entries:
            assert not PurePosixPath(item.name).is_absolute() and ".." not in PurePosixPath(item.name).parts
            body = archive.extractfile(item).read()
            assert identity(body) == {k: expected[item.name][k] for k in ("bytes", "sha256")}, item.name
            result[item.name] = body
        return result


def read_json(files, path):
    return json.loads(files[path])


def zip_members(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [i.filename for i in z.infolist() if not i.is_dir()]
        assert len(names) == len(set(names))
        for name in names:
            assert not PurePosixPath(name).is_absolute() and ".." not in PurePosixPath(name).parts
        return {name: z.read(name) for name in names}


def verify_board(files, folder, target, sources):
    receipt = read_json(files, folder + "/" + target + ".json")
    names = ["pins", "console", "decimal", "overflow", "formatted-data", "input", "arrays"]
    assert receipt["validation"]["status"] == "simulator-pin-trace-passed"
    assert [x["fixture"] for x in receipt["fixtures"]] == ["examples/compiler/" + n + ".bas" for n in names]
    for f in receipt["fixtures"]:
        assert f["sourceSha256"] == sources[f["fixture"]], f["fixture"]
        stem = target + "-" + Path(f["fixture"]).stem
        assert sha(files[folder + "/" + stem + ".c"]) == f["generatedCSha256"]
        assert f["validation"]["status"] == "simulator-pin-trace-passed"
        assert len(f["coldBoots"]) == f["validation"]["coldBoots"] == 2
        for a in f["build"]["artifacts"]:
            body = files[folder + "/" + Path(a["path"]).name]
            assert identity(body) == {k: a[k] for k in ("bytes", "sha256")}
            if a["format"] == "elf":
                assert body[:4] == b"\x7fELF" and body[4] == 1
                assert int.from_bytes(body[18:20], "little") == (83 if target == "arduino-uno" else 40)
        resources = f["build"].get("resources")
        if resources:
            assert resources["flashBytes"] <= resources["flashLimitBytes"]
            assert resources["staticRamBytes"] <= resources["staticRamLimitBytes"]
        for boot in f["coldBoots"]:
            if f["validation"]["uartComparison"] == "exact-bytes":
                assert boot["output"] == f["reference"]["output"]
            else:
                assert boot["programOutput"] == f["reference"]["output"]
                assert "numeric overflow or domain error" in boot["runtimeDiagnostic"]
            assert all(abs(x["errorMs"]) <= f["validation"]["timingToleranceMs"] for x in boot["intervals"])
            if "uartInput" in boot:
                assert len(boot["uartInput"]) == 3 and sum(x["bytes"] for x in boot["uartInput"]) == 28
    return {"target": target, "fixtures": len(names), "coldBoots": 14, "status": receipt["validation"]["status"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    root = args.root
    manifest = json.loads((root / "archive-manifest.json").read_text())
    files = verify_archive(root, manifest)
    provenance = json.loads((root / "source-provenance.json").read_text())
    equivalence = json.loads((root / "head-merge-equivalence.json").read_text())
    assert provenance["trackedChanges"] == ""
    assert equivalence["implementation"] == provenance["implementation"]
    assert equivalence["implementationTree"] == equivalence["syntheticMergeTree"] == provenance["tree"]
    assert all(x["testedTree"] == x["finalTree"] for x in provenance["unchangedComponentTrees"].values())
    run = read_json(files, "ci/run.json")
    jobs = read_json(files, "ci/jobs.json")
    assert run["head_sha"] == provenance["implementation"] and run["conclusion"] == "success"
    assert all(j["conclusion"] in ("success", "skipped") for j in jobs)
    artifacts = read_json(files, "ci/artifacts.json")["artifacts"]
    downloads = read_json(files, "ci/downloads.json")
    for artifact in artifacts:
        path = downloads[str(artifact["id"])]
        body = files[path]
        assert len(body) == artifact["size_in_bytes"]
        assert sha(body) == artifact["digest"].removeprefix("sha256:")
        for name, content in zip_members(body).items():
            assert identity(content) == manifest["zipMembers"][path][name]
    wasm = read_json(files, "artifacts/wasm/build.json")
    assert sha(files["artifacts/wasm/crispbasic.mjs"]) == wasm["moduleSha256"]
    assert sha(files["artifacts/wasm/crispbasic.wasm"]) == wasm["wasmSha256"]
    assert all(provenance["sources"][x["path"]] == x["sha256"] for x in wasm["localSourceInputs"])
    corpus = read_json(files, "artifacts/repository-corpus/repository-corpus-audit.json")
    assert corpus["status"] == "passed" and not corpus["failures"]
    assert corpus["sourceCommit"] == equivalence["syntheticMerge"] and corpus["trackedChanges"] == ""
    assert all(provenance["sources"][p] == v for p, v in corpus["sources"].items())
    assert corpus["tools"]["wasmModule"]["sha256"] == wasm["moduleSha256"]
    assert corpus["tools"]["wasmInterpreter"]["sha256"] == wasm["wasmSha256"]
    boards = [verify_board(files, "artifacts/compiled-" + t, t, provenance["sources"]) for t in ("arduino-uno", "pico")]
    local = verify_board(files, "local-uno-final", "arduino-uno", provenance["sources"])
    saved = json.loads((root / "saved-files.json").read_text())
    for record in saved:
        body = (root / record["path"]).read_bytes()
        assert identity(body) == {k: record[k] for k in ("bytes", "sha256")}, record["path"]
        assert hashlib.sha1(b"blob " + str(len(body)).encode() + b"\0" + body).hexdigest() == record["gitBlob"]
    print(json.dumps({"implementation": provenance["implementation"], "workflow": run["id"], "successfulJobs": sum(j["conclusion"] == "success" for j in jobs), "skippedJobs": [j["name"] for j in jobs if j["conclusion"] == "skipped"], "boards": boards, "localUno": local, "repositoryCensus": corpus["census"], "repositoryTotals": corpus["totals"], "archiveMembers": len(files), "verified": True}, indent=2))


if __name__ == "__main__":
    main()
