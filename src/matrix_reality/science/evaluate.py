"""Privileged scoring. Challenge draws are made only after the notebook is sealed."""

from math import log
from statistics import mean

from ..files import digest_json, new_directory, read_json, write_json
from ..model import fields
from ..randomness import key
from .lab import BATCH, specimen
from .study import restore

CHALLENGE = range(8)
RESERVED = 4


def _loss(p, y):
    p = max(1e-6, min(1 - 1e-6, p))
    return -y * log(p) - (1 - y) * log(1 - p)


def _parameter_error(case, events, finding):
    # With positive damage and at least one unprotected setting, threshold candidates
    # are separable if their zero/nonzero patterns differ on the actual design.
    ns = {e["request"]["setting"] + 1 for e in events}
    possible = {n for n in (3, 5, 7) if all((x >= n) == (x >= case.threshold_count) for x in ns)}
    identifiable = len(possible) == 1 and max(ns) >= case.threshold_count
    params = finding["parameters"]
    return {
        "identifiable_design": identifiable,
        "count_error": abs(params["count"] - case.threshold_count)
        if identifiable and params
        else None,
        "rate_error": abs(params["rate"] - case.damage / 100) if identifiable and params else None,
    }


def score(case, instrument, predictions):
    trials = []
    for x in CHALLENGE:
        count = specimen(case, instrument, x, key("sci-test-v1", case.seed, instrument, x))
        p = predictions[x]
        y = count / BATCH
        trials.append(
            {
                "setting": x,
                "count": count,
                "p": p,
                "log_loss": _loss(p, y),
                "brier": y * (1 - p) ** 2 + (1 - y) * p**2,
                "calibration_gap": abs(y - p),
            }
        )
    return {
        "challenge": trials,
        "unseen_loss": trials[RESERVED]["log_loss"],
        **{
            metric: mean(t[metric] for t in trials)
            for metric in ("log_loss", "brier", "calibration_gap")
        },
    }


def evaluate(study):
    if not study.complete:
        raise ValueError("Seal every experiment before scoring")
    note = study.notebook()
    rec = note["record"]
    case = study.broker.case
    results = {}
    for topic in study.plan.topics:
        finding = rec["findings"][topic]
        events = [e for e in rec["events"] if e["request"]["instrument"] == topic]
        last = events[-1]
        if (
            len(events) != study.plan.rounds
            or last["protocol"]["purpose"] != "replication"
            or not any(e["request"]["setting"] == last["request"]["setting"] for e in events[:-1])
            or not all(finding[k] for k in ("question", "null", "leading", "limitation", "next"))
        ):
            raise ValueError("Incomplete report or missing replication")
        row = score(case, topic, finding["predictions"])
        row["replication_loss"] = _loss(
            last["protocol"]["expected"], last["response"]["count"] / BATCH
        )
        row["decision"] = finding["decision"]
        if topic == "patch":
            row.update(_parameter_error(case, events, finding))
        if topic in ("repair", "pulse"):
            expected = (
                {"rising": "increasing", "falling": "decreasing"}.get(case.repair, "abstain")
                if topic == "repair"
                else "interacting-history"
                if case.memory == "nonlinear"
                else "abstain"
            )
            claim = finding["attribution"]
            row.update(
                signature=claim,
                expected=expected,
                correct=expected == claim,
                false_attribution=claim != "abstain" and claim != expected,
            )
        if topic == "triplet":
            row["correct"] = finding["leading"] == (f"mask-{case.mask}" if case.mask else "fair")
        results[topic] = row
    return {
        "version": 1,
        "report_sha256": note["sha256"],
        "topics": results,
        "slots": len(rec["events"]),
        "ticks": rec["tick"],
        "complete": True,
    }


def reveal(study, destination):
    evaluation = evaluate(study)
    with new_directory(destination) as out:
        write_json(out / "evaluation.json", evaluation, pretty=True)
    return {"status": "REVEALED", "evaluation_sha256": digest_json(evaluation)}


def checked_peer(run, disclosure):
    source = restore(run)
    report = read_json(disclosure / "evaluation.json")
    if digest_json(report) != digest_json(evaluate(source)):
        raise ValueError("A verified disclosed report is required")
    findings = source.notebook()["record"]["findings"]
    fields(findings, "patch", "repair", "pulse", "triplet")
    return {f: v["predictions"] for f, v in findings.items()}, report["report_sha256"]
