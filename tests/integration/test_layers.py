import json
from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest

from matrix_reality.cli import main
from matrix_reality.files import read_json
from matrix_reality.g1 import effective_mode, float32_step
from matrix_reality.layers import SAMPLE, LayerSession, Scenario, file_hashes, readout, restore
from matrix_reality.model import Law, step
from matrix_reality.trace import load_trace

PROFILE = Path(__file__).parents[2] / "configs" / "three_layers.json"


def record(scenario=Scenario(), steps=None):
    session = LayerSession(scenario)
    session.advance(steps)
    return session


@pytest.mark.parametrize(
    "bad",
    [
        {"pulse_ticks": (1, 1)},
        {"pulse_ticks": (2, 1)},
        {"pulse_ticks": (24,)},
        {"pulse_ticks": (False,)},
        {"seed": -1},
        {"seed": True},
        {"gain": 0.9},
        {"false_negative": float("nan")},
        {"false_positive": 1.01},
        {"engine_ratio": 9},
        {"root_ratio": 0},
        {"size": 129},
        {"host_ticks": 251},
        {"schema_version": 2},
    ],
)
def test_bad_inputs(bad):
    with pytest.raises(ValueError):
        Scenario(**bad)


def test_profile_and_preflight():
    profile = read_json(PROFILE)
    assert Scenario.parse(profile) == Scenario()
    with pytest.raises(ValueError):
        Scenario.parse({**profile, "child": True})
    session = record(steps=8)
    original = session.summary()
    with pytest.raises(ValueError):
        session.advance(17)
    assert session.summary() == original
    assert session.world.child is None and session.world.child_rule is None
    assert session.world.resident_rule is None and not session.world.pending
    assert session.controller.world_steps == 32
    assert [row["mode"] for row in session.timeline] == [0, 0, 128, 32, 8, 2, 0, 128]


@pytest.mark.parametrize("r,k", [(1, 1), (2, 3), (3, 2), (7, 1), (8, 8)])
def test_finite_history_matches_scheduler(r, k):
    s = Scenario(engine_ratio=r, root_ratio=k, host_ticks=12, pulse_ticks=tuple(range(9)), size=4)
    session = record(s)
    for t, row in enumerate(session.timeline):
        assert row["engine_end"] == (t + 1) * r
        assert row["root_end"] == (t + 1) * r * k
        assert row["mode"] == effective_mode(s, row["root_end"] - 1) <= 255
        assert row["noise"] == s.base_noise + s.gain * row["mode"] / 256
    assert session.world.tick == len(session.truth().grids) - 1


def test_coupling_and_negative_control():
    s = Scenario()
    driven, quiet, disconnected = (
        record(x).truth().grids for x in (s, replace(s, pulse_ticks=()), replace(s, gain=0))
    )
    np.testing.assert_array_equal(driven[:9], quiet[:9])
    assert np.any(driven[9] != quiet[9])
    np.testing.assert_array_equal(disconnected, quiet)


def test_sensor_contract_and_noninterference(tmp_path):
    s = Scenario()
    session = record(s, 3)
    truth = session.truth()
    measured = readout(truth, s)
    assert np.any(truth.grids != measured.grids)
    with pytest.raises(ValueError):
        measured.grids[0, 0, 0] = 0
    np.testing.assert_array_equal(measured.observation(0).after, measured.observation(1).before)
    for fp, fn, expected in [
        (0, 0, truth.grids),
        (1, 1, 1 - truth.grids),
        (1, 0, np.ones_like(truth.grids)),
        (0, 1, np.zeros_like(truth.grids)),
    ]:
        view = readout(truth, replace(s, false_positive=fp, false_negative=fn))
        np.testing.assert_array_equal(view.grids, expected)
        assert not np.shares_memory(view.grids, truth.grids)
    session.advance()
    control = record(replace(s, false_positive=0, false_negative=0))
    assert session.summary() == control.summary()
    np.testing.assert_array_equal(session.truth().grids, control.truth().grids)
    session.save(tmp_path / "run")
    public = tmp_path / "run" / "public"
    assert set(file_hashes(public)) == {"manifest.json", "samples/trace-01.npz"}
    assert read_json(public / "manifest.json") == {"schema_version": 1, "samples": ["trace-01"]}
    with np.load(tmp_path / "run" / SAMPLE, allow_pickle=False) as data:
        assert set(data.files) == {"grids", "ticks", "tau"}
        np.testing.assert_array_equal(data["ticks"], np.arange(97))
        np.testing.assert_array_equal(data["grids"][:13], measured.grids)
        assert data["tau"].tolist() == [s.threshold]


def test_rounding_can_change_decisions():
    grid = np.zeros((3, 3), dtype=np.uint8)
    grid[0, 0] = 1
    law = Law(1 / 9 + 1e-10, 0)
    draws = np.zeros((3, 3))
    assert step(grid, law, draws).sum() == 9
    assert float32_step(grid, law, draws).sum() == 1


def test_cli_resume_is_byte_identical_and_requires_history(tmp_path):
    first, second, whole = (tmp_path / name for name in ("first", "second", "whole"))
    assert (
        main(["layers", "run", "--config", str(PROFILE), "--out", str(first), "--host-steps", "8"])
        == 0
    )
    assert main(["resume", "--checkpoint", str(first / "checkpoint"), "--out", str(second)]) == 2
    assert main(["layers", "resume", "--run", str(first), "--out", str(second)]) == 0
    assert main(["layers", "verify", "--run", str(second)]) == 0
    record().save(whole)
    assert file_hashes(second) == file_hashes(whole)
    with pytest.raises(ValueError):
        restore(second).advance()
    with pytest.raises(ValueError):
        record().save(whole)
    assert load_trace(whole / SAMPLE).ticks[-1] == 96


@pytest.mark.parametrize(
    "target",
    [
        "environment",
        "timeline",
        SAMPLE,
        "public/extra",
        "truth.npz",
        "checkpoint/state.npz",
        "checkpoint/checkpoint.json",
    ],
)
def test_replay_rejects_changes(tmp_path, target):
    folder = tmp_path / "out"
    record(steps=8).save(folder)
    if target in ("environment", "timeline"):
        path = folder / "layers.json"
        saved = read_json(path)
        if target == "environment":
            saved["environment"]["mode"] ^= 1
        else:
            saved["timeline"][0]["pulse"] ^= 1
        path.write_text(
            json.dumps(saved, indent=2, sort_keys=True) + "\n", encoding="ascii", newline="\n"
        )
    else:
        (folder / target).write_bytes(b"tampered")
    with pytest.raises(ValueError, match="replay mismatch"):
        restore(folder)
