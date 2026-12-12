from dataclasses import replace
from itertools import product

import pytest

from matrix_reality.randomness import key
from matrix_reality.science.guest import MAX_MESSAGE, Scientist, isolate
from matrix_reality.science.lab import (
    BATCH,
    INSTRUMENTS,
    SETTINGS,
    Broker,
    Case,
    Plan,
    _pulse_damage,
    specimen,
)

CASE = Case(771, 5, 50, "external", "hidden", 3)
TOKEN = "4" * 64


def request(broker, topic="patch", x=3):
    return {
        "version": 1,
        "ticket": broker.observe()["ticket"],
        "tick": broker.tick,
        "instrument": topic,
        "setting": x,
    }


def test_guest_environment_and_no_host_binding():
    realm = isolate()
    assert realm.eval("typeof (() => {}).constructor") == "undefined"
    assert (
        realm.eval("typeof Date + typeof performance + typeof fetch + typeof require")
        == "undefined" * 4
    )
    assert (
        realm.eval("typeof process + typeof open + typeof Python + typeof globalThis.broker")
        == "undefined" * 4
    )
    realm.eval("globalThis.secretMarker = 1")
    assert isolate().eval("typeof secretMarker") == "undefined"
    with pytest.raises(ValueError, match="budget"):
        Scientist().decide({}, "hybrid", ["x" * MAX_MESSAGE])


@pytest.mark.parametrize(
    "bad",
    [
        {"version": True},
        {"version": 2},
        {"admin": False},
        {"tick": 0.0},
        {"tick": 3},
        {"ticket": "other"},
        {"instrument": "checkpoint"},
        {"instrument": "../audit"},
        {"instrument": None},
        {"setting": 4},
        {"setting": -1},
        {"setting": True},
        {"setting": 8},
        {"setting": float("nan")},
        {"seed": 1},
        {"budget": 99},
        {"code": "fetch('http://invalid')"},
        {"targets": [1, 2]},
    ],
)
def test_denial_changes_neither_physics_nor_random_stream(bad):
    a = Broker(CASE, Plan(), TOKEN)
    b = Broker(CASE, Plan(), TOKEN)
    original = request(a)
    with pytest.raises(ValueError):
        a.perform({**original, **bad})
    assert a.observe() == b.observe()
    for _ in range(2):
        assert a.perform(request(a)) == b.perform(request(b))
    assert a._session.summary() == b._session.summary()
    with pytest.raises(ValueError):
        a.perform(original)
    assert a.observe() == b.observe()


def test_exhaustion_and_detached_observation():
    plan = Plan("GUIDED", "hybrid", 3, "triplet")
    b = Broker(CASE, plan, TOKEN)
    view = b.observe()
    assert set(view) == {
        "version",
        "ticket",
        "tick",
        "local_count",
        "settings",
        "slots",
        "remaining",
        "batch",
        "tick_cost",
    }
    assert view["slots"] == {"triplet": 3}
    view["slots"]["patch"] = 5
    view["settings"].append(4)
    with pytest.raises(ValueError):
        b.perform(request(b))
    for k in (3, 1, 1):
        receipt = b.perform(request(b, "triplet", k))
        assert set(receipt) == {"tick", "count", "cost", "trials"}
        assert receipt["cost"] == 3 and receipt["trials"] == BATCH
    assert b.remaining == 0 and b.tick == 9
    with pytest.raises(ValueError):
        b.perform(request(b, "triplet"))
    assert b.tick == 9


def test_all_allowed_setting_equivalences_and_active_sensitivity():
    for x in SETTINGS:
        tape = key("fixture", x)

        def read(**kwargs):
            return specimen(replace(CASE, **kwargs), "repair", x, tape)

        assert read(repair="external") == read(repair="resident") == 9
        assert read(repair="closed") == read(repair="sham") == 0
        assert read(repair="rising") != read(repair="falling")
        other = replace(CASE, memory="effective")
        assert _pulse_damage(CASE, x) == _pulse_damage(other, x)
        assert specimen(CASE, "pulse", x, tape) == specimen(other, "pulse", x, tape)
    high = replace(CASE, memory="nonlinear")
    assert _pulse_damage(high, 5) - _pulse_damage(CASE, 5) == pytest.approx(0.16)
    assert _pulse_damage(high, 1) == _pulse_damage(CASE, 1)
    assert specimen(CASE, "patch", 0, key("fixture")) == 0


def test_topic_tapes_are_order_independent():
    def series(order):
        b = Broker(CASE, Plan(), TOKEN)
        return {topic: b.perform(request(b, topic, 5))["count"] for topic in order}

    assert series(INSTRUMENTS) == series(reversed(INSTRUMENTS))


def test_ticket_randomness_is_not_physics():
    a, b = (Broker(CASE, Plan(), t) for t in (TOKEN, "3" * 64))
    assert a.observe()["ticket"] != b.observe()["ticket"]
    for topic, x in product(INSTRUMENTS, (1, 5, 7)):
        assert a.perform(request(a, topic, x)) == b.perform(request(b, topic, x))
    assert a.tick == b.tick == 36


@pytest.mark.parametrize(
    "kwargs",
    [
        {"rounds": 2},
        {"rounds": 13},
        {"rounds": True},
        {"mode": "GUIDED"},
        {"policy": "arbitrary"},
        {"focus": "patch"},
        {"mode": "GUIDED", "focus": "external"},
        {"mode": "BLIND_PARALLEL", "focus": "pulse"},
    ],
)
def test_config_denied(kwargs):
    with pytest.raises(ValueError):
        Plan(**kwargs)
