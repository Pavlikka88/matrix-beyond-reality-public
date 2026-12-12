import json
import zipfile

import numpy as np
import pytest

from matrix_reality.checkpoint import load_checkpoint, save_checkpoint
from matrix_reality.engine import ChildRule, MetaController
from matrix_reality.files import digest_file, digest_json
from matrix_reality.model import Law


def laboratory(child_tick=2):
    controller = MetaController()
    controller.create_engine("one")
    controller.create_engine("two", 2)
    controller.add_world(
        "one",
        "a",
        size=6,
        law=Law(0.9, 0.29),
        seed=8,
        density=0.55,
        child_rule=ChildRule(child_tick, 4, 2),
    )
    controller.add_world("two", "b", size=4, law=Law(0.8, 0.01), seed=10, density=0.4)
    for tick in (1, 4, 6, 8):
        controller.schedule("one", "a", tick, 3)
    controller.advance(3)
    controller.set_law("one", "a", Law(0.8, 0.21))
    controller.set_world_ratio("one", "a", 2)
    controller.set_paused("two", "b", True)
    return controller


def test_checkpoint_resume_matches_complete_continuation(tmp_path):
    laboratory_control = laboratory()
    path = tmp_path / "checkpoint"
    save_checkpoint(laboratory_control, path)
    restored = load_checkpoint(path)
    before = restored.world("one", "a")
    assert sorted(before.pending) == [4, 6, 8] and before.child.tick == 4
    assert restored.world("two", "b").paused
    direct = laboratory_control.advance(3, capture=True)
    resumed = restored.advance(3, capture=True)
    assert direct.keys() == resumed.keys()
    for name in direct:
        for expected, actual in zip(direct[name], resumed[name], strict=True):
            assert expected.tick == actual.tick and expected.tau == actual.tau
            np.testing.assert_array_equal(expected.before, actual.before)
            np.testing.assert_array_equal(expected.after, actual.after)
    assert restored.tree() == laboratory_control.tree()
    assert restored.audit() == laboratory_control.audit()
    assert (
        restored.world("one", "a").state_digest()
        == laboratory_control.world("one", "a").state_digest()
    )
    with pytest.raises(ValueError, match="already exists"):
        save_checkpoint(restored, path)


@pytest.mark.parametrize("spawn", [2, 6])
def test_matched_and_independent_forks_include_child_and_pending(tmp_path, spawn):
    controller = laboratory(spawn)
    controller.fork("one", "a", "matched", "matched")
    controller.fork("one", "a", "independent", "independent")
    path = tmp_path / "forked"
    save_checkpoint(controller, path)
    restored = load_checkpoint(path)
    root, same, independent = (
        restored.world("one", name) for name in ("a", "matched", "independent")
    )
    assert root.state_digest() == same.state_digest()
    assert root.identity_digest("one") != same.identity_digest("one")
    assert root.pending == same.pending == independent.pending
    assert root.noise_key != independent.noise_key
    assert root.child_key != independent.child_key
    restored.advance(4)
    assert root.state_digest() == same.state_digest()
    assert root.child.noise_key != independent.child.noise_key
    np.testing.assert_array_equal(root.child.grid(), same.child.grid())


def _update(path, mutate):
    source = path / "checkpoint.json"
    envelope = json.loads(source.read_text())
    mutate(envelope["payload"])
    envelope["sha256"] = digest_json(envelope["payload"])
    source.write_text(json.dumps(envelope))


@pytest.mark.parametrize(
    "kind", ["runtime", "version", "ratio", "hash", "npz_member", "object_dtype"]
)
def test_corrupt_or_invalid_checkpoints_are_refused(tmp_path, kind):
    path = tmp_path / "checkpoint"
    save_checkpoint(laboratory(), path)
    archive = path / "state.npz"
    if kind == "runtime":
        _update(path, lambda payload: payload["runtime"].update(python="3.9"))
    if kind == "version":
        _update(path, lambda payload: payload.update(format_version=2))
    if kind == "ratio":
        _update(path, lambda payload: payload["state"]["engines"][0].update(ratio=-1))
    if kind == "hash":
        archive.write_bytes(b"damaged")
    if kind in ("npz_member", "object_dtype"):
        if kind == "npz_member":
            with zipfile.ZipFile(archive, "w") as data:
                data.writestr("../grid_0.npy", b"invalid")
        else:
            np.savez(
                archive,
                grid_0=np.empty((6, 6), object),
                child_0=np.zeros((4, 4), np.uint8),
                grid_2=np.zeros((4, 4), np.uint8),
            )
        _update(path, lambda payload: payload.update(arrays_sha256=digest_file(archive)))
    with pytest.raises(ValueError):
        load_checkpoint(path)
