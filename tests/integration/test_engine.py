import numpy as np
import pytest

from matrix_reality.engine import ChildRule, MetaController, OverrideRule
from matrix_reality.model import Law, Limits, fields


def root(controller, engine, name, **options):
    inputs = {"size": 6, "law": Law(0.8, 0.25), "seed": 91, "density": 0.48}
    controller.add_world(engine, name, **(inputs | options))


def test_interleaving_and_observer_order_leave_exact_dynamics():
    def build(order):
        controller = MetaController()
        for engine in order:
            controller.create_engine(engine)
            for name in order:
                root(controller, engine, name)
        controller.schedule("alpha", "beta", 3, 4)
        return controller

    left = build(["alpha", "beta"])
    right = build(["beta", "alpha"])
    batched = left.advance(8, capture=True)
    actual = []
    for _ in range(8):
        frames = right.advance(capture=True)
        for path, observations in reversed(list(frames.items())):
            for observation in observations:
                observation.sample(3, 9)
                observation.sample(4, 15)
                if path == "alpha/beta":
                    actual.append(observation)
    for expected, observed in zip(batched["alpha/beta"], actual, strict=True):
        np.testing.assert_array_equal(expected.before, observed.before)
        np.testing.assert_array_equal(expected.after, observed.after)
    assert left.world("alpha", "beta").state_digest() == right.world("alpha", "beta").state_digest()
    assert left.world("alpha", "beta").noise_key != left.world("beta", "beta").noise_key
    assert left.world("alpha", "beta").noise_key != left.world("alpha", "beta").target_key


def test_exact_multilevel_clock_counts_and_approved_updates():
    controller = MetaController()
    controller.create_engine("slow")
    controller.create_engine("fast", 3)
    root(controller, "fast", "root", clock_ratio=2, child_rule=ChildRule(3, 4, 2))
    root(controller, "slow", "root")
    controller.advance(2)
    assert controller.host_tick == 2
    assert [controller.engine(name).tick for name in ("slow", "fast")] == [2, 6]
    fast = controller.world("fast", "root")
    assert fast.tick == 12 and fast.child.tick == 20
    assert controller.world_steps == 2 + 12 + 20
    slow = controller.world("slow", "root")
    control = slow.state_digest()
    controller.set_law("fast", "root", Law(0.01, 0.1))
    controller.set_engine_ratio("fast", 2)
    controller.set_world_ratio("fast", "root", 1)
    assert slow.state_digest() == control
    controller.set_paused("slow", "root", True)
    slow_paused = slow.state_digest()
    controller.advance()
    assert fast.tick == 14 and fast.child.tick == 24 and fast.law == Law(0.01, 0.1)
    assert slow.state_digest() == slow_paused and controller.engine("slow").tick == 3
    assert [item["seq"] for item in controller.audit()] == list(
        range(1, len(controller.audit()) + 1)
    )


def test_observation_has_only_lattice_pair_clock_and_threshold():
    controller = MetaController()
    controller.create_engine("one")
    root(controller, "one", "agent")
    frames = controller.advance(capture=True)
    observation = frames["one/agent"][0]
    assert set(observation.__slots__) == {"before", "after", "tick", "tau"}
    snapshot = controller.world("one", "agent").grid()
    with pytest.raises(ValueError):
        observation.after[:] = 0
    observation.after.flags.writeable = True
    observation.after[:] = 0
    world_copy = controller.world("one", "agent").grid()
    world_copy[:] = 0
    np.testing.assert_array_equal(controller.world("one", "agent").grid(), snapshot)


def test_broker_is_deterministic_isolated_and_spawns_only_once():
    def build():
        controller = MetaController()
        controller.create_engine("one")
        for name in ("a", "b"):
            root(controller, "one", name, child_rule=ChildRule(2, 3, 2))
        return controller

    left, right = build(), build()
    left.advance()
    assert left.world("one", "a").child is None
    frames = left.advance(3, capture=True)
    right.advance(4)
    a, b = [left.world("one", name) for name in ("a", "b")]
    assert a.child.tick == b.child.tick == 6 and len(frames["one/a/child"]) == 6
    assert a.child.noise_key != b.child.noise_key
    assert a.child.noise_key != a.noise_key
    np.testing.assert_array_equal(a.child.grid(), right.world("one", "a").child.grid())
    assert len([item for item in left.audit() if item["operation"] == "create_child"]) == 2
    assert not hasattr(a.child, "child")


@pytest.mark.parametrize(
    "limits,with_child,capture",
    [
        (Limits(max_total_live_worlds=1), True, False),
        (Limits(max_world_steps=1), True, False),
        (Limits(max_stored_array_bytes=44), True, False),
        (Limits(max_stored_array_bytes=44), False, True),
    ],
)
def test_preflight_is_atomic_under_resource_limits(limits, with_child, capture):
    controller = MetaController(limits)
    controller.create_engine("one")
    root(controller, "one", "a", child_rule=ChildRule(1, 3) if with_child else None)
    tree = controller.tree()
    audit = controller.audit()
    with pytest.raises(ValueError, match="budget"):
        controller.advance(capture=capture)
    assert controller.tree() == tree and controller.audit() == audit


def test_duplicate_invalid_policy_and_declarative_input_rejected():
    controller = MetaController(Limits(max_live_root_worlds=1, max_ticks=4))
    controller.create_engine("one")
    root(controller, "one", "a", resident_rule=OverrideRule((1,), 4))
    with pytest.raises(ValueError, match="budget"):
        root(controller, "one", "b")
    with pytest.raises(ValueError, match="at most one"):
        controller.schedule("one", "a", 1, 4)
    with pytest.raises(ValueError, match="event tick"):
        controller.schedule("one", "a", 4, 4)
    with pytest.raises(ValueError, match="clock ratio"):
        controller.set_engine_ratio("one", 0)
    with pytest.raises(ValueError, match="fields"):
        fields({"script": "does-not-run"}, "schema_version")
