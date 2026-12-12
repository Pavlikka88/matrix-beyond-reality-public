from dataclasses import replace

import pytest

from matrix_reality.files import canonical, digest_json, read_json, write_json
from matrix_reality.science import benchmark
from matrix_reality.science.evaluate import reveal
from matrix_reality.science.exchange import (
    challenge,
    collaborate,
    compare,
    pair_receipt,
    paired,
    save_pair,
)
from matrix_reality.science.lab import INSTRUMENTS, Case, Plan
from matrix_reality.science.study import Study, restore


def test_separate_matched_and_independent_worlds(tmp_path):
    case = Case.draw(17)
    a, b = paired(case, "matched", 3, ("hybrid", "hybrid"))
    assert a.guest is not b.guest and a.broker is not b.broker
    assert a.ticket_key != b.ticket_key
    assert a.state()["root"] == b.state()["root"]
    assert a.notebook()["record"]["findings"] == b.notebook()["record"]["findings"]
    assert pair_receipt(a, b)["same_design"]
    path = tmp_path / "independent"
    seals = save_pair(case, "independent", 3, path)
    a = restore(path / "first")
    b = restore(path / "second")
    assert a.state()["root"] != b.state()["root"]
    assert replace(b.broker.case, seed=case.seed) == a.broker.case
    assert pair_receipt(a, b) == seals == read_json(path / "receipt.json")


def test_collaboration_is_separate_and_requires_disclosure(tmp_path):
    run = tmp_path / "blind"
    disclosure = tmp_path / "disclosure"
    a = Study(Case.draw(11), Plan("BLIND_PARALLEL", rounds=3))
    a.advance()
    a.save(run)
    original = a.notebook()
    with pytest.raises(ValueError):
        collaborate(31, run, disclosure, 3)
    reveal(a, disclosure)
    c = collaborate(31, run, disclosure, 3)
    c.advance()
    assert c.origin == original["sha256"]
    assert c.broker.case != a.broker.case
    rec = c.notebook()["record"]
    assert rec["inbox"]["imported"] is True
    assert all("peer_check" in f for f in rec["findings"].values())
    assert c.origin not in canonical(rec).decode()
    assert a.notebook() == original
    with pytest.raises(ValueError):
        Study(
            a.broker.case,
            Plan("BLIND_PARALLEL"),
            peer=rec["inbox"]["peer_forecasts"],
            origin=c.origin,
        )
    (disclosure / "evaluation.json").write_text("{}")
    with pytest.raises(ValueError):
        collaborate(31, run, disclosure, 3)


def test_anonymous_analyst_protocol_with_synthetic_participant(tmp_path):
    a = Study(Case.draw(10), Plan("BLIND_PARALLEL", rounds=3))
    reg = {
        "hypothesis": "flat",
        "falsifier": "loss above 1",
        "method": "constant",
        "nonce": "fixture",
    }
    packet = tmp_path / "offer"
    with pytest.raises(ValueError):
        challenge(a, digest_json(reg), packet)
    a.advance()
    result = challenge(a, digest_json(reg), packet)
    path = packet / "packet.json"
    assert result["packet_sha256"] == digest_json(read_json(path))
    encoded = canonical(read_json(path)).decode()
    for marker in (
        '"case"',
        '"seed"',
        '"expected"',
        '"predictions"',
        '"ticket"',
        '"decision"',
        '"leading"',
    ):
        assert marker not in encoded
    submission = {
        **result,
        "preregistration": reg,
        "predictions": {f: [0.5] * 8 for f in INSTRUMENTS},
    }
    write_json(tmp_path / "fixture.json", submission)
    altered = {**submission, "preregistration": {**reg, "method": "changed"}}
    write_json(tmp_path / "altered.json", altered)
    with pytest.raises(ValueError, match="mismatch"):
        compare(a, path, tmp_path / "altered.json", tmp_path / "scores")
    scores = compare(a, path, tmp_path / "fixture.json", tmp_path / "scores")
    assert all(v["analyst"] == pytest.approx(0.69314718) for v in scores.values())
    assert read_json(tmp_path / "scores" / "receipts.json")["analyst"] == digest_json(submission)


def test_development_battery_and_raw_hashes(tmp_path, monkeypatch):
    monkeypatch.setattr(benchmark, "DEVELOPMENT", (5000,))
    assert set(benchmark.DEVELOPMENT).isdisjoint(benchmark.HOLDOUT)
    with pytest.raises(ValueError):
        benchmark.run(tmp_path / "bad", "HEAD", True)
    path = tmp_path / "batch"
    receipt = benchmark.run(path, "a" * 40, True)
    assert receipt["status"] == "PASS" and receipt["notebooks"] == 26
    assert receipt["experiments"] == 606
    assert benchmark.verify(path) == receipt
    report = read_json(path / "report.json")
    assert report["blocks"][0]["checks"]["blind_replication"]
    report["blocks"][0]["checks"]["hybrid"] = False
    assert benchmark.summarize(report["blocks"])["status"] == "FAIL"
    (path / "operator" / "5000.json").write_bytes(b"edited")
    with pytest.raises(ValueError, match="mismatch"):
        benchmark.verify(path)
