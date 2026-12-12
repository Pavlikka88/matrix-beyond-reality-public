import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import numpy as np
import pytest

from matrix_reality.blinded import public_manifest
from matrix_reality.detector import detect
from matrix_reality.evaluation import evaluate, scalar_score, wilson
from matrix_reality.experiment import EVENT_TICKS, _assign, prepare, reveal, verify
from matrix_reality.files import read_json
from matrix_reality.trace import Trace, write_trace

CONFIG = Path(__file__).resolve().parents[2] / "configs" / "e01.json"


def test_assignment_variation_and_stable_randomization():
    seeds = tuple(range(8))
    mapping, presentation = _assign(seeds, "a" * 64)
    assert _assign(seeds, "a" * 64) == (mapping, presentation)
    other, other_presentation = _assign(seeds, "b" * 64)
    assert {item["id"] for item in mapping}.isdisjoint(item["id"] for item in other)
    assert [item["id"] for item in mapping] != presentation
    assert other_presentation != presentation
    assert all(re.fullmatch(r"[a-f0-9]{32}", item) for item in presentation)


def test_blinded_pipeline_and_corruption_checks(tmp_path):
    run = tmp_path / "development"
    prepare(CONFIG, run, development=True)
    assert (run / "freeze.json").is_file() and (run / "assignment_commitment.json").is_file()
    assert not (run / "revealed").exists()
    with pytest.raises(ValueError, match="predictions.sha256"):
        reveal(run)
    assert not (run / "revealed").exists()

    isolated = tmp_path / "analyst"
    source = isolated / "public"
    shutil.copytree(run / "public", source)
    manifest = public_manifest(source)
    assert set(manifest) == {"schema_version", "samples"}
    samples = list((source / "samples").iterdir())
    assert len(samples) == 32
    assert len({path.stat().st_size for path in samples}) == 1
    assert len({path.stat().st_mtime_ns for path in (run / "public" / "samples").iterdir()}) == 1
    for path in samples:
        with zipfile.ZipFile(path) as archive:
            assert archive.namelist() == ["ticks.npy", "tau.npy", "grids.npy"]
    command = [
        sys.executable,
        "-m",
        "matrix_reality.cli",
        "experiment",
        "predict",
        "--public",
        "public",
        "--out",
        "predictions.json",
    ]
    subprocess.run(command, cwd=isolated, check=True, capture_output=True, timeout=60)
    assert not (isolated / "private").exists()
    for name in ("predictions.json", "predictions.sha256"):
        shutil.copyfile(isolated / name, run / name)
    chronology = [
        (run / name).stat().st_mtime_ns
        for name in (
            "freeze.json",
            "assignment_commitment.json",
            "dataset_seal.json",
            "predictions.sha256",
        )
    ]
    assert chronology == sorted(chronology)
    report = reveal(run)
    assert report["normalized"]["status"] == "PASS"
    assert verify(run) == report

    checks = [
        (run / "predictions.json", "Prediction freeze hash mismatch"),
        (
            run / "public" / "samples" / (manifest["samples"][0] + ".npz"),
            "Public dataset hash mismatch",
        ),
        (run / "private" / "assignment.json", "Assignment commitment mismatch"),
        (run / "private" / "events.json", "Private event log hash mismatch"),
        (run / "revealed" / "normalized.json", "Revealed report differs"),
    ]
    for path, error in checks:
        original = path.read_bytes()
        if path.suffix == ".npz":
            path.write_bytes(original[:-1] + bytes([original[-1] ^ 1]))
        elif path.name == "assignment.json":
            assignment = json.loads(original)
            assignment["mapping"][0]["id"], assignment["mapping"][1]["id"] = (
                assignment["mapping"][1]["id"],
                assignment["mapping"][0]["id"],
            )
            path.write_text(json.dumps(assignment))
        elif path.name == "normalized.json":
            normalized = json.loads(original)
            normalized["checks"]["A_D_zero"] = 1
            path.write_text(json.dumps(normalized))
        else:
            path.write_bytes(original + b" ")
        with pytest.raises(ValueError, match=error):
            verify(run)
        path.write_bytes(original)


def test_invalid_config_and_no_opportunity_are_not_success(tmp_path):
    config = read_json(CONFIG)
    config["grid"]["threshold"] = 0.7
    path = tmp_path / "changed.json"
    path.write_text(json.dumps(config))
    out = tmp_path / "blocked"
    with pytest.raises(ValueError, match="fixed E01"):
        prepare(path, out)
    assert not out.exists()

    samples = tmp_path / "samples"
    samples.mkdir()
    trace = Trace(np.arange(101, dtype="<i4"), 0.8, np.ones((101, 64, 64), dtype=np.uint8))
    mapping, _ = _assign((0,), "f" * 64)
    predictions, events = {}, {}
    for sample in mapping:
        sample_id, arm = sample["id"], sample["arm"]
        write_trace(samples / (sample_id + ".npz"), trace)
        predictions[sample_id] = {"S": 0, "violation": False}
        source = {"B": "external", "C": "internal", "D": "sham"}.get(arm)
        events[sample_id] = [
            {"source": source, "tick": tick, "eligible": 0, "targets": [], "overridden": 0}
            for tick in EVENT_TICKS
            if source is not None
        ]
    report = evaluate(tmp_path, mapping, events, predictions, (0,), (0,))
    assert report["status"] == "FAIL" and not report["checks"]["has_opportunity"]
    assert report["rates"]["B"]["missed_events"] == 9
    assert report["rates"]["B"]["detected_given_opportunity"]["rate"] is None


def test_detector_strict_threshold_and_wilson_endpoints():
    before = np.zeros((4, 4), dtype=np.uint8)
    before[-1, -1] = 1
    grids = np.stack([before, np.zeros_like(before)])
    result = detect(grids, 1 / 9)
    assert result == {"S": 7, "violation": True}
    assert scalar_score(grids, 1 / 9) == result["S"]
    assert wilson(0, 32)["wilson_95"][0] == 0
    assert wilson(32, 32)["wilson_95"][1] == 1
