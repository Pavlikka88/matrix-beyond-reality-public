from dataclasses import replace

import pytest

from matrix_reality import g1
from matrix_reality.files import read_json
from matrix_reality.layers import Scenario


def test_g1_contract(tmp_path):
    with pytest.raises(ValueError):
        g1.run(replace(Scenario(), gain=0.1), tmp_path / "bad", development=True, revision="a" * 40)
    with pytest.raises(ValueError):
        g1.run(Scenario(), tmp_path / "bad", development=True, revision="unfrozen")
    assert set(g1.DEVELOPMENT).isdisjoint(g1.VERIFICATION)


def test_one_development_block_replay_and_failure_paths(tmp_path, monkeypatch):
    monkeypatch.setattr(g1, "DEVELOPMENT", (2000,))
    folder = tmp_path / "run"
    result = g1.run(Scenario(), folder, development=True, revision="a" * 40)
    assert result["status"] == "PASS"
    assert result["e1"]["different_blocks"]["d3"]["count"] == 0
    assert result["e0"]["different_blocks"]["memoryless"]["count"] == 0
    assert result["e1"]["different_blocks"]["memoryless"]["count"] == 1
    assert result["e1"]["clean_S"] == 0 < result["e1"]["sensor_S"]
    assert g1.verify(folder) == result
    blocks = read_json(folder / "report.json")["blocks"]
    blocks[0]["e1"]["memoryless"]["cells"] = 0
    assert g1.summarize(blocks)["status"] == "FAIL"
    (folder / "2000" / "e1.npz").write_bytes(b"changed")
    with pytest.raises(ValueError, match="replay mismatch"):
        g1.verify(folder)
