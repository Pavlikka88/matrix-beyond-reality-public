"""Bounded researcher sessions. Replay a verified prefix to restore its full state."""

import secrets
from copy import deepcopy
from dataclasses import asdict
from importlib.metadata import version
from pathlib import Path

from ..files import (
    canonical,
    digest_file,
    digest_json,
    new_directory,
    read_json,
    runtime,
    write_json,
)
from ..model import fields, integer, probability
from ..randomness import valid_key
from .guest import CPU_SECONDS, MEMORY, PROGRAM, Scientist
from .lab import BATCH, INSTRUMENTS, TICKS, Broker, Case, Plan

NOTE = "observer/notebook.json"
SETUP = "operator/checkpoint.json"


def provenance():
    package = PROGRAM.parent
    files = (
        "lab.py",
        "scientist.js",
        "guest.py",
        "study.py",
        "evaluate.py",
        "exchange.py",
        "benchmark.py",
        "../layers.py",
        "../engine.py",
        "../model.py",
        "../randomness.py",
        "../files.py",
    )
    return {
        "runtime": runtime(),
        "quickjs_ng": version("quickjs-ng"),
        "source": {name: digest_file(package / name) for name in files},
        "guest_bytes": MEMORY,
        "guest_cpu_seconds_per_call": CPU_SECONDS,
        "model": "local-finite-v1+beta-mixture-v1",
        "external_tokens": 0,
    }


def validate_peer(peer):
    fields(peer, *INSTRUMENTS)
    for curve in peer.values():
        if type(curve) is not list or len(curve) != 8:
            raise ValueError("Expected eight predictions")
        for value in curve:
            probability(value, "forecast")
    return deepcopy(peer)


def _history(events):
    # No branch names, digests, outside timestamps, future outcomes or other notebooks.
    return [
        {
            "instrument": e["request"]["instrument"],
            "setting": e["request"]["setting"],
            "count": e["response"]["count"],
            "trials": e["response"]["trials"],
            "predicted": e["protocol"]["expected"],
        }
        for e in events
    ]


def _proposal(view, intent, previous):
    record = {
        "view": view,
        "request": intent["request"],
        "protocol": intent["protocol"],
        "previous": previous,
    }
    return {**record, "prereg_sha256": digest_json(record)}


class Study:
    def __init__(self, case: Case, plan: Plan, *, ticket_key=None, peer=None, origin=None):
        if plan.mode == "COLLABORATIVE":
            peer = validate_peer(peer)
            valid_key(origin)
        elif peer is not None or origin is not None:
            raise ValueError("Imported knowledge requires a new collaborative notebook")
        self.ticket_key = secrets.token_hex(32) if ticket_key is None else valid_key(ticket_key)
        self.broker = Broker(case, plan, self.ticket_key)
        self.plan = plan
        self.origin = origin
        self.guest = Scientist()
        self._events = []
        self._inbox = {
            "version": 1,
            "mode": plan.mode,
            "policy": plan.policy,
            "focus": plan.focus,
            "budget": plan.budget,
            "imported": peer is not None,
            "peer_forecasts": peer,
        }
        self._chain = digest_json(self._inbox)
        self._refresh()

    def _refresh(self):
        view = self.broker.observe()
        decision = self.guest.decide(
            view, self.plan.policy, _history(self._events), self._inbox["peer_forecasts"]
        )
        self._findings = fields(decision["findings"], *self.plan.topics)
        intent = decision["proposal"]
        if not self.broker.remaining:
            if intent is not None:
                raise ValueError("Proposal after exhaustion")
            self._next = None
        else:
            if intent is None:
                raise ValueError("Missing preregistration")
            self.broker.validate(intent["request"])
            plan = intent["protocol"]
            if plan["trials"] != BATCH or not plan["falsifier"] or not plan["stop"]:
                raise ValueError("Invalid protocol")
            probability(plan["expected"], "prediction")
            self._next = _proposal(view, intent, self._chain)

    @property
    def complete(self):
        return self.broker.remaining == 0

    def stop(self):
        self.broker.stopped = True

    def advance(self, steps=None, *, stop_file=None):
        if self.broker.stopped:
            raise ValueError("Restore the stopped checkpoint before continuing")
        left = self.broker.remaining
        count = integer(left if steps is None else steps, "experiment count", 1, left)
        for _ in range(count):
            if stop_file is not None and stop_file.exists():
                self.stop()
                break
            entry = self._next
            sealed = {k: v for k, v in entry.items() if k != "prereg_sha256"}
            if digest_json(sealed) != entry["prereg_sha256"] or entry["previous"] != self._chain:
                raise ValueError("Preregistration changed")
            response = self.broker.perform(entry["request"])
            event = {**entry, "response": response}
            self._events.append(event)
            self._chain = digest_json(event)
            self._refresh()

    def notebook(self):
        report = {
            "inbox": self._inbox,
            "inbox_sha256": digest_json(self._inbox),
            "events": self._events,
            "next": self._next,
            "chain": self._chain,
            "findings": self._findings,
            "tick": self.broker.tick,
            "remaining": self.broker.remaining,
            "complete": self.complete,
        }
        return deepcopy({"record": report, "sha256": digest_json(report)})

    def state(self):
        return {
            "version": 1,
            "case": asdict(self.broker.case),
            "plan": asdict(self.plan),
            "ticket_key": self.ticket_key,
            "import_origin": self.origin,
            "root": self.broker._session.summary(),
            "notebook_sha256": self.notebook()["sha256"],
        }

    def save(self, directory):
        note = self.notebook()
        checkpoint = {"state": self.state(), "provenance": provenance()}
        with new_directory(directory) as out:
            write_json(out / NOTE, note, pretty=True)
            write_json(
                out / SETUP, {"payload": checkpoint, "sha256": digest_json(checkpoint)}, pretty=True
            )
        return summary(note)


def summary(note):
    rec = note["record"]
    return {
        "status": "SEALED" if rec["complete"] else "PAUSED",
        "local_tick": rec["tick"],
        "experiments": len(rec["events"]),
        "remaining": rec["remaining"],
        "notebook_sha256": note["sha256"],
    }


def public_note(path):
    note = fields(read_json(Path(path) / NOTE, 1024**2), "record", "sha256")
    if digest_json(note["record"]) != note["sha256"]:
        raise ValueError("Notebook digest mismatch")
    return note


def replay_physics(case, plan, ticket_key, note):
    """Re-execute recorded actions without invoking the decision program."""
    rec = note["record"]
    broker = Broker(case, plan, ticket_key)
    chain = digest_json(rec["inbox"])
    if chain != rec["inbox_sha256"] or len(rec["events"]) > plan.budget:
        raise ValueError("Invalid agenda")
    for e in rec["events"]:
        expected = _proposal(broker.observe(), e, chain)
        expected["response"] = broker.perform(e["request"])
        if canonical(expected) != canonical(e):
            raise ValueError("Action or response mismatch")
        chain = digest_json(e)
    if (
        chain != rec["chain"]
        or rec["tick"] != len(rec["events"]) * TICKS
        or rec["remaining"] != broker.remaining
        or rec["complete"] is not (broker.remaining == 0)
        or digest_json(rec) != note["sha256"]
    ):
        raise ValueError("Invalid notebook chain")
    return broker._session.summary()


def restore(directory):
    directory = Path(directory)
    raw = fields(read_json(directory / SETUP, 128 * 1024), "payload", "sha256")
    payload = fields(raw["payload"], "provenance", "state")
    if digest_json(payload) != raw["sha256"] or payload["provenance"] != provenance():
        raise ValueError("Checkpoint or runtime mismatch")
    state = payload["state"]
    plan = Plan(**fields(state["plan"], *Plan.__dataclass_fields__))
    case = Case(**fields(state["case"], *Case.__dataclass_fields__))
    note = public_note(directory)
    if replay_physics(case, plan, state["ticket_key"], note) != state["root"]:
        raise ValueError("Physical replay mismatch")
    study = Study(
        case,
        plan,
        ticket_key=state["ticket_key"],
        peer=note["record"]["inbox"]["peer_forecasts"],
        origin=state["import_origin"],
    )
    n = len(note["record"]["events"])
    if n:
        study.advance(n)
    if canonical(study.state()) != canonical(state) or canonical(study.notebook()) != canonical(
        note
    ):
        raise ValueError("Decision replay mismatch")
    return study
