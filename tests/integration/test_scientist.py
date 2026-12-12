import json
from copy import deepcopy
from dataclasses import replace

import pytest

from matrix_reality.cli import main
from matrix_reality.files import canonical, digest_json, read_json
from matrix_reality.layers import file_hashes
from matrix_reality.science.evaluate import evaluate
from matrix_reality.science.lab import INSTRUMENTS, POLICIES, Case, Plan
from matrix_reality.science.study import NOTE, SETUP, Study, public_note, replay_physics, restore

CASE = Case(123, 5, 49, "resident", "effective", 6)
TICKETS = "3" * 64


def study(case=CASE, plan=Plan()):
    return Study(case, plan, ticket_key=TICKETS)


def test_seals_reproduction_pause_and_no_hidden_metadata(tmp_path):
    a = study()
    initial = a.notebook()
    frozen = deepcopy(initial["record"]["next"])
    initial["record"]["next"]["request"]["setting"] = 4
    a.advance(1)
    first = a.notebook()["record"]["events"][0]
    assert {k: v for k, v in first.items() if k != "response"} == frozen
    assert first["view"]["tick"] == 0 and first["response"]["tick"] == 3
    assert first["protocol"]["contrast"]["prior_rate"] is None
    with pytest.raises(ValueError):
        evaluate(a)
    a.advance(5)
    a.stop()
    with pytest.raises(ValueError):
        a.advance(1)
    saved = tmp_path / "pause"
    a.save(saved)
    with pytest.raises(ValueError):
        a.save(saved)
    b = restore(saved)
    b.advance()
    control = study()
    control.advance()
    assert b.notebook() == control.notebook()
    assert b.state() == control.state()
    assert b.complete and b.broker.tick == 72
    with pytest.raises(ValueError):
        b.advance(1)
    final = tmp_path / "finished"
    b.save(final)
    assert set(file_hashes(final / "observer")) == {"notebook.json"}
    note = public_note(final)
    assert note == b.notebook()
    encoded = canonical(note).decode()
    for word in (
        '"seed"',
        '"case"',
        '"damage"',
        '"ticket_key"',
        '"root"',
        '"mask"',
        "R+1",
        "R+2",
        '"audit"',
        '"operator"',
        '"effective"',
        '"resident"',
        TICKETS,
    ):
        assert word not in encoded
    for topic in INSTRUMENTS:
        events = [e for e in note["record"]["events"] if e["request"]["instrument"] == topic]
        assert [e["protocol"]["purpose"] for e in events] == [
            "control",
            *(["probe"] * 4),
            "replication",
        ]
        assert all(e["request"]["setting"] != 4 for e in events)
        assert events[-1]["protocol"]["contrast"]["prior_rate"] is not None
        assert (
            events[-1]["protocol"]["contrast"]["question"]
            != events[0]["protocol"]["contrast"]["question"]
        )
    findings = note["record"]["findings"]
    assert findings["pulse"]["attribution"] == "abstain"
    assert findings["repair"]["attribution"] == "abstain"
    assert findings["triplet"]["leading"] == "mask-6"
    assert evaluate(b) == evaluate(control)


def test_sealed_even_if_challenged_before_registration():
    obj = study()
    obj._next["protocol"]["expected"] = 0.999
    with pytest.raises(ValueError, match="Preregistration"):
        obj.advance(1)
    assert obj.broker.tick == 0


@pytest.mark.parametrize("filename", [SETUP, NOTE])
def test_checkpoint_tamper_checked_even_after_outer_rehash(tmp_path, filename):
    obj = study()
    obj.advance(3)
    path = tmp_path / "run"
    obj.save(path)
    blob = read_json(path / filename)
    if filename == NOTE:
        blob["record"]["events"][0]["response"]["count"] += 1
        blob["sha256"] = digest_json(blob["record"])
    else:
        blob["payload"]["state"]["root"]["mode"] += 1
        blob["sha256"] = digest_json(blob["payload"])
    (path / filename).write_text(json.dumps(blob), encoding="ascii")
    with pytest.raises(ValueError):
        restore(path)


def test_replay_does_not_need_the_decision_engine(monkeypatch):
    s = study()
    s.advance()
    monkeypatch.setattr(type(s.guest), "decide", None)
    assert replay_physics(CASE, s.plan, TICKETS, s.notebook()) == s.state()["root"]
    damaged = s.notebook()
    damaged["record"]["events"][0]["request"]["setting"] = 4
    with pytest.raises(ValueError):
        replay_physics(CASE, s.plan, TICKETS, damaged)


@pytest.mark.parametrize("policy", POLICIES)
def test_equivalent_conditions_do_not_leak(policy):
    plan = Plan(policy=policy)
    a = study(CASE, plan)
    b = study(replace(CASE, repair="external", memory="hidden"), plan)
    a.advance()
    b.advance()
    assert a.notebook() == b.notebook()
    assert a.state()["case"] != b.state()["case"]
    assert len(a.notebook()["record"]["events"]) == 24


def test_active_revises_probes_and_reports_null():
    a = study(replace(CASE, threshold_count=3, damage=91, repair="sham", mask=0))
    b = study(replace(CASE, threshold_count=7, damage=91))
    a.advance()
    b.advance()

    def design(obj):
        return [
            (e["request"]["instrument"], e["request"]["setting"])
            for e in obj.notebook()["record"]["events"]
        ]

    assert design(a) != design(b)
    verdict = a.notebook()["record"]["findings"]["repair"]
    assert verdict["decision"] == "retain-null"
    assert verdict["leading"] == "no-failures"
    assert a.notebook()["record"]["findings"]["patch"]["empirical_weight"] >= 0


def test_guided_hybrid_can_depart_from_symbolic_library():
    s = study(plan=Plan("GUIDED", "hybrid", 6, "patch"))
    view = s.broker.observe()
    history = [{"instrument": "patch", "setting": 0, "trials": 36, "count": 35, "predicted": 0}]
    # Deliberately off-library measurements at a fully protected setting.
    hybrid = s.guest.decide(view, "hybrid", history)["findings"]["patch"]
    symbolic = s.guest.decide(view, "symbolic", history)["findings"]["patch"]
    assert hybrid["empirical_weight"] > 0.99
    assert hybrid["decision"] == "outside-library"
    assert hybrid["predictions"][0] > 0.9
    assert symbolic["predictions"][0] == 0


def test_cli_owner_stop_and_guidance(tmp_path):
    run = tmp_path / "first"
    final = tmp_path / "final"
    stop = tmp_path / "stop"
    stop.touch()
    assert (
        main(
            [
                "scientist",
                "run",
                "--mode",
                "guided",
                "--seed",
                "77",
                "--focus",
                "pulse",
                "--stop-file",
                str(stop),
                "--out",
                str(run),
            ]
        )
        == 0
    )
    assert public_note(run)["record"]["tick"] == 0
    assert main(["scientist", "resume", "--run", str(run), "--out", str(final)]) == 0
    assert main(["scientist", "verify", "--run", str(final)]) == 0
    assert set(public_note(final)["record"]["findings"]) == {"pulse"}
    assert (
        main(["scientist", "reveal", "--run", str(final), "--out", str(tmp_path / "disclosure")])
        == 0
    )
