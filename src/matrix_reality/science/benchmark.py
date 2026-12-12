"""Frozen SCI-v1 diagnostic battery. One independent unit is a seed block."""

import re
import secrets
from dataclasses import replace
from math import comb
from pathlib import Path
from statistics import mean, stdev
from tempfile import TemporaryDirectory

from ..evaluation import wilson
from ..files import digest_json, new_directory, read_json, write_json
from ..layers import file_hashes
from ..randomness import key, valid_key
from .evaluate import evaluate
from .lab import INSTRUMENTS, POLICIES, Case, Plan
from .study import Study, provenance, replay_physics

DEVELOPMENT = (5000, 5001)
HOLDOUT = tuple(range(6000, 6012))
CONDITIONS = (
    ("closed", "instant", False),
    ("sham", "instant", False),
    ("external", "hidden", True),
    ("resident", "effective", True),
    ("rising", "nonlinear", True),
    ("falling", "nonlinear", True),
)
ROUNDS = 6


def _trial(case, plan, tickets):
    study = Study(case, plan, ticket_key=tickets)
    study.advance()
    note = study.notebook()
    if replay_physics(case, plan, tickets, note) != study.state()["root"]:
        raise ValueError("Physical replay failed")
    result = evaluate(study)
    return {"state": study.state(), "notebook": note, "evaluation": result}


def _block(seed, salt, directory):
    base = Case.draw(seed)
    raw = {}
    scores = {}
    checks = {}
    for policy in POLICIES:
        trials = {}
        tickets = key("sci-policy-v1", salt, seed, policy)
        for repair, memory, pattern in CONDITIONS:
            case = replace(
                base, repair=repair, memory=memory, mask=(base.mask or 1) if pattern else 0
            )
            trials[repair] = _trial(case, Plan(policy=policy, rounds=ROUNDS), tickets)
        raw[policy] = trials

        def seal(arm):
            return trials[arm]["notebook"]["sha256"]

        checks[policy] = (
            seal("closed") == seal("sham")
            and seal("external") == seal("resident")
            and seal("rising") != seal("falling")
            and all(t["evaluation"]["slots"] == 4 * ROUNDS for t in trials.values())
        )

        def row(arm, topic):
            return trials[arm]["evaluation"]["topics"][topic]

        scores[policy] = {
            "loss": {topic: row("external", topic)["log_loss"] for topic in INSTRUMENTS},
            "brier": mean(row("external", f)["brier"] for f in INSTRUMENTS),
            "calibration_gap": mean(row("external", f)["calibration_gap"] for f in INSTRUMENTS),
            "unseen_loss": mean(row("external", f)["unseen_loss"] for f in INSTRUMENTS),
            "replication_loss": mean(row("external", f)["replication_loss"] for f in INSTRUMENTS),
            "count_error": row("external", "patch")["count_error"],
            "rate_error": row("external", "patch")["rate_error"],
            "identifiable": row("external", "patch")["identifiable_design"],
            "repair_abstain": row("external", "repair")["signature"] == "abstain",
            "quiet_abstain": row("closed", "repair")["signature"] == "abstain",
            "repair_distinct": all(row(a, "repair")["correct"] for a in ("rising", "falling")),
            "memory_abstain": row("external", "pulse")["signature"] == "abstain",
            "memory_distinct": row("rising", "pulse")["correct"],
            "nonlinear_loss": row("rising", "pulse")["log_loss"],
            "triplet_fit": row("external", "triplet")["correct"],
            "triplet_null": row("closed", "triplet")["decision"] == "retain-null",
            "false_signature": any(
                row(a, f)["false_attribution"] for a in trials for f in ("repair", "pulse")
            ),
        }
    for mode in ("GUIDED", "BLIND_PARALLEL"):
        plan = Plan(mode, "hybrid", ROUNDS, "triplet" if mode == "GUIDED" else None)
        case = replace(base, repair="external", memory="hidden", mask=base.mask or 1)
        raw[mode] = _trial(case, plan, key("sci-policy-v1", salt, seed, mode))
    checks["blind_replication"] = (
        raw["BLIND_PARALLEL"]["evaluation"]["topics"]
        == raw["hybrid"]["external"]["evaluation"]["topics"]
    )
    write_json(directory / f"{seed}.json", raw)
    return {
        "seed": seed,
        "checks": checks,
        "policies": scores,
        "triplet_mode_loss": {
            mode: raw[mode]["evaluation"]["topics"]["triplet"]["log_loss"]
            for mode in ("GUIDED", "BLIND_PARALLEL")
        },
    }


def _policy(rows):
    summary = {"loss": {f: mean(r["loss"][f] for r in rows) for f in INSTRUMENTS}}
    summary["mean_loss"] = mean(summary["loss"].values())
    for name in ("brier", "calibration_gap", "unseen_loss", "replication_loss", "nonlinear_loss"):
        summary[name] = mean(r[name] for r in rows)
    for name in (
        "repair_abstain",
        "quiet_abstain",
        "repair_distinct",
        "memory_abstain",
        "memory_distinct",
        "triplet_fit",
        "triplet_null",
        "false_signature",
        "identifiable",
    ):
        summary[name] = wilson(sum(r[name] for r in rows), len(rows))
    for name in ("count_error", "rate_error"):
        values = [r[name] for r in rows if r[name] is not None]
        summary[name] = {"scored": len(values), "mean": mean(values) if values else None}
    return summary


def summarize(blocks):
    differences = [
        mean(b["policies"]["hybrid"]["loss"].values())
        - mean(b["policies"]["symbolic"]["loss"].values())
        for b in blocks
    ]
    wins = sum(d < 0 for d in differences)
    losses = sum(d > 0 for d in differences)
    n = wins + losses
    p = min(1.0, 2 * sum(comb(n, k) for k in range(min(wins, losses) + 1)) / 2**n)
    return {
        "status": "PASS" if all(all(b["checks"].values()) for b in blocks) else "FAIL",
        "blocks": len(blocks),
        "notebooks": len(blocks) * (len(CONDITIONS) * len(POLICIES) + 2),
        "experiments": len(blocks) * ROUNDS * ((len(CONDITIONS) * len(POLICIES) + 1) * 4 + 1),
        "paired_hybrid_minus_symbolic": {
            "mean": mean(differences),
            "sd": stdev(differences) if len(blocks) > 1 else None,
            "wins": wins,
            "losses": losses,
            "sign_p_two_sided": p,
        },
        "policies": {
            policy: _policy([b["policies"][policy] for b in blocks]) for policy in POLICIES
        },
        "triplet_mode_loss": {
            mode: mean(b["triplet_mode_loss"][mode] for b in blocks)
            for mode in ("GUIDED", "BLIND_PARALLEL")
        },
    }


def _generate(out, revision, development, salt):
    if (
        type(development) is not bool
        or type(revision) is not str
        or not re.fullmatch("[a-f0-9]{40}", revision)
    ):
        raise ValueError("Provide the split and full source revision")
    valid_key(salt)
    with new_directory(out) as directory:
        private = directory / "operator"
        private.mkdir()
        write_json(private / "entropy.json", {"salt": salt})
        blocks = [_block(seed, salt, private) for seed in (DEVELOPMENT if development else HOLDOUT)]
        report = {
            "protocol": "MATRIX-SCI-v1",
            "development": development,
            "revision": revision,
            "provenance": provenance(),
            "blocks": blocks,
            "summary": summarize(blocks),
            "raw_sha256": digest_json(file_hashes(private)),
        }
        write_json(directory / "report.json", report, pretty=True)
    return {
        "status": report["summary"]["status"],
        "notebooks": report["summary"]["notebooks"],
        "experiments": report["summary"]["experiments"],
        "report_sha256": digest_json(report),
    }


def run(out, revision, development):
    return _generate(out, revision, development, secrets.token_hex(32))


def verify(directory):
    report = read_json(directory / "report.json", 1024**2)
    entropy = read_json(directory / "operator" / "entropy.json", 256)
    with TemporaryDirectory() as temp:
        expected = Path(temp) / "replay"
        receipt = _generate(expected, report["revision"], report["development"], entropy["salt"])
        if file_hashes(expected) != file_hashes(directory):
            raise ValueError("Benchmark replay mismatch")
    return receipt
